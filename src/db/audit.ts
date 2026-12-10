import type { ITask } from 'pg-promise';
import { getPage } from './pagination.ts';
import type { Pagination } from '../util/pagination.ts';
import { securityEventReasons, securityEventsWhere } from './securityevents.ts';

export const auditAction = {
  REGISTER: 'register',
  LOGIN: 'login',
  LOGIN_FAILED: 'login_failed',
  AUTHENTICATION_FAILED: 'authentication_failed',
  AUTHORIZATION_DENIED: 'authorization_denied',
  BULLETIN_CREATED: 'bulletin_created',
  BULLETIN_UPDATED: 'bulletin_updated',
  BULLETIN_DELETED: 'bulletin_deleted',
  PASSWORD_FORGOT: 'password_forgot',
  PASSWORD_RESETED: 'password_reseted',
  PASSWORD_RESET_FAILED: 'password_reset_failed',
  PASSWORD_HASH_UPGRADED: 'password_hash_upgraded',
  EMAIL_UPDATED: 'email_updated',
  EMAIL_VERIFICATION_EMAIL_SENT: 'email_verification_email_sent',
  EMAIL_VERIFICATION_FAILED: 'email_verification_failed',
  EMAIL_VERIFIED: 'email_verified',
  TWO_FACTOR_SETUP_GENERATED: 'two_factor_setup_generated',
  TWO_FACTOR_AUTHENTICATION_ENABLED: 'two_factor_authentication_enabled',
  TWO_FACTOR_AUTHENTICATION_DISABLED: 'two_factor_authentication_disabled',
  TWO_FACTOR_AUTHENTICATION_FAILED: 'two_factor_authentication_failed',
  TWO_FACTOR_BACKUP_CODE_USED: 'two_factor_backup_code_used',
  TWO_FACTOR_BACKUP_CODES_REGENERATED: 'two_factor_backup_codes_regenerated',
  PROFILE_SHARED: 'profile_shared',
  PROFILE_PICTURE_UPDATED: 'profile_picture_updated',
  PROFILE_DATA_EXPORTED: 'profile_data_exported',
  PROFILE_DATA_IMPORTED: 'profile_data_imported',
  ACCOUNT_UPDATED: 'account_updated',
  ACCOUNT_ENABLED: 'account_enabled',
  ACCOUNT_DISABLED: 'account_disabled',
  ACCOUNT_DELETED: 'account_deleted',
  SESSIONS_REVOKED: 'sessions_revoked',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
} as const;

export type AuditAction = (typeof auditAction)[keyof typeof auditAction];

export type Audit = (
  | { actor_user_id: string; username: string }
  | { actor_user_id: null; username: null }
) & {
  action: AuditAction;
  table_name?:
    | 'users'
    | 'books'
    | 'movies'
    | 'user_book_list'
    | 'user_movie_list'
    | 'bulletins'
    | 'audit_log';
  record_id?: string;
  old_data?: Record<string, unknown>;
  new_data?: Record<string, unknown>;
};

export type DbAudit = Omit<Audit, 'actor_user_id' | 'username'> & {
  actor_user_id: string | null;
  username: string | null;
  id: number;
  created_on: Date;
};

export const getAllAudits = async (
  t: ITask<unknown>,
  securityEvents = false,
): Promise<DbAudit[]> => {
  return await t.any(
    `SELECT * FROM audit_log ${securityEvents ? `WHERE ${securityEventsWhere}` : ''}
     ORDER BY created_on DESC, id DESC`,
  );
};

export const getAuditsPage = (t: ITask<unknown>, pagination: Pagination, securityEvents = false) =>
  getPage<DbAudit>(t, {
    query: `SELECT * FROM audit_log ${securityEvents ? `WHERE ${securityEventsWhere}` : ''}`,
    pagination,
    idColumn: 'id',
    listQuery: { sort: 'created_on', order: 'descending' },
  });

export const getAuditsByActorUserId = async (
  t: ITask<unknown>,
  actorUserId: string,
): Promise<DbAudit[]> => {
  return await t.any(
    'SELECT * FROM audit_log WHERE actor_user_id = $1 ORDER BY created_on ASC',
    actorUserId,
  );
};

export const addAudit = async (t: ITask<unknown>, audit: Audit): Promise<void> => {
  const newAudit: Audit = {
    table_name: undefined,
    record_id: undefined,
    old_data: undefined,
    new_data: undefined,
    ...audit,
  };
  await t.none(
    'INSERT INTO audit_log(actor_user_id, username, action, table_name, record_id, old_data, new_data) VALUES(${actor_user_id}, ${username}, ${action}, ${table_name}, ${record_id}, ${old_data}, ${new_data})',
    newAudit,
  );
};

export const redactUserAudits = async (t: ITask<unknown>, userId: string): Promise<void> => {
  await t.none(
    `UPDATE audit_log SET
       username = CASE WHEN actor_user_id = $1 THEN NULL ELSE username END,
       old_data = CASE WHEN subject THEN NULL ELSE old_data END,
       new_data = CASE WHEN subject THEN NULL ELSE new_data END
     FROM (
       SELECT id AS subject_id,
         action <> ALL($2::text[]) AND (
           (table_name = 'users' AND record_id = $1)
           OR (actor_user_id = $1 AND table_name IS DISTINCT FROM 'users'
             AND table_name IS DISTINCT FROM 'bulletins')
         ) AS subject
       FROM audit_log
       WHERE actor_user_id = $1 OR (table_name = 'users' AND record_id = $1)
     ) s
     WHERE audit_log.id = s.subject_id`,
    [userId, Object.keys(securityEventReasons)],
  );
};
