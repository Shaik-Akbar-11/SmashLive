import crypto from 'crypto';
import bcrypt from 'bcryptjs';

let argon2Module: typeof import('argon2') | null | undefined;

function getArgon2(): typeof import('argon2') | null {
  if (argon2Module !== undefined) return argon2Module;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    argon2Module = require('argon2');
  } catch {
    argon2Module = null;
  }
  return argon2Module ?? null;
}

export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_LENGTH = 256;

// Common breached/weak passphrases & keyboard sequences (all lowercased)
const COMMON_WEAK_PASSWORDS = new Set([
  'password1234567',
  'password12345678',
  '123456789012345',
  '1234567890123456',
  'qwertyuiopasdfg',
  'qwertyuiop12345',
  'abcdefghijklmno',
  'abcdefghijklmnop',
  'iloveyou1234567',
  'welcome12345678',
  'smashlive123456',
  'smashlive1234567',
  'badminton123456',
  'badminton1234567',
  'letmein12345678',
  'correcthorsebatterystaple',
  'thisismypassword',
  'changeme1234567',
  'admin1234567890',
  'football1234567',
  'passphrase12345',
]);

export interface PasswordCheckResult {
  valid: boolean;
  message?: string;
}

export function validatePasswordStrength(password: string, email?: string, name?: string): PasswordCheckResult {
  if (typeof password !== 'string') {
    return { valid: false, message: 'Password is required.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    };
  }

  const lower = password.toLowerCase();
  const compact = lower.replace(/\s+/g, '');

  // Reject single repeated character (e.g. "aaaaaaaaaaaaaaaa")
  if (/^(.)\1+$/.test(password)) {
    return { valid: false, message: 'Please choose a less predictable passphrase.' };
  }

  if (COMMON_WEAK_PASSWORDS.has(compact) || COMMON_WEAK_PASSWORDS.has(lower)) {
    return {
      valid: false,
      message: 'This password appears in common breach lists. Please choose a unique passphrase.',
    };
  }

  if (email) {
    const localPart = email.split('@')[0]?.toLowerCase() || '';
    if (localPart.length >= 4 && compact === localPart) {
      return { valid: false, message: 'Password cannot be the same as your email address.' };
    }
    if (localPart.length >= 5 && compact.includes(localPart) && compact.length < localPart.length + 5) {
      return { valid: false, message: 'Please avoid basing your password closely on your email.' };
    }
  }

  if (name) {
    const cleanName = name.toLowerCase().replace(/\s+/g, '');
    if (cleanName.length >= 5 && compact === cleanName) {
      return { valid: false, message: 'Password cannot be the same as your name.' };
    }
  }

  return { valid: true };
}

/** Hash a password using Argon2id (preferred) with scrypt fallback if native binary unavailable. */
export async function hashPassword(password: string): Promise<string> {
  const argon2 = getArgon2();
  if (argon2) {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456, // 19 MiB (OWASP recommended baseline for Argon2id)
      timeCost: 2,
      parallelism: 1,
    });
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `$scrypt$${salt}$${derived.toString('hex')}`;
}

/** Timing-safe verification supporting Argon2id, scrypt fallback, and legacy bcrypt hashes. */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) return false;
  try {
    if (hash.startsWith('$argon2')) {
      const argon2 = getArgon2();
      if (!argon2) return false;
      return await argon2.verify(hash, password);
    }
    if (hash.startsWith('$scrypt$')) {
      const parts = hash.split('$');
      if (parts.length !== 4) return false;
      const [, , salt, hexKey] = parts;
      const derived = await new Promise<Buffer>((resolve, reject) => {
        crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
          if (err) reject(err);
          else resolve(key);
        });
      });
      const expected = Buffer.from(hexKey, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    }
    if (hash.startsWith('$2')) {
      return await bcrypt.compare(password, hash);
    }
    return false;
  } catch {
    return false;
  }
}

/** Dummy hash verification to equalize timing when a user does not exist (anti-enumeration). */
let dummyHashPromise: Promise<string> | null = null;
export async function consumeDummyPasswordVerify(password: string): Promise<void> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('smashlive_timing_equalizer_never_matches_any_user_9f3a');
  }
  const dummy = await dummyHashPromise;
  await verifyPassword(password, dummy).catch(() => {});
}
