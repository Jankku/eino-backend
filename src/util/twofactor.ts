import type { ITask } from 'pg-promise';
import { findVerification, setVerificationLastUsedCounter } from '../db/verification.ts';
import { consumeBackupCode, hasUnusedBackupCode } from '../db/backupcodes.ts';
import { addAudit } from '../db/audit.ts';
import { config } from '../config.ts';
import { matchTOTP } from './totp.ts';
import { hashBackupCode, isBackupCode } from './backupcodes.ts';
import { SecurityErrorWithStatus } from './errorhandler.ts';
import type { SecurityOperation } from './securityaudit.ts';
import { sendEmail } from './email.ts';
import type { EmailTemplate } from './email.ts';
import { logError } from './logger.ts';
import { assertAttemptAllowed, clearFailedAttempts, recordFailedAttempt } from './attemptlimit.ts';

type TwoFactorInput = {
  user: { user_id: string; username: string };
  code: string;
  operation: SecurityOperation;
  error: { name: string; message: string };
  consume: boolean;
};

const rejectCode = ({ user, operation, error }: TwoFactorInput, message = error.message) => {
  recordFailedAttempt('two_factor', user.user_id);
  return new SecurityErrorWithStatus(422, error.name, message, {
    operation,
    reason: 'invalid_otp',
    targetUserId: user.user_id,
  });
};

const verifyTOTP = async (t: ITask<unknown>, input: TwoFactorInput) => {
  const userId = input.user.user_id;
  const verification = await findVerification(t, { userId, type: '2fa' });

  assertAttemptAllowed('two_factor', userId, {
    name: input.error.name,
    operation: input.operation,
    targetUserId: userId,
  });
  const counter = verification ? matchTOTP({ otp: input.code, ...verification }) : undefined;
  if (!verification || counter === undefined) throw rejectCode(input);
  if (verification.last_used_counter !== null && counter <= verification.last_used_counter) {
    throw rejectCode(input, 'Code already used. Wait for a new code in your authenticator app');
  }
  clearFailedAttempts('two_factor', userId);

  if (input.consume) {
    await setVerificationLastUsedCounter(t, { id: verification.id, counter });
  }
};

const verifyBackupCode = async (t: ITask<unknown>, input: TwoFactorInput) => {
  const { user, operation } = input;
  const key = {
    userId: user.user_id,
    codeHash: hashBackupCode(input.code, config.TWO_FACTOR_BACKUP_CODE_SECRET),
  };

  assertAttemptAllowed('two_factor', user.user_id, {
    name: input.error.name,
    operation,
    targetUserId: user.user_id,
  });
  const matches = input.consume
    ? await consumeBackupCode(t, key)
    : await hasUnusedBackupCode(t, key);
  if (!matches) throw rejectCode(input);
  clearFailedAttempts('two_factor', user.user_id);

  if (input.consume) {
    await addAudit(t, {
      actor_user_id: user.user_id,
      username: user.username,
      action: 'two_factor_backup_code_used',
      new_data: { operation },
    });
  }
};

/**
Checks a TOTP or backup code and throws if it is incorrect or already used.
With `consume`, the code can't be used again. Call it only while the user row is locked.
Returns whether a backup code was used.
*/
export const verifyTwoFactorCode = async (
  t: ITask<unknown>,
  { consume = true, ...input }: Omit<TwoFactorInput, 'consume'> & { consume?: boolean },
): Promise<{ usedBackupCode: boolean }> => {
  if (isBackupCode(input.code)) {
    await verifyBackupCode(t, { ...input, consume });
    return { usedBackupCode: true };
  }
  await verifyTOTP(t, { ...input, consume });
  return { usedBackupCode: false };
};

/** Sends a security notice to a verified email. Call only after the transaction commits. */
export const sendTwoFactorNotice = async (
  user: { email?: string | null; email_verified_on?: Date | null },
  template: EmailTemplate,
) => {
  if (!user.email || !user.email_verified_on) return;
  await sendEmail({ recipient: user.email, template }).catch(logError);
};
