import { z } from 'zod';
import { auditAction } from '../db/audit.ts';
import { bulletinConditions, bulletinTypes } from '../db/bulletins.ts';
import { bookStatusEnum, type BookStatus } from '../db/model/bookstatus.ts';
import { movieStatusEnum, type MovieStatus } from '../db/model/moviestatus.ts';
import type { SecurityEventAction } from '../db/securityevents.ts';
import { bulletinVisibilitySchema } from '../routes/admin/schema.ts';
import { languageCodes } from '../util/languages.ts';
import { noteSchema, scoreSchema } from '../util/zodschema.ts';

// Response bodies aren't validated, so these schemas only document them. Every schema
// an operation responds with is registered here and published under components.
export const componentRegistry = z.registry<{ id: string }>();

const component = <T extends z.ZodType>(id: string, schema: T) => {
  componentRegistry.add(schema, { id });
  return schema;
};

// Dates are serialized as ISO 8601 date-time strings.
const timestamp = z.date();
const count = z.int().nonnegative();
const text = z.string().max(255);

const results = <T extends z.ZodType>(item: T) => z.object({ results: z.array(item) });

const message = z.object({ name: z.string(), message: z.string() });

export const apiError = component('ApiError', z.object({ errors: z.array(message) }));

export const apiResult = component('ApiResult', results(message));

export const apiResultWithTokens = component(
  'ApiResultWithTokens',
  results(message.extend({ accessToken: z.string(), refreshToken: z.string() })),
);

const pagination = component(
  'Pagination',
  z.object({
    page: z.int().min(1),
    pageSize: z.int().min(1).max(100),
    total: count,
    totalPages: count,
  }),
);

const page = <T extends z.ZodType>(item: T) =>
  z.object({
    results: z.array(item),
    pagination: pagination
      .optional()
      .meta({ description: 'Present when page or pageSize was requested.' }),
  });

export const tokens = component(
  'Tokens',
  z.object({ accessToken: z.string(), refreshToken: z.string() }),
);

export const twoFactorEnabled = component(
  'TwoFactorEnabled',
  results(
    message.extend({
      accessToken: z.string(),
      refreshToken: z.string(),
      backupCodes: z.array(z.string()),
    }),
  ),
);

export const backupCodes = component(
  'BackupCodes',
  results(message.extend({ backupCodes: z.array(z.string()) })),
);

export const accessToken = component('AccessToken', z.object({ accessToken: z.string() }));

export const passwordStrength = component(
  'PasswordStrength',
  results(z.object({ score: z.int().min(0).max(4), message: z.string() })),
);

export const twoFactorSetup = component(
  'TwoFactorSetup',
  results(
    z.object({
      totpUrl: z.string(),
      qrCodeUrl: z.string().meta({ description: 'QR code of totpUrl as a data URL' }),
    }),
  ),
);

const languageCode = component(
  'LanguageCode',
  z.enum(languageCodes).meta({ description: 'ISO 639-1 language code' }),
);

const coverUrl = z.union([z.url(), z.literal('')]).nullable();

const commonStatusCounts = {
  all: count,
  completed: count,
  'on-hold': count,
  dropped: count,
  planned: count,
};

export const bookCount = component(
  'BookCount',
  z.object({ ...commonStatusCounts, reading: count } satisfies Record<
    'all' | BookStatus,
    typeof count
  >),
);

export const movieCount = component(
  'MovieCount',
  z.object({ ...commonStatusCounts, watching: count } satisfies Record<
    'all' | MovieStatus,
    typeof count
  >),
);

const book = component(
  'Book',
  z.object({
    book_id: z.uuid(),
    isbn: text,
    title: text,
    author: text,
    publisher: text,
    image_url: coverUrl,
    pages: count,
    year: count,
    status: bookStatusEnum,
    score: scoreSchema,
    note: noteSchema.nullable(),
    language_code: languageCode.nullable(),
    start_date: timestamp.nullable(),
    end_date: timestamp.nullable(),
    created_on: timestamp,
  }),
);

export const bookList = component('BookList', results(book));

export const bookPage = component('BookPage', page(book));

export const bookLookupList = component(
  'BookLookupList',
  results(
    z.object({
      isbn: z.string(),
      title: z.string(),
      author: z.string(),
      publisher: z.string(),
      image_url: z.url().optional(),
      pages: z.number(),
      year: z.number(),
      language_code: languageCode.nullish(),
    }),
  ),
);

const movie = component(
  'Movie',
  z.object({
    movie_id: z.uuid(),
    title: text,
    studio: text,
    director: text,
    writer: text,
    image_url: coverUrl,
    duration: count,
    year: count,
    status: movieStatusEnum,
    score: scoreSchema,
    note: noteSchema.nullable(),
    start_date: timestamp.nullable(),
    end_date: timestamp.nullable(),
    created_on: timestamp,
  }),
);

export const movieList = component('MovieList', results(movie));

export const moviePage = component('MoviePage', page(movie));

export const imageList = component('ImageList', results(z.url()));

const scoreDistribution = z.array(z.object({ score: z.int(), count }));

export const profile = component(
  'Profile',
  z.object({
    user_id: z.uuid(),
    username: z.string(),
    email: z.string().nullable(),
    email_verified_on: timestamp.nullable(),
    registration_date: timestamp,
    totp_enabled_on: timestamp.nullable(),
    profile_picture_path: z.string().nullable(),
    stats: z.object({
      book: z.object({
        count: bookCount,
        pages_read: z.int(),
        score_average: z.number(),
        score_distribution: scoreDistribution,
      }),
      movie: z.object({
        count: movieCount,
        watch_time: z.int(),
        score_average: z.number(),
        score_distribution: scoreDistribution,
      }),
    }),
    last_login_on: timestamp.nullable(),
  }),
);

export const profileShareId = component(
  'ProfileShareId',
  results(z.object({ share_id: z.string() })),
);

const auditLogEntry = component(
  'AuditLogEntry',
  z.object({
    id: z.int(),
    actor_user_id: z.uuid().nullable(),
    username: z.string().nullable(),
    action: z.string(),
    table_name: z.string().nullable(),
    record_id: z.uuid().nullable(),
    old_data: z.record(z.string(), z.unknown()).nullable(),
    new_data: z.record(z.string(), z.unknown()).nullable(),
    created_on: timestamp,
  }),
);

export const auditLogPage = component('AuditLogPage', page(auditLogEntry));

export const profileExport = component(
  'ProfileExport',
  z.object({
    version: z.literal(5),
    profile,
    books: z.array(book),
    movies: z.array(movie),
    shares: z.array(z.object({ share_id: z.string(), created_on: timestamp })),
    audits: z
      .array(auditLogEntry)
      .meta({ description: 'Empty unless includeAuditLog was requested.' }),
  }),
);

export const userPage = component(
  'UserPage',
  page(
    z.object({
      user_id: z.uuid(),
      username: z.string(),
      argon2id_migrated: z.boolean(),
      role_id: z.int(),
      role: z.string(),
      profile_picture_path: z.string().nullable(),
      email: z.string().nullable(),
      email_verified_on: timestamp.nullable(),
      disabled_on: timestamp.nullable(),
      totp_enabled_on: timestamp.nullable(),
      last_login_on: timestamp.nullable(),
      created_on: timestamp,
    }),
  ),
);

const bulletin = component(
  'Bulletin',
  z.object({
    id: z.uuid(),
    title: z.string(),
    message: z.string().nullable(),
    name: z.string().nullable(),
    type: z.enum(bulletinTypes),
    visibility: bulletinVisibilitySchema,
    condition: z.enum(bulletinConditions).nullable(),
    start_date: timestamp,
    end_date: timestamp,
    created_on: timestamp,
    updated_on: timestamp,
  }),
);

export const bulletinPage = component('BulletinPage', page(bulletin));

export const shownBulletinList = component(
  'ShownBulletinList',
  results(
    z.object({
      id: z.uuid(),
      title: z.string(),
      message: z.string().nullable(),
      name: z.string().nullable(),
      type: z.enum(bulletinTypes),
      condition: z.enum(bulletinConditions).optional(),
    }),
  ),
);

// Endpoints that return one object still wrap it in results.
const single = <T extends z.ZodType>(item: T) => z.object({ results: z.array(item).length(1) });

const auditActionSchema = component('AuditAction', z.enum(Object.values(auditAction)));

export const discordAuditIntegration = component(
  'DiscordAuditIntegration',
  single(
    z.object({
      enabled: z.boolean(),
      actions: z.array(auditActionSchema),
      available_actions: z.array(auditActionSchema),
      webhook_configured: z.boolean(),
      pending_count: count,
      last_success_on: timestamp.nullable(),
      last_error: z
        .string()
        .nullable()
        .meta({ description: 'Latest delivery error, cleared after a successful delivery.' }),
    }),
  ),
);

export const adminOverview = component(
  'AdminOverview',
  single(
    z.object({
      generated_on: timestamp,
      period: z.object({
        start_date: z.iso.date(),
        end_date: z.iso.date(),
        timezone: z.literal('UTC'),
      }),
      users: z.object({ total: count, registered: count }),
      books: z.object({ total: count, added: count }),
      movies: z.object({ total: count, added: count }),
      security_events: z.object({
        total: count,
        by_action: z.strictObject({
          login_failed: count,
          authentication_failed: count,
          authorization_denied: count,
          two_factor_authentication_failed: count,
          password_reset_failed: count,
          email_verification_failed: count,
        } satisfies Record<SecurityEventAction, typeof count>),
      }),
      recently_active_users: z
        .array(
          z.object({
            user_id: z.uuid(),
            username: z.string(),
            role_id: z.int(),
            role: z.enum(['admin', 'basic', 'demo']),
            profile_picture_path: z.string().nullable(),
            last_login_on: timestamp,
            book_count: count,
            movie_count: count,
          }),
        )
        .max(5),
      account_security: z.object({
        email_verified: count,
        email_unverified: count,
        two_factor_enabled: count,
        two_factor_disabled: count,
        disabled_accounts: count,
      }),
      recent_audit_activity: z.array(auditLogEntry.omit({ old_data: true, new_data: true })).max(5),
      bulletins: z.object({
        active: count,
        scheduled: count,
        items: z.array(bulletin.extend({ status: z.enum(['active', 'scheduled']) })).max(3),
      }),
    }),
  ),
);
