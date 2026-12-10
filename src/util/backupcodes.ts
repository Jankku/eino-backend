import { createHmac, randomInt } from 'node:crypto';

// Crockford base32: no I, L, O or U, so codes can't be misread.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 10;
export const BACKUP_CODE_COUNT = 10;

const backupCodePattern = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

export const normalizeBackupCode = (code: string) => code.toUpperCase().replaceAll(/[\s-]/g, '');

export const isBackupCode = (code: string) => backupCodePattern.test(normalizeBackupCode(code));

export const generateBackupCodes = (): string[] =>
  Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const code = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]);
    return `${code.slice(0, 5).join('')}-${code.slice(5).join('')}`;
  });

// Codes are random with 50 bits of entropy, so a keyed fast hash is enough.
export const hashBackupCode = (code: string, secret: string) =>
  createHmac('sha256', secret).update(normalizeBackupCode(code)).digest('hex');
