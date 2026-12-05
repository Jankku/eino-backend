import { STATUS_CODES } from 'node:http';
import { z } from 'zod';
import type { JSONSchema } from 'zod/v4/core';
import { apiError, componentRegistry } from './responses.ts';

type JsonSchema = JSONSchema.JSONSchema;

const tags = [
  { name: 'docs', description: 'Documentation endpoints' },
  { name: 'health', description: 'Service health endpoints' },
  { name: 'security', description: 'Browser security report endpoints' },
  { name: 'admin', description: 'Admin endpoints' },
  { name: 'auth', description: 'Authentication endpoints' },
  { name: 'email', description: 'Email endpoints' },
  { name: 'books', description: 'Book endpoints' },
  { name: 'movies', description: 'Movie endpoints' },
  { name: 'profile', description: 'Profile endpoints' },
  { name: 'share', description: 'Public profile share endpoints' },
  { name: 'profilepicture', description: 'Public profile picture endpoints' },
  { name: 'bulletins', description: 'Bulletin endpoints' },
] as const;

type Tag = (typeof tags)[number]['name'];

const responseRef = (name: string) => ({ $ref: `#/components/responses/${name}` });

type ResponseRef = ReturnType<typeof responseRef>;

export const notFound = responseRef('NotFound');
export const conflict = responseRef('Conflict');
export const unauthorized = responseRef('Unauthorized');

type ResponseSpec = {
  description?: string;
  /** JSON body, registered in responses.ts. Error responses default to ApiError. */
  schema?: z.ZodType;
  /** Media type of a body without a schema, such as an image. */
  mediaType?: string;
  /** Description of the Retry-After header. */
  retryAfter?: string;
};

export type Operation = {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  /** Path under /api/v2, with Express's :param written as {param}. */
  path: string;
  tag: Tag;
  summary: string;
  description?: string;
  /**
   * Middleware the route runs: token for verifyToken, user adds userEnabled, admin adds
   * requireAdmin.
   */
  auth?: 'token' | 'user' | 'admin';
  /** The schema the route validates with validateSchema. */
  input?: z.ZodType;
  /** Query schemas that other middleware validate, such as pagination. */
  query?: z.ZodType[];
  /** multipart/form-data body. */
  form?: z.ZodType;
  /**
   * A schema is a JSON body with the status's default description. Common error responses are
   * added from auth and the inputs unless given here.
   */
  responses: Partial<Record<number, z.ZodType | ResponseSpec | ResponseRef>>;
};

const schemaRef = (id: string) => `#/components/schemas/${id}`;

// JSON has no undefined, so z.undefined() matches no value.
const noValue = JSON.stringify({ not: {} });

const conversionOptions = {
  unrepresentable: ({ zodSchema, message }) => {
    if (zodSchema instanceof z.ZodDate) return { type: 'string', format: 'date-time' };
    if (zodSchema instanceof z.ZodUndefined) return JSON.parse(noValue);
    throw new Error(`Can't document schema: ${message}`);
  },
  override: ({ zodSchema, jsonSchema }) => {
    if (zodSchema instanceof z.ZodUnion && Array.isArray(jsonSchema.anyOf)) {
      jsonSchema.anyOf = jsonSchema.anyOf.filter((option) => JSON.stringify(option) !== noValue);
    }
    // Formats such as uuid and email already say what the pattern checks.
    if (jsonSchema.format && jsonSchema.pattern) delete jsonSchema.pattern;
    if (jsonSchema.minLength === 0) delete jsonSchema.minLength;
    if (jsonSchema.minimum === Number.MIN_SAFE_INTEGER) delete jsonSchema.minimum;
    if (jsonSchema.maximum === Number.MAX_SAFE_INTEGER) delete jsonSchema.maximum;
    // Zod closes every output object. Only strict ones reject unknown keys on input, and
    // responses are free to gain fields.
    if (zodSchema instanceof z.ZodObject && !zodSchema.def.catchall) {
      delete jsonSchema.additionalProperties;
    }
  },
} satisfies z.core.ToJSONSchemaParams;

const toJsonSchema = (schema: z.ZodType, io: 'input' | 'output'): JsonSchema => {
  const json = z.toJSONSchema(schema, { ...conversionOptions, io });
  if (json.$defs) throw new Error('Recursive request schemas are not supported');
  delete json.$schema;
  return json;
};

const asSchema = (json: JSONSchema._JSONSchema | undefined): JsonSchema | undefined => {
  if (typeof json === 'boolean') throw new TypeError('Boolean JSON schemas are not supported');
  return json;
};

const objectProperties = (json: JsonSchema | undefined) =>
  Object.entries(json?.properties ?? {}).map(([name, property]) => ({
    name,
    schema: asSchema(property)!,
    required: json?.required?.includes(name) ?? false,
  }));

const createParameters = (location: 'path' | 'query', json: JsonSchema | undefined) =>
  objectProperties(json).map(({ name, schema: { description, ...schema }, required }) => ({
    name,
    in: location,
    required: location === 'path' || required,
    ...(description && { description }),
    schema,
  }));

const createComponentSchemas = () => {
  const { schemas } = z.toJSONSchema(componentRegistry, {
    ...conversionOptions,
    io: 'output',
    uri: schemaRef,
  });
  if ('__shared' in schemas) throw new Error('Recursive response schemas are not supported');
  for (const schema of Object.values(schemas)) {
    delete schema.$id;
    delete schema.$schema;
  }
  return schemas;
};

const componentRef = (schema: z.ZodType) => {
  const id = componentRegistry.get(schema)?.id;
  if (!id) throw new Error('Register response schemas in src/docs/responses.ts');
  return { $ref: schemaRef(id) };
};

const createResponse = (status: number, spec: z.ZodType | ResponseSpec | ResponseRef) => {
  if (spec instanceof z.ZodType) return createResponse(status, { schema: spec });
  if ('$ref' in spec) return spec;
  const schema = spec.schema ?? (status >= 400 ? apiError : undefined);
  return {
    // oxlint-disable-next-line security/detect-object-injection -- status is a number.
    description: spec.description ?? STATUS_CODES[status],
    ...(spec.retryAfter && {
      headers: {
        'Retry-After': { description: spec.retryAfter, schema: { type: 'integer' } },
      },
    }),
    ...(schema && { content: { 'application/json': { schema: componentRef(schema) } } }),
    ...(spec.mediaType && { content: { [spec.mediaType]: {} } }),
  };
};

const createResponses = ({ auth, input, query, form, responses }: Operation) => {
  const defaults: Operation['responses'] = {};
  if (auth) defaults[401] = unauthorized;
  if (auth === 'user' || auth === 'admin') defaults[403] = responseRef('Forbidden');
  // verifyToken validates the Authorization header.
  if (auth || input || query || form) defaults[422] = responseRef('ValidationError');
  defaults[500] = responseRef('InternalServerError');
  return Object.fromEntries(
    Object.entries({ ...defaults, ...responses })
      .toSorted(([a], [b]) => Number(a) - Number(b))
      .map(([status, spec]) => [status, createResponse(Number(status), spec!)]),
  );
};

const createOperation = (operation: Operation) => {
  const { method, path, tag, summary, description, auth, input, query = [], form } = operation;
  const inputs = Object.fromEntries(
    objectProperties(input && toJsonSchema(input, 'input')).map(({ name, schema }) => [
      name,
      schema,
    ]),
  );

  const pathParameters = createParameters('path', inputs.params);
  const templateNames = [...path.matchAll(/{(\w+)}/g)].map(([, name]) => name).toSorted();
  const parameterNames = pathParameters.map(({ name }) => name).toSorted();
  if (templateNames.join(',') !== parameterNames.join(',')) {
    throw new Error(
      `${method.toUpperCase()} ${path} validates path parameters ${parameterNames.join(', ')}`,
    );
  }

  const body = form ? toJsonSchema(form, 'input') : inputs.body;
  return {
    tags: [tag],
    summary,
    ...(description && { description }),
    ...(auth && { security: [{ BearerAuth: [] }] }),
    parameters: [
      ...pathParameters,
      ...createParameters('query', inputs.query),
      ...query.flatMap((schema) => createParameters('query', toJsonSchema(schema, 'input'))),
    ],
    ...(body && {
      requestBody: {
        required: true,
        content: { [form ? 'multipart/form-data' : 'application/json']: { schema: body } },
      },
    }),
    responses: createResponses(operation),
  };
};

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: componentRef(apiError) } },
});

export const createOpenApiDocument = (operations: Operation[]) => {
  const paths: Record<string, Partial<Record<Operation['method'], unknown>>> = {};
  for (const operation of operations) {
    const pathItem = (paths[operation.path] ??= {});
    if (pathItem[operation.method]) {
      throw new Error(`${operation.method.toUpperCase()} ${operation.path} is documented twice`);
    }
    pathItem[operation.method] = createOperation(operation);
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Eino',
      description: 'Eino API docs',
      version: '2.6.0',
      license: {
        name: 'MIT',
        url: 'https://github.com/Jankku/eino-backend/blob/master/LICENSE.md',
      },
    },
    externalDocs: { url: 'https://github.com/Jankku/eino-backend/' },
    servers: [
      { url: 'https://eino.jankku.fi/api/v2', description: 'Production server' },
      { url: 'http://localhost:5000/api/v2', description: 'Localhost' },
    ],
    tags,
    paths,
    components: {
      schemas: createComponentSchemas(),
      responses: {
        Unauthorized: errorResponse(
          'Invalid, expired, or unusable bearer token; the account may no longer exist.',
        ),
        Forbidden: errorResponse(
          'Account is disabled, or the enabled account lacks the admin role required by this operation.',
        ),
        ValidationError: errorResponse(
          'Invalid body, path, query, or Authorization header, or an operation-specific validation failure.',
        ),
        NotFound: errorResponse("The requested resource doesn't exist."),
        Conflict: errorResponse(
          'The request conflicts with an existing resource, such as a taken username or email.',
        ),
        InternalServerError: errorResponse('Server error'),
      },
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  };
};
