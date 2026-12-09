import type { ITask } from 'pg-promise';
import { findVerification, setVerificationLastUsedCounter } from '../db/verification.ts';
import { matchTOTP } from './totp.ts';
import { SecurityErrorWithStatus } from './errorhandler.ts';
import type { SecurityOperation } from './securityaudit.ts';
import { assertAttemptAllowed, clearFailedAttempts, recordFailedAttempt } from './attemptlimit.ts';

/**
Checks a two-factor code and throws if it is incorrect or already used.
With `consume`, the code can't be used again. Call it only while the user row is locked.
*/
export const verifyTwoFactorCode = async (
  t: ITask<unknown>,
  {
    userId,
    code,
    operation,
    error,
    consume = true,
  }: {
    userId: string;
    code: string;
    operation: SecurityOperation;
    error: { name: string; message: string };
    consume?: boolean;
  },
): Promise<void> => {
  const verification = await findVerification(t, { userId, type: '2fa' });

  assertAttemptAllowed('two_factor', userId, { name: error.name, operation, targetUserId: userId });
  const counter = verification ? matchTOTP({ otp: code, ...verification }) : undefined;
  if (
    !verification ||
    counter === undefined ||
    (verification.last_used_counter !== null && counter <= verification.last_used_counter)
  ) {
    recordFailedAttempt('two_factor', userId);
    throw new SecurityErrorWithStatus(422, error.name, error.message, {
      operation,
      reason: 'invalid_otp',
      targetUserId: userId,
    });
  }
  clearFailedAttempts('two_factor', userId);

  if (consume) {
    await setVerificationLastUsedCounter(t, { id: verification.id, counter });
  }
};
