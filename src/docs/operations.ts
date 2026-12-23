import { z } from 'zod';
import { bookSortSchema } from '../db/model/book.ts';
import { movieSortSchema } from '../db/model/movie.ts';
import * as admin from '../routes/admin/schema.ts';
import * as auth from '../routes/auth/schema.ts';
import * as books from '../routes/books/schema.ts';
import * as email from '../routes/email/schema.ts';
import * as movies from '../routes/movies/schema.ts';
import * as profile from '../routes/profile/schema.ts';
import { getProfilePictureSchema } from '../routes/profilepicture/schema.ts';
import { getShareImageSchema } from '../routes/share/schema.ts';
import { paginationSchema } from '../util/pagination.ts';
import { profilePictureLimits } from '../util/profilepicture.ts';
import { conflict, notFound, unauthorized, type Operation } from './openapi.ts';
import * as responses from './responses.ts';

const emailRateLimit = 'At most one email is sent per minute and five per hour for each account.';

const listItemOperations = ({
  tag,
  item,
  schemas,
  sortSchema,
  list,
  page,
  count,
}: {
  tag: 'books' | 'movies';
  item: 'book' | 'movie';
  schemas: typeof books | typeof movies;
  sortSchema: z.ZodType;
  list: z.ZodType;
  page: z.ZodType;
  count: z.ZodType;
}): Operation[] => {
  const base = `/list/${tag}`;
  const id = `{${item}Id}`;
  const quotaError = { description: 'Invalid request body or per-user list item quota exceeded' };
  return [
    {
      method: 'get',
      path: `${base}/count`,
      tag,
      summary: `Get ${item} count by status`,
      auth: 'user',
      responses: { 200: count },
    },
    {
      method: 'get',
      path: `${base}/all`,
      tag,
      summary: `Get all ${tag}`,
      auth: 'user',
      query: [paginationSchema, sortSchema],
      responses: { 200: page },
    },
    {
      method: 'get',
      path: `${base}/{status}`,
      tag,
      summary: `Get ${tag} by status`,
      auth: 'user',
      input: schemas.fetchByStatusSchema,
      query: [paginationSchema],
      responses: { 200: page },
    },
    {
      method: 'get',
      path: `${base}/${item}/${id}`,
      tag,
      summary: `Get ${item} by ID`,
      auth: 'user',
      input: schemas.fetchOneSchema,
      responses: { 200: list, 404: notFound },
    },
    {
      method: 'get',
      path: `${base}/search`,
      tag,
      summary: `Search ${tag}`,
      auth: 'user',
      input: schemas.searchSchema,
      responses: { 200: list },
    },
    {
      method: 'get',
      path: `${base}/images`,
      tag,
      summary: `Get ${item} ${item === 'book' ? 'covers' : 'posters'}`,
      auth: 'user',
      input: schemas.fetchImagesSchema,
      responses: { 200: responses.imageList },
    },
    {
      method: 'post',
      path: `${base}/add`,
      tag,
      summary: `Add new ${item} to the list`,
      auth: 'user',
      input: schemas.addOneSchema,
      responses: { 201: responses.apiResult, 422: quotaError },
    },
    {
      method: 'put',
      path: `${base}/update/${id}`,
      tag,
      summary: `Update an existing ${item}`,
      auth: 'user',
      input: schemas.updateOneSchema,
      responses: { 200: list, 404: notFound },
    },
    {
      method: 'delete',
      path: `${base}/delete/${id}`,
      tag,
      summary: `Delete ${item}`,
      auth: 'user',
      input: schemas.deleteOneSchema,
      responses: { 200: responses.apiResult, 404: notFound },
    },
  ];
};

export const operations: Operation[] = [
  {
    method: 'get',
    path: '/docs.json',
    tag: 'docs',
    summary: 'Get API docs as JSON',
    responses: { 200: { description: 'OpenAPI document', mediaType: 'application/json' } },
  },
  {
    method: 'get',
    path: '/health',
    tag: 'health',
    summary: 'Check service health',
    description:
      'Returns 200 when the service is ready and the database answers. Returns 503 while starting, shutting down, or when the database is unavailable.',
    responses: {
      200: { description: 'Service is healthy', mediaType: 'application/json' },
      503: { description: 'Service is starting, shutting down, or the database is unavailable' },
    },
  },
  {
    method: 'post',
    path: '/csp-report',
    tag: 'security',
    summary: 'Receive Content-Security-Policy violation reports',
    description:
      'Browsers post CSP violation reports here, either as application/reports+json (report-to) or application/csp-report (report-uri). Reports are filtered, deduplicated and logged. Always returns 204 for well-formed JSON, including reports that are ignored or rate limited.',
    responses: {
      204: { description: 'Report received' },
      400: { description: 'Body is not valid JSON' },
      413: { description: 'Body is larger than 32 KB' },
    },
  },

  {
    method: 'get',
    path: '/admin/overview',
    tag: 'admin',
    summary: 'Get admin overview',
    auth: 'admin',
    input: admin.overviewSchema,
    responses: { 200: responses.adminOverview },
  },
  {
    method: 'get',
    path: '/admin/integrations/discord',
    tag: 'admin',
    summary: 'Get Discord audit forwarding settings and status',
    auth: 'admin',
    responses: {
      200: {
        description: 'Current settings and delivery status',
        schema: responses.discordAuditIntegration,
      },
    },
  },
  {
    method: 'patch',
    path: '/admin/integrations/discord',
    tag: 'admin',
    summary: 'Update Discord audit forwarding settings',
    auth: 'admin',
    input: admin.discordAuditSettingsSchema,
    responses: {
      200: {
        description: 'Updated settings and delivery status',
        schema: responses.discordAuditIntegration,
      },
    },
  },
  {
    method: 'get',
    path: '/admin/audits',
    tag: 'admin',
    summary: 'Get all audit log entries',
    auth: 'admin',
    input: admin.auditQuerySchema,
    query: [paginationSchema],
    responses: { 200: responses.auditLogPage },
  },
  {
    method: 'get',
    path: '/admin/users',
    tag: 'admin',
    summary: 'Get all users',
    auth: 'admin',
    query: [paginationSchema],
    responses: { 200: responses.userPage },
  },
  {
    method: 'post',
    path: '/admin/users/{userId}/enable',
    tag: 'admin',
    summary: 'Enable user account',
    auth: 'admin',
    input: admin.enableUserSchema,
    responses: {
      200: responses.apiResult,
      400: { description: "Admins can't enable their own account" },
      404: notFound,
    },
  },
  {
    method: 'post',
    path: '/admin/users/{userId}/disable',
    tag: 'admin',
    summary: 'Disable user account',
    auth: 'admin',
    input: admin.disableUserSchema,
    responses: {
      200: responses.apiResult,
      400: { description: "Admins can't disable their own account" },
      404: notFound,
    },
  },
  {
    method: 'post',
    path: '/admin/users/{userId}/sessions/revoke',
    tag: 'admin',
    summary: 'Revoke all sessions of a user account',
    description: 'Revokes every access and refresh token issued to the user.',
    auth: 'admin',
    input: admin.revokeUserSessionsSchema,
    responses: { 200: responses.apiResult, 404: notFound },
  },
  {
    method: 'put',
    path: '/admin/users/{userId}',
    tag: 'admin',
    summary: 'Edit user information',
    auth: 'admin',
    input: admin.editUserSchema,
    responses: { 200: responses.apiResult, 404: notFound, 409: conflict },
  },
  {
    method: 'delete',
    path: '/admin/users/{userId}',
    tag: 'admin',
    summary: 'Delete user account',
    auth: 'admin',
    input: admin.deleteUserSchema,
    responses: {
      200: responses.apiResult,
      400: { description: "Admins can't delete their own account" },
      404: notFound,
    },
  },
  {
    method: 'get',
    path: '/admin/bulletins',
    tag: 'admin',
    summary: 'Get all bulletins',
    auth: 'admin',
    query: [paginationSchema],
    responses: { 200: responses.bulletinPage },
  },
  {
    method: 'post',
    path: '/admin/bulletins',
    tag: 'admin',
    summary: 'Create a new bulletin',
    auth: 'admin',
    input: admin.createBulletinSchema,
    responses: {
      200: { description: 'Bulletin created', schema: responses.apiResult },
      422: { description: 'Invalid request body, recipients, or visibility condition' },
    },
  },
  {
    method: 'put',
    path: '/admin/bulletins/{bulletinId}',
    tag: 'admin',
    summary: 'Edit a bulletin',
    auth: 'admin',
    input: admin.editBulletinSchema,
    responses: { 200: responses.apiResult, 404: notFound },
  },
  {
    method: 'delete',
    path: '/admin/bulletins/{bulletinId}',
    tag: 'admin',
    summary: 'Delete a bulletin',
    auth: 'admin',
    input: admin.deleteBulletinSchema,
    responses: { 200: responses.apiResult, 404: notFound },
  },

  {
    method: 'post',
    path: '/auth/register',
    tag: 'auth',
    summary: 'Register new user',
    input: auth.registerSchema,
    responses: {
      200: responses.apiResult,
      409: conflict,
      422: { description: "Invalid input, or the passwords don't match or are too weak" },
    },
  },
  {
    method: 'post',
    path: '/auth/login',
    tag: 'auth',
    summary: 'Login user',
    input: auth.loginSchema,
    responses: {
      200: responses.tokens,
      422: {
        description:
          'Authentication error. When the credentials are correct but the account has 2FA enabled and no `twoFactorCode` was sent, the error name is `otp_required`.',
      },
    },
  },
  {
    method: 'post',
    path: '/auth/refreshtoken',
    tag: 'auth',
    summary: 'Get new access token using refresh token',
    input: auth.refreshTokenSchema,
    responses: {
      200: responses.accessToken,
      401: unauthorized,
      422: { description: 'Invalid refresh token' },
    },
  },
  {
    method: 'post',
    path: '/auth/passwordstrength',
    tag: 'auth',
    summary: 'Check password strength',
    input: auth.passwordStrengthSchema,
    responses: { 200: responses.passwordStrength },
  },
  {
    method: 'post',
    path: '/auth/password/forgot',
    tag: 'auth',
    summary: 'Send reset password email',
    description: `${emailRateLimit} Requests over the limit get the same response but send nothing.`,
    input: auth.forgotPasswordSchema,
    responses: { 200: responses.apiResult },
  },
  {
    method: 'post',
    path: '/auth/password/reset',
    tag: 'auth',
    summary: 'Reset password',
    input: auth.resetPasswordSchema,
    responses: { 200: responses.apiResult },
  },
  {
    method: 'post',
    path: '/auth/logout/all',
    tag: 'auth',
    summary: 'Sign out of all sessions',
    description:
      'Revokes every access and refresh token issued to the user, including the ones used for this request.',
    auth: 'token',
    responses: { 200: responses.apiResult },
  },
  {
    method: 'post',
    path: '/auth/2fa/generate',
    tag: 'auth',
    summary: 'Generate TOTP and QR code',
    auth: 'user',
    responses: { 200: responses.twoFactorSetup },
  },
  {
    method: 'post',
    path: '/auth/2fa/enable',
    tag: 'auth',
    summary: 'Enable two-factor verification',
    auth: 'user',
    input: auth.enable2FASchema,
    responses: {
      200: {
        description:
          'Two-factor authentication enabled. Earlier tokens are revoked; continue with the returned tokens.',
        schema: responses.twoFactorEnabled,
      },
    },
  },
  {
    method: 'post',
    path: '/auth/2fa/disable',
    tag: 'auth',
    summary: 'Disable two-factor verification',
    auth: 'user',
    input: auth.twoFactorCodeBodySchema,
    responses: {
      200: {
        description:
          'Two-factor authentication disabled. Earlier tokens are revoked; continue with the returned tokens.',
        schema: responses.apiResultWithTokens,
      },
    },
  },
  {
    method: 'post',
    path: '/auth/2fa/backup-codes',
    tag: 'auth',
    summary: 'Regenerate backup codes',
    auth: 'user',
    input: auth.twoFactorCodeBodySchema,
    responses: { 200: responses.backupCodes },
  },

  {
    method: 'post',
    path: '/email/update',
    tag: 'email',
    summary: 'Update email',
    auth: 'user',
    input: email.updateEmailSchema,
    responses: { 200: responses.apiResult },
  },
  {
    method: 'post',
    path: '/email/sendconfirmation',
    tag: 'email',
    summary: 'Send a confirmation email to verify the email address',
    auth: 'user',
    responses: {
      200: responses.apiResult,
      424: { description: 'Email delivery failed' },
      429: {
        description: `Confirmation emails were requested too often. ${emailRateLimit}`,
        retryAfter: 'Seconds until another confirmation email can be requested',
      },
    },
  },
  {
    method: 'post',
    path: '/email/verify',
    tag: 'email',
    summary: 'Verify email using one-time password (OTP) sent to email',
    auth: 'user',
    input: email.verifyEmailSchema,
    responses: { 200: responses.apiResult },
  },

  {
    method: 'get',
    path: '/profile',
    tag: 'profile',
    summary: 'Get user profile',
    auth: 'user',
    responses: { 200: responses.profile },
  },
  {
    method: 'post',
    path: '/profile/share',
    tag: 'profile',
    summary: 'Share user profile',
    auth: 'user',
    input: profile.generateShareImageSchema,
    responses: {
      200: responses.profileShareId,
      503: { description: 'Image processing is busy; retry later' },
    },
  },
  {
    method: 'post',
    path: '/profile/profilepicture',
    tag: 'profile',
    summary: 'Upload profile picture',
    description:
      'Requires a non-empty picture file. Missing or empty uploads are rejected without changing the current picture. Use DELETE to remove it.',
    auth: 'user',
    form: z.object({
      picture: z.file().meta({
        description: `Image of at most ${profilePictureLimits.fileSize / 1024 / 1024} MB and ${profilePictureLimits.inputPixels / 1_000_000} megapixels`,
      }),
    }),
    responses: {
      200: responses.apiResult,
      422: { description: 'Invalid image, multipart upload, or upload limit exceeded' },
      503: {
        description: 'Profile picture upload capacity is full; retry later',
        retryAfter: 'Seconds to wait before retrying',
      },
    },
  },
  {
    method: 'delete',
    path: '/profile/profilepicture',
    tag: 'profile',
    summary: 'Delete profile picture',
    description: 'Removes the current profile picture. Safe to repeat when no picture is set.',
    auth: 'user',
    responses: {
      200: {
        description: 'Profile picture removed, or no picture was set',
        schema: responses.apiResult,
      },
    },
  },
  {
    method: 'post',
    path: '/profile/export',
    tag: 'profile',
    summary: 'Export profile data',
    auth: 'user',
    input: profile.exportProfileSchema,
    responses: { 200: responses.profileExport },
  },
  {
    method: 'post',
    path: '/profile/import',
    tag: 'profile',
    summary: 'Import profile data',
    auth: 'user',
    input: profile.importProfileSchema,
    responses: {
      200: responses.apiResult,
      422: { description: 'Invalid profile data, or the item count exceeds the limit' },
    },
  },
  {
    method: 'post',
    path: '/profile/deleteaccount',
    tag: 'profile',
    summary: 'Delete user account',
    auth: 'user',
    input: profile.deleteAccountSchema,
    responses: { 200: responses.apiResult },
  },

  ...listItemOperations({
    tag: 'books',
    item: 'book',
    schemas: books,
    sortSchema: bookSortSchema,
    list: responses.bookList,
    page: responses.bookPage,
    count: responses.bookCount,
  }),
  {
    method: 'get',
    path: '/list/books/search/isbn/{isbn}',
    tag: 'books',
    summary: 'Look up book metadata by ISBN',
    auth: 'user',
    input: books.searchIsbnSchema,
    responses: { 200: responses.bookLookupList },
  },
  ...listItemOperations({
    tag: 'movies',
    item: 'movie',
    schemas: movies,
    sortSchema: movieSortSchema,
    list: responses.movieList,
    page: responses.moviePage,
    count: responses.movieCount,
  }),

  {
    method: 'get',
    path: '/share/{id}',
    tag: 'share',
    summary: 'Get shared image by ID',
    input: getShareImageSchema,
    responses: { 200: { mediaType: 'image/avif' }, 404: notFound },
  },
  {
    method: 'get',
    path: '/profilepicture/{fileName}',
    tag: 'profilepicture',
    summary: 'Get profile picture by file name',
    description: 'The file name includes the .avif extension.',
    input: getProfilePictureSchema,
    responses: { 200: { mediaType: 'image/avif' }, 404: notFound },
  },

  {
    method: 'get',
    path: '/bulletins/public',
    tag: 'bulletins',
    summary: 'Get public bulletins',
    responses: { 200: responses.shownBulletinList },
  },
  {
    method: 'get',
    path: '/bulletins/user',
    tag: 'bulletins',
    summary: 'Get user-specific bulletins',
    auth: 'user',
    responses: { 200: responses.shownBulletinList },
  },
];
