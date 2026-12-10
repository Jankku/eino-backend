import type { ITask } from 'pg-promise';
import { pgp } from './config.ts';

const backupCodesCs = new pgp.helpers.ColumnSet(['user_id', 'code_hash'], {
  table: 'two_factor_backup_codes',
});

/** Replaces all of the user's backup codes. */
export const replaceBackupCodes = async (
  t: ITask<unknown>,
  { userId, codeHashes }: { userId: string; codeHashes: string[] },
) => {
  await deleteBackupCodes(t, userId);
  const values = codeHashes.map((code_hash) => ({ user_id: userId, code_hash }));
  await t.none(pgp.helpers.insert(values, backupCodesCs));
};

export const deleteBackupCodes = async (t: ITask<unknown>, userId: string) => {
  await t.none('DELETE FROM two_factor_backup_codes WHERE user_id = $1', userId);
};

export const hasUnusedBackupCode = async (
  t: ITask<unknown>,
  { userId, codeHash }: { userId: string; codeHash: string },
): Promise<boolean> => {
  const row = await t.oneOrNone(
    'SELECT 1 FROM two_factor_backup_codes WHERE user_id = $1 AND code_hash = $2 AND used_on IS NULL',
    [userId, codeHash],
  );
  return row !== null;
};

/** Marks the code used. Returns false if it doesn't exist or was already used. */
export const consumeBackupCode = async (
  t: ITask<unknown>,
  { userId, codeHash }: { userId: string; codeHash: string },
): Promise<boolean> => {
  const row = await t.oneOrNone(
    `UPDATE two_factor_backup_codes SET used_on = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND code_hash = $2 AND used_on IS NULL
     RETURNING id`,
    [userId, codeHash],
  );
  return row !== null;
};

export const countUnusedBackupCodes = async (t: ITask<unknown>, userId: string) => {
  const { count } = await t.one<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM two_factor_backup_codes WHERE user_id = $1 AND used_on IS NULL',
    userId,
  );
  return count;
};
