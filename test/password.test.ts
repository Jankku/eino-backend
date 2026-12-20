import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { generatePasswordHash, shouldUpgradePassword, verifyPassword } from '../src/util/password.ts';

const password = 'Correct-Horse-Battery-Staple-91';

describe('verifyPassword', () => {
  test('verifies argon2id hashes', async () => {
    const hash = await generatePasswordHash(password);
    assert.match(hash, /^\$argon2id\$v=19\$m=26624,t=2,p=1\$/);
    assert.ok(await verifyPassword(password, hash));
    assert.ok(!(await verifyPassword(`${password}x`, hash)));
  });

  test('verifies argon2id hashes with parameters in any order', async () => {
    const standardHash = await generatePasswordHash(password);
    const hash = standardHash.replace('m=26624,t=2,p=1', 'm=26624,p=1,t=2');
    assert.ok(await verifyPassword(password, hash));
    assert.ok(!(await verifyPassword(`${password}x`, hash)));
  });

  test('verifies legacy bcrypt hashes', async () => {
    const hash = await Bun.password.hash(password, { algorithm: 'bcrypt', cost: 4 });
    assert.ok(await verifyPassword(password, hash));
    assert.ok(await verifyPassword(password, hash.replace('$2b$', '$2a$')));
    assert.ok(!(await verifyPassword(`${password}x`, hash)));
  });

  test('verifies legacy bcrypt hashes of passwords over 72 bytes like the bcrypt library', async () => {
    // Created by the bcrypt npm package, which compared only the first 72 bytes.
    const hash = '$2b$04$ItkMYVE1k2HkkObbA8se/.nVZOTkfufKkEGVX9y9T2YGmyFEaYOl6';
    const longPassword = `${'ä'.repeat(40)}tail`; // 84 bytes
    assert.ok(await verifyPassword(longPassword, hash));
    assert.ok(await verifyPassword(`${'ä'.repeat(36)}other`, hash));
    assert.ok(!(await verifyPassword(`${'ä'.repeat(35)}x`, hash)));
  });

  test('rejects missing and unknown hashes', async () => {
    assert.ok(!(await verifyPassword(password)));
    assert.ok(!(await verifyPassword(password, 'plaintext')));
  });
});

describe('shouldUpgradePassword', () => {
  test('upgrades bcrypt credentials below the 72-byte boundary', () => {
    assert.ok(shouldUpgradePassword(password, '$2b$12$hash'));
    assert.ok(!shouldUpgradePassword('a'.repeat(72), '$2b$12$hash'));
    assert.ok(!shouldUpgradePassword(password, '$argon2id$hash'));
  });
});
