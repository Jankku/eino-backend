import { createOpenApiDocument } from './openapi.ts';
import { operations } from './operations.ts';

export const openApiDocument = createOpenApiDocument(operations);
