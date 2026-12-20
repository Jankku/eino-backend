const argon2Options = {
  algorithm: 'argon2id',
  memoryCost: 26_624, // 26 MB
  timeCost: 2,
} satisfies Bun.Password.Argon2Algorithm;

const isBcryptHash = (hash: string): boolean => /^\$2[ab]\$/.test(hash);

export const generatePasswordHash = (password: string): Promise<string> =>
  Bun.password.hash(password, argon2Options);

// Random, non-account credentials generated once with the production KDF settings.
const dummyArgon2Hash =
  '$argon2id$v=19$m=26624,t=2,p=1$Rc06xlhZZC+3oMMWqZuUfg$4nyyXiCak+maColc7nhoBuiCFlOnRiBKu8Vy7F0L/o8';
const dummyBcryptHash = '$2b$12$tgMVG8Eif718FU/rxL61cOW.b/PUhBlagBlreY9PS3PozvrxVCmbq';

export const verifyPassword = async (password: string, hash?: string): Promise<boolean> => {
  try {
    const bcryptHash = !!hash && isBcryptHash(hash);
    const argon2Hash = !!hash && hash.startsWith('$argon2id$');
    // Always run both KDFs, including for missing accounts, while legacy bcrypt
    // credentials are being migrated (legacy bcrypt cost: 12). Keep dummy costs
    // aligned with stored credentials. Dummy results must never authenticate.
    const bcryptMatches = await Bun.password.verify(password, bcryptHash ? hash : dummyBcryptHash);
    const argon2Matches = await Bun.password.verify(password, argon2Hash ? hash : dummyArgon2Hash);
    return (bcryptHash && bcryptMatches) || (argon2Hash && argon2Matches);
  } catch {
    throw new Error('Password verification failed');
  }
};

// bcrypt cannot authenticate the suffix at or beyond its 72-byte boundary, and Bun
// pre-hashes longer passwords, so they no longer verify against legacy hashes.
// Those accounts need an explicit password reset to establish an Argon2 credential.
export const shouldUpgradePassword = (password: string, hash: string): boolean =>
  isBcryptHash(hash) && Buffer.byteLength(password, 'utf8') < 72;
