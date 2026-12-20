import type { Request } from 'express';
import { success } from '../util/response.ts';
import { ErrorWithStatus, SecurityErrorWithStatus } from '../util/errorhandler.ts';
import { toDate } from '../util/date.ts';
import { generateTOTP, validateEmailOTP } from '../util/totp.ts';
import { sendTwoFactorNotice, verifyTwoFactorCode } from '../util/twofactor.ts';
import { countUnusedBackupCodes } from '../db/backupcodes.ts';
import {
  assertAttemptAllowed,
  clearFailedAttempts,
  recordFailedAttempt,
} from '../util/attemptlimit.ts';
import { addVerification, deleteVerifications, findVerification } from '../db/verification.ts';
import {
  getUserByIdForUpdate,
  isEmailAlreadyUsed,
  updateEmailAddress,
  updateEmailVerifiedTimestamp,
  type User,
} from '../db/users.ts';
import type { TypedResponse } from '../util/zod.ts';
import type { updateEmailSchema, verifyEmailSchema } from '../routes/email/index.ts';
import { isVerificationExpired } from '../util/verification.ts';
import { sendEmail } from '../util/email.ts';
import { backupCodeUsedTemplate, confirmEmailTemplate } from '../util/emailtemplates.ts';
import { db } from '../db/config.ts';
import { addAudit } from '../db/audit.ts';
import { reserveEmailSend } from '../util/emailthrottle.ts';

export const updateEmail = async (_: Request, res: TypedResponse<typeof updateEmailSchema>) => {
  const { userId, username } = res.locals;
  const { email, twoFactorCode } = res.locals.input.body;
  // Sent to the address the account had before this change.
  let backupCodeNotice: { user: User; remaining: number } | undefined;
  const result = await db.tx('updateEmail', async (t) => {
    const user = await getUserByIdForUpdate(t, userId);

    if (user.totp_enabled_on) {
      if (!twoFactorCode) {
        throw new SecurityErrorWithStatus(422, 'update_email_error', 'Two-factor code required', {
          operation: 'email_update',
          reason: 'otp_required',
          targetUserId: userId,
        });
      }

      const { usedBackupCode } = await verifyTwoFactorCode(t, {
        user,
        code: twoFactorCode,
        operation: 'email_update',
        error: { name: 'update_email_error', message: 'Incorrect two-factor code' },
      });
      if (usedBackupCode) {
        backupCodeNotice = { user, remaining: await countUnusedBackupCodes(t, userId) };
      }
    }

    // Codes sent to the previous address must not verify a new one.
    await deleteVerifications(t, { userId, type: 'email' });

    if (!email) {
      await updateEmailAddress(t, { userId, email: undefined });
      await addAudit(t, {
        actor_user_id: res.locals.userId,
        username,
        action: 'email_updated',
        old_data: { email: user.email },
        new_data: { email: undefined },
      });
      return { name: 'email_removed', message: 'Email removed' };
    }

    // Not checked against other accounts so the response doesn't reveal whether the address
    // belongs to one. An address another account has verified can't be verified here.
    if (user.email === email && user.email_verified_on) {
      return { name: 'email_already_verified', message: 'Email is already verified' };
    }

    await updateEmailAddress(t, { userId, email });
    await addAudit(t, {
      actor_user_id: res.locals.userId,
      username,
      action: 'email_updated',
      old_data: { email: user.email },
      new_data: { email },
    });
    return { name: 'email_updated', message: 'Email updated' };
  });

  if (backupCodeNotice) {
    await sendTwoFactorNotice(
      backupCodeNotice.user,
      backupCodeUsedTemplate(backupCodeNotice.remaining),
    );
  }

  res.status(200).json(success([result]));
};

export const sendConfirmationEmail = async (_req: Request, res: TypedResponse) => {
  const { userId, username } = res.locals;

  const pending = await db.tx('sendConfirmationEmail', async (t) => {
    // Locked so concurrent requests replace the code one after another.
    const user = await getUserByIdForUpdate(t, userId);

    if (!user.email) {
      throw new ErrorWithStatus(422, 'email_error', "Couldn't send confirmation email");
    }

    if (user.email_verified_on) {
      throw new ErrorWithStatus(422, 'email_already_verified', 'Email already verified');
    }

    // Counted per account, so changing the address doesn't reset the limit. Checked before
    // the ownership check below so an address owned by another account counts the same.
    const retryAfter = reserveEmailSend('email_confirmation', userId);
    if (retryAfter > 0) {
      return { send: false, retryAfter } as const;
    }
    // Answered like a sent code so the response doesn't reveal that another account
    // owns the address. Without a code the address can't be verified.
    if (await isEmailAlreadyUsed(t, { userId, email: user.email })) {
      await deleteVerifications(t, { userId, type: 'email' });
      return { send: false } as const;
    }

    const totp = generateTOTP({
      label: user.email,
      period: 60 * 15, // 15 minutes
    });

    await deleteVerifications(t, { userId, type: 'email' });
    await addVerification(t, {
      ...totp,
      user_id: userId,
      type: 'email',
      target: totp.label,
      expires_on: toDate(Temporal.Now.instant().add({ minutes: 15 })),
    });

    return { send: true, email: user.email, otp: totp.otp } as const;
  });

  if (!pending.send) {
    if (pending.retryAfter) {
      res.set('Retry-After', String(pending.retryAfter));
      throw new ErrorWithStatus(
        429,
        'email_rate_limited',
        `Too many confirmation emails requested. Try again in ${pending.retryAfter} seconds`,
      );
    }
    res
      .status(200)
      .json(
        success([
          { name: 'email_pending_verification', message: 'Verification code sent to email' },
        ]),
      );
    return;
  }
  const { email, otp } = pending;

  const emailResponse = await sendEmail({
    recipient: email,
    template: confirmEmailTemplate(otp),
  });

  if (!emailResponse.success) {
    throw new ErrorWithStatus(424, 'email_error', "Couldn't send confirmation email");
  }

  await db.task('sendConfirmationEmail', (t) =>
    addAudit(t, {
      actor_user_id: userId,
      username,
      action: 'email_verification_email_sent',
    }),
  );

  res
    .status(200)
    .json(
      success([{ name: 'email_pending_verification', message: 'Verification code sent to email' }]),
    );
};

export const verifyEmail = async (_: Request, res: TypedResponse<typeof verifyEmailSchema>) => {
  const { userId, username } = res.locals;
  const { otp } = res.locals.input.body;

  await db.tx('verifyEmail', async (t) => {
    // Locked so a code can be used only once.
    const user = await getUserByIdForUpdate(t, userId);

    if (!user.email) {
      throw new SecurityErrorWithStatus(422, 'email_verification_error', "Couldn't verify email", {
        operation: 'email_verify',
        reason: 'email_missing',
        targetUserId: userId,
      });
    }

    const verification = await findVerification(t, {
      userId,
      type: 'email',
      target: user.email,
    });
    if (!verification) {
      throw new SecurityErrorWithStatus(
        422,
        'email_verification_error',
        'Invalid one-time password',
        {
          operation: 'email_verify',
          reason: 'verification_missing',
          targetUserId: userId,
        },
      );
    }

    if (verification.expires_on && isVerificationExpired(verification.expires_on)) {
      await deleteVerifications(t, { userId, type: 'email' });
      throw new SecurityErrorWithStatus(422, 'email_verification_expired', 'Verification expired', {
        operation: 'email_verify',
        reason: 'verification_expired',
        targetUserId: userId,
      });
    }

    assertAttemptAllowed('email_verification', userId, {
      name: 'email_verification_error',
      operation: 'email_verify',
      targetUserId: userId,
    });
    if (!validateEmailOTP({ otp, ...verification })) {
      recordFailedAttempt('email_verification', userId);
      throw new SecurityErrorWithStatus(
        422,
        'email_verification_error',
        'Invalid one-time password',
        { operation: 'email_verify', reason: 'invalid_otp', targetUserId: userId },
      );
    }

    await deleteVerifications(t, { userId, type: 'email' });
    clearFailedAttempts('email_verification', userId);
    await updateEmailVerifiedTimestamp(t, { userId, email: user.email });
    await addAudit(t, {
      actor_user_id: res.locals.userId,
      username,
      action: 'email_verified',
      old_data: { email: user.email },
    });
  });

  res.status(200).json(success([{ name: 'email_verified', message: 'Email verified' }]));
};
