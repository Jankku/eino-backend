import { z } from 'zod';
import { optionalTwoFactorCodeSchema, passwordSchema } from '../../util/zodschema.ts';
import { dbBookSchema } from '../../db/model/book.ts';
import { dbMovieSchema } from '../../db/model/movie.ts';
import { PROFILE_EXPORT_VERSION } from '../../util/profile.ts';

export const generateShareImageSchema = z.object({
  body: z
    .object({
      theme: z.enum(['dark', 'light']).default('dark'),
    })
    .default({ theme: 'dark' }),
});

export const deleteAccountSchema = z.object({
  body: z.object({
    password: passwordSchema,
    twoFactorCode: optionalTwoFactorCodeSchema,
  }),
});

export const exportProfileSchema = z.object({
  body: z.object({
    password: passwordSchema,
    includeAuditLog: z.boolean().optional(),
  }),
});

export const importProfileSchema = z.object({
  body: z.object({
    version: z
      .int()
      .min(1)
      .max(PROFILE_EXPORT_VERSION, 'Export is from a newer, unsupported version'),
    // Exported for the user's own reference; the import ignores it.
    profile: z.unknown().optional(),
    books: z.array(dbBookSchema),
    movies: z.array(dbMovieSchema),
  }),
});
