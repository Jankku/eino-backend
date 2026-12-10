import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  BACKUP_CODE_COUNT,
  generateBackupCodes,
  hashBackupCode,
  isBackupCode,
  normalizeBackupCode,
} from '../src/util/backupcodes.ts';

const secret = 'a'.repeat(32);

describe('generateBackupCodes', () => {
  test('generates unique, formatted codes', () => {
    const codes = generateBackupCodes();
    assert.equal(codes.length, BACKUP_CODE_COUNT);
    assert.equal(new Set(codes).size, codes.length);
    for (const code of codes) {
      assert.match(code, /^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
      assert.ok(isBackupCode(code));
    }
  });
});

describe('normalizeBackupCode', () => {
  test('uppercases and strips dashes and whitespace', () => {
    assert.equal(normalizeBackupCode(' abcde-fghjk '), 'ABCDEFGHJK');
    assert.equal(normalizeBackupCode('ABCDE FGHJK'), 'ABCDEFGHJK');
  });
});

describe('isBackupCode', () => {
  test('accepts backup codes in any case and separator', () => {
    assert.ok(isBackupCode('ABCDE-FGHJK'));
    assert.ok(isBackupCode('abcdefghjk'));
    assert.ok(isBackupCode('abcde fghjk'));
  });

  test('rejects TOTP codes and invalid input', () => {
    assert.ok(!isBackupCode('123456'));
    assert.ok(!isBackupCode(''));
    assert.ok(!isBackupCode('ABCDE-FGHJ'));
    assert.ok(!isBackupCode('ABCDE-FGHJKM'));
    // I, L, O and U aren't in the alphabet.
    assert.ok(!isBackupCode('ABCDE-FGHJI'));
    assert.ok(!isBackupCode('ABCDE-FGHJU'));
  });
});

describe('hashBackupCode', () => {
  test('hashes equivalent inputs the same', () => {
    assert.equal(hashBackupCode('ABCDE-FGHJK', secret), hashBackupCode('abcdefghjk', secret));
  });

  test('depends on the code and the secret', () => {
    const hash = hashBackupCode('ABCDE-FGHJK', secret);
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.notEqual(hash, hashBackupCode('ABCDE-FGHJM', secret));
    assert.notEqual(hash, hashBackupCode('ABCDE-FGHJK', 'b'.repeat(32)));
  });
});
