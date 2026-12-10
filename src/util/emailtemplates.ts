import type { EmailTemplate } from '../util/email.ts';

export const confirmEmailTemplate = (totp: string): EmailTemplate => ({
  category: 'confirm_email',
  subject: 'Confirm your email',
  text: `
    Enter the following one-time code to confirm your email:
    
    ${totp}

    If you didn't request to confirm your email, you can ignore this email.
    `,
});

export const resetPasswordTemplate = (totp: string): EmailTemplate => ({
  category: 'reset_password',
  subject: 'Reset your password',
  text: `
    To reset your password, input the following one-time code on the reset password page:

    ${totp}

    If you didn't request a password reset, you can ignore this email.
    `,
});

export const backupCodeUsedTemplate = (remaining: number): EmailTemplate => ({
  category: 'backup_code_used',
  subject: 'A backup code was used',
  text: `
    A two-factor backup code was just used on your account.
    You have ${remaining} unused backup ${remaining === 1 ? 'code' : 'codes'} left.

    If this wasn't you, change your password and regenerate your backup codes.
    `,
});

export const backupCodesRegeneratedTemplate = (usedBackupCode: boolean): EmailTemplate => ({
  category: 'backup_codes_regenerated',
  subject: 'Your backup codes were regenerated',
  text: `
    Your two-factor backup codes were regenerated${usedBackupCode ? ' using a backup code' : ''}. Your previous codes no longer work.

    If this wasn't you, change your password and regenerate your backup codes.
    `,
});
