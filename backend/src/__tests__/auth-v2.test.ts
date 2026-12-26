/**
 * Comprehensive Authentication v2 Test Suite
 * Isolated in-memory mocks — never touches production MongoDB or sends real emails.
 */

jest.mock('mongoose', () => {
  const actual = jest.requireActual('mongoose');
  return {
    ...actual,
    connect: jest.fn().mockResolvedValue({}),
    connection: { readyState: 1 },
  };
});

const users: any[] = [];
const sessions: any[] = [];
const authTokens: any[] = [];
let uid = 1;
let sid = 1;
let tid = 1;

function wrapUser(doc: any) {
  if (!doc) return null;
  if (!doc.toObject) {
    doc.toObject = () => ({ ...doc });
  }
  if (!doc.save) {
    doc.save = jest.fn(async function (this: any) {
      const idx = users.findIndex((u) => String(u._id) === String(this._id));
      if (idx >= 0) users[idx] = { ...this };
      else users.push({ ...this });
      return this;
    });
  }
  return doc;
}

function chainable<T>(value: T) {
  const obj: any = {
    select: jest.fn(() => obj),
    sort: jest.fn(() => obj),
    limit: jest.fn(() => obj),
    lean: jest.fn(async () => value),
    then: (resolve: any, reject: any) => Promise.resolve(value).then(resolve, reject),
  };
  return obj;
}

const UserMock: any = jest.fn(function (this: any, data: any) {
  Object.assign(this, {
    role: 'player',
    accountStatus: 'active',
    authProviders: [],
    emailVerified: false,
    onboardingComplete: false,
    rankingPoints: 0,
    matchesPlayed: 0,
    tokenVersion: 0,
    ...data,
  });
  this._id = String(uid++);
  wrapUser(this);
});

UserMock.findOne = jest.fn((q: any) => {
  const found = users.find((u) => {
    if (q.email !== undefined && u.email !== q.email) return false;
    if (q.googleSub !== undefined && u.googleSub !== q.googleSub) return false;
    if (q.username !== undefined && u.username !== q.username) return false;
    if (q.smashId !== undefined && u.smashId !== q.smashId) return false;
    if (q._id?.$ne !== undefined && String(u._id) === String(q._id.$ne)) return false;
    return true;
  }) ?? null;
  return chainable(found ? wrapUser(found) : null);
});

UserMock.findById = jest.fn((id: string) => {
  const found = users.find((u) => String(u._id) === String(id)) ?? null;
  return chainable(found ? wrapUser(found) : null);
});

UserMock.findByIdAndUpdate = jest.fn((id: string, update: any) => {
  const u = users.find((x) => String(x._id) === String(id));
  if (!u) return chainable(null);
  if (update?.$set) Object.assign(u, update.$set);
  if (update?.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      u[k] = (Number(u[k]) || 0) + Number(v);
    }
  }
  if (!update?.$set && !update?.$inc) Object.assign(u, update);
  return chainable(wrapUser(u));
});

UserMock.countDocuments = jest.fn(async () => users.length);

jest.mock('../models/User', () => ({ User: UserMock }));

const SessionMock: any = {
  create: jest.fn(async (data: any) => {
    const doc: any = {
      ...data,
      _id: String(sid++),
      createdAt: new Date(),
      updatedAt: new Date(),
      revokedAt: null,
      replacedByHash: null,
      save: jest.fn(async function (this: any) {
        const idx = sessions.findIndex((s) => String(s._id) === String(this._id));
        if (idx >= 0) sessions[idx] = { ...this };
        return this;
      }),
    };
    sessions.push(doc);
    return doc;
  }),
  findOne: jest.fn(async (q: any) => {
    return sessions.find((s) => {
      if (q.tokenHash !== undefined && s.tokenHash !== q.tokenHash) return false;
      return true;
    }) ?? null;
  }),
  findOneAndUpdate: jest.fn(async (q: any, update: any) => {
    const s = sessions.find((x) => {
      if (q._id !== undefined && String(x._id) !== String(q._id)) return false;
      if (q.userId !== undefined && String(x.userId) !== String(q.userId)) return false;
      if (q.revokedAt === null && x.revokedAt !== null) return false;
      if (q.replacedByHash === null && x.replacedByHash !== null) return false;
      return true;
    });
    if (!s) return null;
    if (update?.$set) Object.assign(s, update.$set);
    return s;
  }),
  updateMany: jest.fn(async (q: any, update: any) => {
    sessions.forEach((s) => {
      if (q.familyId !== undefined && s.familyId !== q.familyId) return;
      if (q.userId !== undefined && String(s.userId) !== String(q.userId)) return;
      if (q.revokedAt === null && s.revokedAt !== null) return;
      if (update?.$set) Object.assign(s, update.$set);
    });
    return { modifiedCount: 1 };
  }),
  find: jest.fn((q: any) => {
    const list = sessions.filter((s) => {
      if (q.userId !== undefined && String(s.userId) !== String(q.userId)) return false;
      if (q.revokedAt === null && s.revokedAt !== null) return false;
      if (q.expiresAt?.$gt && s.expiresAt <= q.expiresAt.$gt) return false;
      return true;
    });
    return chainable(list);
  }),
};

jest.mock('../models/Session', () => ({ Session: SessionMock }));

const AuthTokenMock: any = {
  create: jest.fn(async (data: any) => {
    const doc = { ...data, _id: String(tid++), usedAt: null, createdAt: new Date() };
    authTokens.push(doc);
    return doc;
  }),
  deleteMany: jest.fn(async (q: any) => {
    for (let i = authTokens.length - 1; i >= 0; i--) {
      const t = authTokens[i];
      if (String(t.userId) === String(q.userId) && t.type === q.type && t.usedAt === null) {
        authTokens.splice(i, 1);
      }
    }
    return { deletedCount: 1 };
  }),
  findOne: jest.fn((q: any) => {
    const matches = authTokens.filter((t) => {
      if (q.userId !== undefined && String(t.userId) !== String(q.userId)) return false;
      if (q.tokenHash !== undefined && t.tokenHash !== q.tokenHash) return false;
      if (q.type !== undefined && t.type !== q.type) return false;
      if (q.usedAt === null && t.usedAt !== null) return false;
      if (q.expiresAt?.$gt && t.expiresAt <= q.expiresAt.$gt) return false;
      return true;
    });
    return chainable(matches[0] ?? null);
  }),
  findOneAndUpdate: jest.fn(async (q: any, update: any) => {
    const t = authTokens.find((x) => {
      if (q._id !== undefined && String(x._id) !== String(q._id)) return false;
      if (q.tokenHash !== undefined && x.tokenHash !== q.tokenHash) return false;
      if (q.type !== undefined && x.type !== q.type) return false;
      if (q.usedAt === null && x.usedAt !== null) return false;
      if (q.expiresAt?.$gt && x.expiresAt <= q.expiresAt.$gt) return false;
      return true;
    });
    if (!t) return null;
    if (update?.$set) Object.assign(t, update.$set);
    return t;
  }),
};

jest.mock('../models/AuthToken', () => ({ AuthToken: AuthTokenMock }));

const mockGoogleVerify = jest.fn();
jest.mock('../services/google.service', () => ({
  verifyGoogleCredential: (...args: any[]) => mockGoogleVerify(...args),
}));

import {
  validatePasswordStrength,
  hashPassword,
  verifyPassword,
} from '../services/password.service';
import { SessionService, hashToken } from '../services/session.service';
import { AuthService, buildSelfProfile } from '../services/auth.service';
import { setEmailProvider } from '../services/otp.service';
import { stripSensitiveDeep } from '../utils/publicDto';
import { buildVerificationEmail, buildPasswordResetEmail } from '../services/email.provider';

const sentLinks: string[] = [];
setEmailProvider({
  sendOtpEmail: jest.fn(async () => {}),
  sendEmail: jest.fn(async (_to, _subject, html) => {
    const m = html.match(/token=([^"&]+)/);
    if (m) sentLinks.push(decodeURIComponent(m[1]));
  }),
});

function reset() {
  users.length = 0;
  sessions.length = 0;
  authTokens.length = 0;
  sentLinks.length = 0;
  uid = 1;
  sid = 1;
  tid = 1;
  mockGoogleVerify.mockReset();
}

describe('Password security policy & Argon2id hashing', () => {
  it('enforces 8-character minimum length', () => {
    expect(validatePasswordStrength('short1').valid).toBe(false);
    expect(validatePasswordStrength('myPass99').valid).toBe(true);
    expect(validatePasswordStrength('a strong badminton passphrase!').valid).toBe(true);
  });

  it('rejects common breached and repeated passwords', () => {
    expect(validatePasswordStrength('password12345678').valid).toBe(false);
    expect(validatePasswordStrength('aaaaaaaaaaaaaaaa').valid).toBe(false);
    expect(validatePasswordStrength('playerone@example.com'.split('@')[0], 'playerone@example.com').valid).toBe(false);
  });

  it('hashes with Argon2id (or scrypt fallback) and never stores plaintext', async () => {
    const pw = 'clear smash net drop rally 2026!';
    const hash = await hashPassword(pw);
    expect(hash).not.toBe(pw);
    expect(hash.startsWith('$argon2id$') || hash.startsWith('$scrypt$')).toBe(true);
    expect(await verifyPassword(pw, hash)).toBe(true);
    expect(await verifyPassword('wrong passphrase value 999', hash)).toBe(false);
  });
});

describe('Email + password registration, verification & login', () => {
  beforeEach(reset);

  it('registers user with unverified status, sends verification link, blocks login until verified', async () => {
    const reg = await AuthService.registerWithPassword({
      name: 'Ravi Kumar',
      email: '  RAVI@Example.COM ',
      password: 'court shuttlecock smash rally 42!',
    });
    expect(reg.emailSent).toBe(true);
    expect(users).toHaveLength(1);
    expect(users[0].email).toBe('ravi@example.com');
    expect(users[0].emailVerified).toBe(false);
    expect(users[0].role).toBe('player');
    expect(users[0].passwordHash).not.toContain('court shuttlecock');
    expect(sentLinks).toHaveLength(1);

    // Login before verification must fail
    await expect(
      AuthService.loginWithPassword({
        email: 'ravi@example.com',
        password: 'court shuttlecock smash rally 42!',
      })
    ).rejects.toThrow('verify your email');

    // Verify email with single-use token — also establishes a persistent session immediately
    const verified = await AuthService.verifyEmailToken(sentLinks[0]);
    expect(users[0].emailVerified).toBe(true);
    expect(verified.accessToken).toBeTruthy();
    expect(verified.refreshToken).toBeTruthy();
    expect(verified.user?.emailVerified).toBe(true);

    // Reusing verification token fails
    await expect(AuthService.verifyEmailToken(sentLinks[0])).rejects.toThrow('Invalid or expired');

    // Wrong password returns generic failure
    await expect(
      AuthService.loginWithPassword({
        email: 'ravi@example.com',
        password: 'definitely wrong passphrase 123',
      })
    ).rejects.toThrow('Invalid email or password.');

    // Correct password succeeds & issues refresh session
    const res = await AuthService.loginWithPassword({
      email: 'ravi@example.com',
      password: 'court shuttlecock smash rally 42!',
    });
    expect(res.accessToken).toBeTruthy();
    expect(res.refreshToken).toBeTruthy();
    expect((res.user as any).passwordHash).toBeUndefined();
  });

  it('rejects duplicate email registration', async () => {
    await AuthService.registerWithPassword({
      name: 'First',
      email: 'dup@example.com',
      password: 'unique strong passphrase one!',
    });
    await expect(
      AuthService.registerWithPassword({
        name: 'Second',
        email: 'dup@example.com',
        password: 'unique strong passphrase two!',
      })
    ).rejects.toThrow();
    expect(users).toHaveLength(1);
  });
});

describe('Google Sign-In & secure account linking', () => {
  beforeEach(reset);

  it('creates a new Google user with player role and triggers onboarding', async () => {
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'google-sub-123',
      email: 'gplayer@example.com',
      emailVerified: true,
      name: 'Google Player',
      picture: 'https://example.com/pic.png',
    });

    const res = await AuthService.authenticateWithGoogle('fake-valid-token-string-123456789');
    expect(res.isNewUser).toBe(true);
    expect(res.user.role).toBe('player');
    expect(res.user.onboardingComplete).toBe(false);
    expect(res.user.hasGoogle).toBe(true);
    expect((res.user as any).googleSub).toBeUndefined();
  });

  it('auto-links Google login to an existing legacy OTP account without forcing password creation', async () => {
    users.push(
      wrapUser({
        _id: '99',
        name: 'Existing Player',
        email: 'same@example.com',
        emailVerified: true,
        role: 'player',
        smashId: 'SMA260099',
        authProviders: ['otp'],
        rankingPoints: 450,
        matchesPlayed: 12,
        onboardingComplete: false,
      })
    );
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'google-sub-999',
      email: 'same@example.com',
      emailVerified: true,
      name: 'Same Email',
      picture: 'https://example.com/a.png',
    });

    const res = await AuthService.authenticateWithGoogle('fake-valid-token-string-123456789');
    expect(users).toHaveLength(1);
    expect(res.isNewUser).toBe(false);
    expect(res.linkedExisting).toBe(true);
    expect(String(res.user._id)).toBe('99');
    expect(res.user.smashId).toBe('SMA260099');
    expect(res.user.rankingPoints).toBe(450);
    expect(res.user.onboardingComplete).toBe(true);
    expect(res.user.hasGoogle).toBe(true);
    expect(res.accessToken).toBeTruthy();
    expect(users[0].googleSub).toBe('google-sub-999');
  });

  it('auto-links Google login to an existing verified password account and preserves password', async () => {
    users.push(
      wrapUser({
        _id: '101',
        name: 'Pw Player',
        email: 'pw@example.com',
        emailVerified: true,
        passwordHash: '$argon2id$existing-valid-hash',
        role: 'referee',
        authProviders: ['password'],
        rankingPoints: 700,
      })
    );
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'google-sub-101',
      email: 'pw@example.com',
      emailVerified: true,
      name: 'Pw Player',
      picture: '',
    });

    const res = await AuthService.authenticateWithGoogle('fake-valid-token-string-123456789');
    expect(users).toHaveLength(1);
    expect(res.linkedExisting).toBe(true);
    expect(res.user.role).toBe('referee');
    expect(res.user.hasPassword).toBe(true);
    expect(res.user.hasGoogle).toBe(true);
    expect(users[0].passwordHash).toBe('$argon2id$existing-valid-hash');
  });

  it('defends against pre-account takeover when Google owner signs into an unverified password account', async () => {
    users.push(
      wrapUser({
        _id: '102',
        name: 'Pre Registered',
        email: 'victim@example.com',
        emailVerified: false,
        passwordHash: '$argon2id$attacker-hash',
        tokenVersion: 0,
        authProviders: ['password'],
      })
    );
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'google-sub-victim',
      email: 'victim@example.com',
      emailVerified: true,
      name: 'Real Owner',
      picture: '',
    });

    const res = await AuthService.authenticateWithGoogle('fake-valid-token-string-123456789');
    expect(users).toHaveLength(1);
    expect(res.linkedExisting).toBe(true);
    expect(res.user.emailVerified).toBe(true);
    expect(res.user.hasGoogle).toBe(true);
    expect(res.user.hasPassword).toBe(false);
    expect(users[0].passwordHash).toBeUndefined();
    expect(users[0].tokenVersion).toBe(1);
  });

  it('rejects Google sign-in if email is already linked to a different Google subject', async () => {
    users.push(
      wrapUser({
        _id: '103',
        name: 'Linked User',
        email: 'bound@example.com',
        emailVerified: true,
        googleSub: 'original-sub-111',
        authProviders: ['google'],
      })
    );
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'different-sub-222',
      email: 'bound@example.com',
      emailVerified: true,
      name: 'Impostor',
      picture: '',
    });

    await expect(
      AuthService.authenticateWithGoogle('fake-valid-token-string-123456789')
    ).rejects.toThrow('already linked to a different Google account');
    expect(users[0].googleSub).toBe('original-sub-111');
  });

  it('prevents unlinking Google when it is the only authentication method', async () => {
    mockGoogleVerify.mockResolvedValueOnce({
      sub: 'only-google-sub',
      email: 'onlygoogle@example.com',
      emailVerified: true,
      name: 'Only Google',
      picture: '',
    });
    const created = await AuthService.authenticateWithGoogle('fake-valid-token-string-123456789');
    await expect(AuthService.unlinkGoogleAccount(String(created.user._id))).rejects.toThrow(
      'set a password before unlinking'
    );
  });
});

describe('Legacy OTP account migration preserves all historical data', () => {
  beforeEach(reset);

  it('sets password and links Google on existing user without changing _id, smashId, ratings, or role', async () => {
    users.push(
      wrapUser({
        _id: 'legacy-user-42',
        name: 'Champion Player',
        email: 'legacy@example.com',
        emailVerified: true,
        smashId: 'SMA260042',
        role: 'referee',
        rankingPoints: 1250,
        matchesPlayed: 28,
        matchesWon: 21,
        authProviders: [],
      })
    );

    const res = await AuthService.migrateLegacyOtpAccount({
      email: 'legacy@example.com',
      password: 'legacy account upgraded safely 2026!',
    });

    expect(String(res.user._id)).toBe('legacy-user-42');
    expect(res.user.smashId).toBe('SMA260042');
    expect(res.user.role).toBe('referee');
    expect(res.user.rankingPoints).toBe(1250);
    expect(res.user.matchesPlayed).toBe(28);
    expect(res.user.hasPassword).toBe(true);
    expect(users).toHaveLength(1);
  });
});

describe('Password reset & session rotation with reuse detection', () => {
  beforeEach(reset);

  it('rotates refresh token and detects token reuse by revoking the whole family', async () => {
    const user = wrapUser({
      _id: 'sess-u1',
      name: 'Session User',
      email: 'sess@example.com',
      emailVerified: true,
      role: 'player',
      tokenVersion: 0,
      accountStatus: 'active',
    });
    users.push(user);

    const initial = await SessionService.createSession('sess-u1', 0);
    const storedHash = sessions[0].tokenHash;
    expect(storedHash).toBe(hashToken(initial.refreshToken));
    expect(storedHash).not.toBe(initial.refreshToken);

    const rotated = await SessionService.rotateSession(initial.refreshToken);
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    // Replaying the old token triggers family revocation
    await expect(SessionService.rotateSession(initial.refreshToken)).rejects.toThrow('security alert');
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
  });

  it('resets password via single-use token and revokes all active sessions', async () => {
    await AuthService.registerWithPassword({
      name: 'Reset User',
      email: 'reset@example.com',
      password: 'initial strong passphrase 111!',
    });
    await AuthService.verifyEmailToken(sentLinks[0]);
    const login = await AuthService.loginWithPassword({
      email: 'reset@example.com',
      password: 'initial strong passphrase 111!',
    });
    expect(login.session).toBeTruthy();

    sentLinks.length = 0;
    const forgot = await AuthService.forgotPassword('reset@example.com');
    expect(forgot.message).toContain('If an account exists');
    expect(sentLinks).toHaveLength(1);

    await AuthService.resetPassword(sentLinks[0], 'brand new strong passphrase 222!');
    // Second use fails
    await expect(
      AuthService.resetPassword(sentLinks[0], 'another strong passphrase 333!')
    ).rejects.toThrow('invalid or has expired');

    // Existing sessions revoked
    expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);
  });
});

describe('Public DTO & email escaping safety', () => {
  it('strips all new auth secrets in public DTO deep sanitizer', () => {
    const cleaned = stripSensitiveDeep({
      name: 'Public Name',
      passwordHash: '$argon2id$secret',
      googleSub: '1234567890',
      googleEmail: 'secret@gmail.com',
      csrfToken: 'csrf',
      refreshTokenHash: 'hash',
      verificationTokenHash: 'vhash',
      resetTokenHash: 'rhash',
      nested: { email: 'hidden@example.com', name: 'Safe' },
    });
    expect(cleaned).toEqual({
      name: 'Public Name',
      nested: { name: 'Safe' },
    });
  });

  it('buildSelfProfile never leaks passwordHash or googleSub', () => {
    const safe = buildSelfProfile({
      _id: '1',
      name: 'Me',
      email: 'me@example.com',
      passwordHash: '$argon2id$secret',
      googleSub: 'sub-secret',
      role: 'player',
      onboardingComplete: true,
    });
    expect((safe as any).passwordHash).toBeUndefined();
    expect((safe as any).googleSub).toBeUndefined();
    expect(safe.hasPassword).toBe(true);
    expect(safe.hasGoogle).toBe(true);
  });

  it('escapes HTML inside verification & password reset emails', () => {
    const v = buildVerificationEmail('https://smash-live.vercel.app/verify-email?token=abc', '<script>x</script>');
    expect(v.html).not.toContain('<script>');
    const r = buildPasswordResetEmail('https://smash-live.vercel.app/reset-password?token=xyz', '<img onerror=1>');
    expect(r.html).not.toContain('<img onerror=1>');
  });
});
