import crypto from 'crypto';
import { User, type IUser, type AuthProvider } from '../models/User';
import { AuthToken } from '../models/AuthToken';
import { config } from '../config';
import { normalizeEmail, getEmailProvider } from './otp.service';
import {
  buildVerificationEmail,
  buildPasswordResetEmail,
} from './email.provider';
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  consumeDummyPasswordVerify,
} from './password.service';
import {
  generateOpaqueToken,
  hashToken,
  generateAccessToken,
  SessionService,
  type SessionMeta,
} from './session.service';
import { verifyGoogleCredential } from './google.service';

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export class AuthError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function generateUniqueSmashId(): Promise<string> {
  const year = new Date().getFullYear().toString().slice(-2);
  const count = await User.countDocuments();
  const base = count + 1;
  // Retry once with random suffix if concurrent registrations collide
  for (let attempt = 0; attempt < 5; attempt++) {
    const seq = attempt === 0
      ? String(base).padStart(4, '0')
      : String(crypto.randomInt(1000, 99999));
    const candidate = `SMA${year}${seq}`;
    const raw = User.findOne({ smashId: candidate });
    const exists = raw && typeof raw.select === 'function'
      ? await raw.select('_id').lean()
      : await raw;
    if (!exists) return candidate;
  }
  return `SMA${year}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Strict self-profile DTO — never exposes passwordHash, googleSub, tokenVersion, or secrets. */
export function buildSelfProfile(user: any) {
  const providers: AuthProvider[] = Array.isArray(user.authProviders) && user.authProviders.length > 0
    ? user.authProviders
    : user.email
      ? ['otp']
      : [];

  return {
    _id: user._id,
    name: user.name,
    username: user.username || '',
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    emailVerifiedAt: user.emailVerifiedAt || null,
    gender: user.gender,
    country: user.country || 'India',
    state: user.state,
    district: user.district,
    role: user.role,
    smashId: user.smashId,
    onboardingComplete: Boolean(user.onboardingComplete),
    playingLevel: user.playingLevel,
    preferredCategory: user.preferredCategory,
    dominantHand: user.dominantHand,
    interests: Array.isArray(user.interests) ? user.interests : [],
    age: user.age,
    club: user.club,
    university: user.university,
    avatar: user.avatar || '',
    isPublic: user.isPublic !== false,
    rankingPoints: user.rankingPoints ?? 0,
    matchesPlayed: user.matchesPlayed ?? 0,
    matchesWon: user.matchesWon ?? 0,
    matchesLost: user.matchesLost ?? 0,
    tournamentsPlayed: user.tournamentsPlayed ?? 0,
    tournamentsWon: user.tournamentsWon ?? 0,
    currentStreak: user.currentStreak ?? 0,
    lastMatchAt: user.lastMatchAt ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    authProviders: providers,
    hasPassword: Boolean(user._hasPassword ?? user.passwordHash),
    hasGoogle: Boolean(user._hasGoogle ?? user.googleSub ?? providers.includes('google')),
    googleEmail: user.googleEmail || null,
  };
}

function buildLegacyProfile(user: InstanceType<typeof User>, token?: string) {
  return {
    ...buildSelfProfile(user),
    token: token || generateAccessToken(user._id.toString(), user.tokenVersion ?? 0),
  };
}

async function issueAuthToken(
  userId: string,
  email: string,
  type: 'email_verify' | 'password_reset',
  ttlMs: number
): Promise<string> {
  // Invalidate prior unused tokens of the same type for this user
  await AuthToken.deleteMany({ userId, type, usedAt: null });
  const raw = generateOpaqueToken(32);
  const tokenHash = hashToken(raw);
  await AuthToken.create({
    userId,
    email,
    type,
    tokenHash,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return raw;
}

async function sendVerificationLink(user: IUser): Promise<void> {
  if (!user.email) return;
  const provider = getEmailProvider();
  if (!provider) {
    throw new AuthError('Email service is temporarily unavailable.', 503);
  }
  const rawToken = await issueAuthToken(
    String(user._id),
    user.email,
    'email_verify',
    config.emailVerifyTtlHours * HOUR_MS
  );
  const verifyUrl = `${config.frontendUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const { subject, html, text } = buildVerificationEmail(verifyUrl, user.name);
  await provider.sendEmail(user.email, subject, html, text);
}

async function sendPasswordResetLink(user: IUser): Promise<void> {
  if (!user.email) return;
  const provider = getEmailProvider();
  if (!provider) {
    throw new AuthError('Email service is temporarily unavailable.', 503);
  }
  const rawToken = await issueAuthToken(
    String(user._id),
    user.email,
    'password_reset',
    config.passwordResetTtlMinutes * MINUTE_MS
  );
  const resetUrl = `${config.frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const { subject, html, text } = buildPasswordResetEmail(resetUrl, user.name);
  await provider.sendEmail(user.email, subject, html, text);
}

function addProvider(current: AuthProvider[] | undefined, provider: AuthProvider): AuthProvider[] {
  const set = new Set<AuthProvider>(Array.isArray(current) ? current : []);
  set.add(provider);
  return Array.from(set);
}

export const AuthService = {
  // ══════════════════════════════════════════════════════════════════════════
  // Email + Password Registration & Verification
  // ══════════════════════════════════════════════════════════════════════════

  async registerWithPassword({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }) {
    const cleanEmail = normalizeEmail(email);
    const cleanName = name.trim();

    const check = validatePasswordStrength(password, cleanEmail, cleanName);
    if (!check.valid) {
      throw new AuthError(check.message || 'Password does not meet security requirements.', 400);
    }

    const existing = await User.findOne({ email: cleanEmail }).select('+passwordHash +googleSub');
    if (existing) {
      // Return a generic-sounding conflict only when safe; avoid leaking provider details
      if (!existing.emailVerified && existing.passwordHash) {
        await sendVerificationLink(existing).catch((err) => {
          console.error('[Auth] Resend verification failed during duplicate register:', err instanceof Error ? err.message : 'Error');
        });
      }
      throw new AuthError(
        'If this email is eligible, a verification link has been sent. Otherwise, try signing in or resetting your password.',
        409,
        'EMAIL_UNAVAILABLE'
      );
    }

    const passwordHash = await hashPassword(password);
    const smashId = await generateUniqueSmashId();

    const user = new User({
      name: cleanName,
      email: cleanEmail,
      emailVerified: false,
      passwordHash,
      passwordUpdatedAt: new Date(),
      authProviders: ['password'],
      role: 'player', // Always player on public registration
      smashId,
      onboardingComplete: false,
      accountStatus: 'active',
    });
    await user.save();

    try {
      await sendVerificationLink(user);
    } catch (err) {
      // Keep account created so user can resend verification later if email briefly timed out
      console.error('[Auth] Verification email failed during registration:', err instanceof Error ? err.message : 'Error');
      return {
        message: 'Account created, but we could not send the verification email yet. Please request a new verification link.',
        emailSent: false,
      };
    }

    return {
      message: 'Account created! Please check your email to verify your address before signing in.',
      emailSent: true,
    };
  },

  async verifyEmailToken(rawToken: string, meta: SessionMeta = {}) {
    const tokenHash = hashToken(rawToken);
    const record = await AuthToken.findOneAndUpdate(
      {
        tokenHash,
        type: 'email_verify',
        usedAt: null,
        expiresAt: { $gt: new Date() },
      },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!record) {
      throw new AuthError('Invalid or expired verification link. Please request a new one.', 400);
    }

    const user = await User.findByIdAndUpdate(
      record.userId,
      { $set: { emailVerified: true, emailVerifiedAt: new Date(), lastLoginAt: new Date() } },
      { returnDocument: 'after' }
    ).select('+passwordHash +googleSub');
    if (!user) {
      throw new AuthError('Account not found.', 404);
    }

    const sessionBundle = await SessionService.createSession(
      String(user._id),
      user.tokenVersion ?? 0,
      meta
    );

    return {
      message: 'Email verified successfully! Taking you to your account...',
      email: user.email,
      user: buildSelfProfile({
        ...user.toObject(),
        emailVerified: true,
        _hasPassword: Boolean(user.passwordHash),
        _hasGoogle: Boolean(user.googleSub),
      }),
      ...sessionBundle,
    };
  },

  async resendVerificationEmail(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const user = await User.findOne({ email }).select('+passwordHash');

    // Always return identical message to prevent enumeration
    if (!user || user.emailVerified || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      return { message: 'If an unverified account exists for that email, a verification link has been sent.' };
    }

    const recent = await AuthToken.findOne({ userId: user._id, type: 'email_verify' })
      .sort({ createdAt: -1 })
      .lean();
    if (recent && Date.now() - new Date(recent.createdAt).getTime() < 60_000) {
      return { message: 'Please wait a moment before requesting another verification email.' };
    }

    await sendVerificationLink(user);
    return { message: 'If an unverified account exists for that email, a verification link has been sent.' };
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Email + Password Login
  // ══════════════════════════════════════════════════════════════════════════

  async loginWithPassword(
    { email, password }: { email: string; password: string },
    meta: SessionMeta = {}
  ) {
    const cleanEmail = normalizeEmail(email);
    const user = await User.findOne({ email: cleanEmail }).select('+passwordHash +googleSub');

    if (!user || !user.passwordHash || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      await consumeDummyPasswordVerify(password);
      throw new AuthError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      throw new AuthError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.emailVerified) {
      throw new AuthError(
        'Please verify your email address before signing in. You can resend the verification link below.',
        403,
        'EMAIL_NOT_VERIFIED'
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    const sessionBundle = await SessionService.createSession(
      String(user._id),
      user.tokenVersion ?? 0,
      meta
    );

    return {
      user: buildSelfProfile({
        ...user.toObject(),
        _hasPassword: Boolean(user.passwordHash),
        _hasGoogle: Boolean(user.googleSub),
      }),
      ...sessionBundle,
    };
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Google Sign-In & Secure Account Linking
  // ══════════════════════════════════════════════════════════════════════════

  async authenticateWithGoogle(credential: string, meta: SessionMeta = {}) {
    const identity = await verifyGoogleCredential(credential);

    // 1. Existing Google-linked account (preferred stable lookup by Google `sub`)
    let user = await User.findOne({ googleSub: identity.sub }).select('+passwordHash +googleSub');
    let isNewUser = false;
    let linkedExisting = false;

    if (!user) {
      // 2. Check if an account already exists with this verified email.
      // Because Google cryptographically verified signature, issuer, audience, expiry, AND email_verified===true,
      // apply secure industry-standard account linking without forcing password creation:
      //  - Existing verified account (password or OTP) -> link `googleSub`, preserve ALL data & password, log in.
      //  - Legacy OTP-only account (no passwordHash) -> link `googleSub`, mark verified, preserve ALL data, log in.
      //  - Unverified pre-registered password account -> clear unverified attacker passwordHash & bump tokenVersion
      //    (prevents pre-account takeover), link `googleSub`, mark verified, and log the true email owner in.
      //  - Existing account linked to a DIFFERENT Google `sub` -> block with 409 GOOGLE_CONFLICT.
      const emailMatch = await User.findOne({ email: identity.email }).select('+passwordHash +googleSub');
      if (emailMatch) {
        if (emailMatch.accountStatus === 'deleted' || emailMatch.accountStatus === 'suspended') {
          throw new AuthError('This account is no longer active.', 403);
        }
        if (emailMatch.googleSub && emailMatch.googleSub !== identity.sub) {
          throw new AuthError(
            'This email is already linked to a different Google account. Please sign in with that Google account or your password.',
            409,
            'GOOGLE_CONFLICT'
          );
        }

        const wasUnverifiedWithPassword = !emailMatch.emailVerified && Boolean(emailMatch.passwordHash);
        const existingProviders = Array.isArray(emailMatch.authProviders) ? emailMatch.authProviders : [];
        let nextProviders = addProvider(existingProviders, 'google');

        if (wasUnverifiedWithPassword) {
          // Pre-account takeover defense: invalidate any unverified password & prior tokens/sessions
          // (revokeAllUserSessions bumps tokenVersion atomically by +1 in the DB)
          emailMatch.passwordHash = undefined;
          emailMatch.passwordUpdatedAt = undefined;
          nextProviders = nextProviders.filter((p) => p !== 'password');
          await AuthToken.deleteMany({ userId: emailMatch._id, type: 'email_verify' }).catch(() => {});
        } else if (existingProviders.length === 0) {
          nextProviders = addProvider(nextProviders, 'otp');
        }

        emailMatch.googleSub = identity.sub;
        emailMatch.googleEmail = identity.email;
        emailMatch.authProviders = nextProviders;
        emailMatch.emailVerified = true;
        if (!emailMatch.emailVerifiedAt) emailMatch.emailVerifiedAt = new Date();
        if (!emailMatch.avatar && identity.picture) emailMatch.avatar = identity.picture;
        // Never force returning veteran players back through onboarding
        if (!emailMatch.onboardingComplete && ((emailMatch.matchesPlayed || 0) > 0 || (emailMatch.tournamentsPlayed || 0) > 0)) {
          emailMatch.onboardingComplete = true;
        }
        emailMatch.lastLoginAt = new Date();
        await emailMatch.save();

        if (wasUnverifiedWithPassword) {
          await SessionService.revokeAllUserSessions(String(emailMatch._id)).catch(() => {});
          emailMatch.tokenVersion = (emailMatch.tokenVersion ?? 0) + 1;
        }

        user = emailMatch;
        linkedExisting = true;
      } else {
        // 3. Brand-new Google user — assign player role only, trigger onboarding
        isNewUser = true;
        const smashId = await generateUniqueSmashId();
        user = new User({
          name: identity.name,
          email: identity.email,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          googleSub: identity.sub,
          googleEmail: identity.email,
          authProviders: ['google'],
          avatar: identity.picture || '',
          role: 'player',
          smashId,
          onboardingComplete: false,
          accountStatus: 'active',
          lastLoginAt: new Date(),
        });
        try {
          await user.save();
        } catch (err: any) {
          // Handle simultaneous Google + email registration race cleanly
          if (err?.code === 11000) {
            const raced = await User.findOne({
              $or: [{ googleSub: identity.sub }, { email: identity.email }],
            }).select('+passwordHash +googleSub');
            if (!raced) throw err;
            user = raced;
            isNewUser = false;
          } else {
            throw err;
          }
        }
      }
    } else {
      if (user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
        throw new AuthError('This account is no longer active.', 403);
      }
      user.lastLoginAt = new Date();
      if (!user.emailVerified) {
        user.emailVerified = true;
        user.emailVerifiedAt = new Date();
      }
      if (!user.avatar && identity.picture) {
        user.avatar = identity.picture;
      }
      if (!user.onboardingComplete && ((user.matchesPlayed || 0) > 0 || (user.tournamentsPlayed || 0) > 0)) {
        user.onboardingComplete = true;
      }
      await user.save();
    }

    const sessionBundle = await SessionService.createSession(
      String(user._id),
      user.tokenVersion ?? 0,
      meta
    );

    return {
      user: buildSelfProfile({
        ...user.toObject(),
        _hasPassword: Boolean(user.passwordHash),
        _hasGoogle: Boolean(user.googleSub),
      }),
      isNewUser,
      linkedExisting,
      ...sessionBundle,
    };
  },

  async linkGoogleAccount(userId: string, credential: string) {
    const identity = await verifyGoogleCredential(credential);

    const existingOwner = await User.findOne({ googleSub: identity.sub }).select('_id').lean();
    if (existingOwner && String(existingOwner._id) !== String(userId)) {
      throw new AuthError('This Google account is already linked to another SmashLive player.', 409);
    }

    const user = await User.findById(userId).select('+passwordHash +googleSub');
    if (!user) throw new AuthError('Account not found.', 404);

    user.googleSub = identity.sub;
    user.googleEmail = identity.email;
    user.authProviders = addProvider(user.authProviders, 'google');
    if (!user.emailVerified && user.email === identity.email) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
    }
    await user.save();

    return buildSelfProfile({
      ...user.toObject(),
      _hasPassword: Boolean(user.passwordHash),
      _hasGoogle: true,
    });
  },

  async unlinkGoogleAccount(userId: string) {
    const user = await User.findById(userId).select('+passwordHash +googleSub');
    if (!user) throw new AuthError('Account not found.', 404);
    if (!user.googleSub) {
      throw new AuthError('No Google account is currently linked.', 400);
    }
    if (!user.passwordHash) {
      throw new AuthError(
        'Please set a password before unlinking Google so you do not lose access to your account.',
        400,
        'LAST_AUTH_METHOD'
      );
    }

    user.googleSub = undefined;
    user.googleEmail = undefined;
    user.authProviders = (user.authProviders || []).filter((p) => p !== 'google');
    await user.save();

    return buildSelfProfile({
      ...user.toObject(),
      _hasPassword: Boolean(user.passwordHash),
      _hasGoogle: false,
    });
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Legacy OTP Account Migration (preserves exact _id, smashId, stats, history)
  // ══════════════════════════════════════════════════════════════════════════

  async migrateLegacyOtpAccount(
    {
      email,
      password,
      googleCredential,
    }: {
      email: string;
      password?: string;
      googleCredential?: string;
    },
    meta: SessionMeta = {}
  ) {
    const cleanEmail = normalizeEmail(email);
    const user = await User.findOne({ email: cleanEmail }).select('+passwordHash +googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      throw new AuthError('No existing SmashLive account found for this email.', 404);
    }

    if (!password && !googleCredential) {
      throw new AuthError('Choose a password or link a Google account to complete migration.', 400);
    }

    const nextProviders = new Set<AuthProvider>(Array.isArray(user.authProviders) ? user.authProviders : []);
    // Track legacy provenance gently without deleting any data
    if (nextProviders.size === 0) nextProviders.add('otp');

    if (password) {
      const check = validatePasswordStrength(password, cleanEmail, user.name);
      if (!check.valid) {
        throw new AuthError(check.message || 'Password does not meet security requirements.', 400);
      }
      user.passwordHash = await hashPassword(password);
      user.passwordUpdatedAt = new Date();
      nextProviders.add('password');
    }

    if (googleCredential) {
      const identity = await verifyGoogleCredential(googleCredential);
      const conflict = await User.findOne({ googleSub: identity.sub }).select('_id').lean();
      if (conflict && String(conflict._id) !== String(user._id)) {
        throw new AuthError('That Google account is already linked to another player.', 409);
      }
      user.googleSub = identity.sub;
      user.googleEmail = identity.email;
      nextProviders.add('google');
    }

    user.emailVerified = true;
    if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
    user.authProviders = Array.from(nextProviders);
    user.lastLoginAt = new Date();
    await user.save();

    const sessionBundle = await SessionService.createSession(
      String(user._id),
      user.tokenVersion ?? 0,
      meta
    );

    return {
      user: buildSelfProfile({
        ...user.toObject(),
        _hasPassword: Boolean(user.passwordHash),
        _hasGoogle: Boolean(user.googleSub),
      }),
      ...sessionBundle,
    };
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Password Recovery & Change Password
  // ══════════════════════════════════════════════════════════════════════════

  async forgotPassword(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const user = await User.findOne({ email }).select('+passwordHash');

    // Always return identical confirmation message to prevent account enumeration
    const genericMsg = 'If an account exists with that email, a password reset link has been sent.';
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      return { message: genericMsg };
    }

    const recent = await AuthToken.findOne({ userId: user._id, type: 'password_reset' })
      .sort({ createdAt: -1 })
      .lean();
    if (recent && Date.now() - new Date(recent.createdAt).getTime() < 60_000) {
      return { message: genericMsg };
    }

    await sendPasswordResetLink(user).catch((err) => {
      console.error('[Auth] Password reset email failed:', err instanceof Error ? err.message : 'Error');
    });

    return { message: genericMsg };
  },

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = hashToken(rawToken);
    const candidate = await AuthToken.findOne({
      tokenHash,
      type: 'password_reset',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!candidate) {
      throw new AuthError('This password reset link is invalid or has expired.', 400);
    }

    const user = await User.findById(candidate.userId).select('+passwordHash +googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      throw new AuthError('Account not found.', 404);
    }

    const check = validatePasswordStrength(newPassword, user.email, user.name);
    if (!check.valid) {
      throw new AuthError(check.message || 'Password does not meet security requirements.', 400);
    }

    // Atomic single-use token claim
    const consumed = await AuthToken.findOneAndUpdate(
      { _id: candidate._id, usedAt: null },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!consumed) {
      throw new AuthError('This password reset link has already been used.', 400);
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordUpdatedAt = new Date();
    user.emailVerified = true;
    if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
    user.authProviders = addProvider(user.authProviders, 'password');
    await user.save();

    // Revoke every existing session & bump tokenVersion on password reset
    await SessionService.revokeAllUserSessions(String(user._id));

    return { message: 'Password reset successfully. Please sign in with your new password.' };
  },

  async changePassword(userId: string, currentPassword: string | undefined, newPassword: string) {
    const user = await User.findById(userId).select('+passwordHash +googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      throw new AuthError('Account not found.', 404);
    }

    // If user already has a password, verify current password first
    if (user.passwordHash) {
      if (!currentPassword) {
        throw new AuthError('Current password is required.', 400);
      }
      const match = await verifyPassword(currentPassword, user.passwordHash);
      if (!match) {
        throw new AuthError('Current password is incorrect.', 401);
      }
    }

    const check = validatePasswordStrength(newPassword, user.email, user.name);
    if (!check.valid) {
      throw new AuthError(check.message || 'Password does not meet security requirements.', 400);
    }

    const hadPassword = Boolean(user.passwordHash);
    user.passwordHash = await hashPassword(newPassword);
    user.passwordUpdatedAt = new Date();
    user.authProviders = addProvider(user.authProviders, 'password');
    await user.save();

    await SessionService.revokeAllUserSessions(String(user._id));

    return {
      message: hadPassword
        ? 'Password updated successfully. Please sign in again on your devices.'
        : 'Password set successfully.',
      user: buildSelfProfile({
        ...user.toObject(),
        _hasPassword: true,
        _hasGoogle: Boolean(user.googleSub),
      }),
    };
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Onboarding & Self Profile
  // ══════════════════════════════════════════════════════════════════════════

  async completeOnboarding(
    userId: string,
    payload: {
      name?: string;
      username?: string;
      avatar?: string;
      country?: string;
      state?: string;
      district?: string;
      playingLevel?: string;
      preferredCategory?: string;
      dominantHand?: string;
      club?: string;
      interests?: string[];
    }
  ) {
    const update: Record<string, any> = {
      onboardingComplete: true,
    };

    if (payload.name && payload.name.trim()) update.name = payload.name.trim();
    if (payload.username && payload.username.trim()) {
      const cleanUsername = payload.username.trim().toLowerCase();
      const taken = await User.findOne({ username: cleanUsername, _id: { $ne: userId } })
        .select('_id')
        .lean();
      if (taken) {
        throw new AuthError('That username is already taken. Please pick another.', 409);
      }
      update.username = cleanUsername;
    }
    if (typeof payload.avatar === 'string' && payload.avatar.trim()) {
      if (/^(javascript|vbscript):/i.test(payload.avatar.trim())) {
        throw new AuthError('Invalid avatar URL.', 400);
      }
      update.avatar = payload.avatar.trim();
    }
    if (payload.country !== undefined) update.country = payload.country.trim();
    if (payload.state !== undefined) update.state = payload.state.trim();
    if (payload.district !== undefined) update.district = payload.district.trim();
    if (payload.playingLevel) update.playingLevel = payload.playingLevel;
    if (payload.preferredCategory !== undefined) update.preferredCategory = payload.preferredCategory.trim();
    if (payload.dominantHand) update.dominantHand = payload.dominantHand;
    if (payload.club !== undefined) update.club = payload.club.trim();
    // Profile preference ONLY — NEVER modifies `role` or grants admin/organizer rights!
    if (Array.isArray(payload.interests)) update.interests = payload.interests;

    const user = await User.findByIdAndUpdate(userId, update, {
      returnDocument: 'after',
      runValidators: true,
    }).select('+passwordHash +googleSub');

    if (!user) throw new AuthError('Account not found.', 404);

    return buildSelfProfile({
      ...user.toObject(),
      _hasPassword: Boolean(user.passwordHash),
      _hasGoogle: Boolean(user.googleSub),
    });
  },

  async getMe(userId: string) {
    const user = await User.findById(userId).select('+passwordHash +googleSub');
    if (!user) throw new AuthError('User not found', 404);
    return buildSelfProfile({
      ...user.toObject(),
      _hasPassword: Boolean(user.passwordHash),
      _hasGoogle: Boolean(user.googleSub),
    });
  },

  // ══════════════════════════════════════════════════════════════════════════
  // Legacy OTP methods (preserved temporarily for migration & existing tests)
  // ══════════════════════════════════════════════════════════════════════════

  async loginOrRegister({
    email,
    name,
    gender,
    state,
    district,
  }: {
    email: string;
    name?: string;
    gender?: string;
    state?: string;
    district?: string;
  }) {
    const cleanEmail = normalizeEmail(email);
    let user = await User.findOne({ email: cleanEmail });

    if (!user) {
      if (!name) {
        throw new Error('Name is required for registration.');
      }
      const smashId = await generateUniqueSmashId();

      user = new User({
        email: cleanEmail,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        authProviders: ['otp'],
        name,
        gender,
        state,
        district,
        role: 'player',
        smashId,
        onboardingComplete: false,
      });
      await user.save();
    } else {
      if (!user.emailVerified) {
        user.emailVerified = true;
        user.emailVerifiedAt = new Date();
        await user.save();
      }
    }

    return buildLegacyProfile(user);
  },

  async register({
    name,
    email,
    gender,
    state,
    district,
  }: {
    name: string;
    email: string;
    gender?: string;
    state?: string;
    district?: string;
  }) {
    return this.loginOrRegister({ email, name, gender, state, district });
  },

  async login({ email }: { email: string }) {
    const cleanEmail = normalizeEmail(email);
    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      throw new Error('No account found with this email. Please register first.');
    }

    if (!user.emailVerified) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }

    return buildLegacyProfile(user);
  },

  async verifyAndAuthenticate({ email }: { email: string }) {
    const cleanEmail = normalizeEmail(email);
    let user = await User.findOne({ email: cleanEmail });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const rawPrefix = cleanEmail.split('@')[0] || 'Player';
      const defaultName =
        rawPrefix
          .replace(/[._+-]+/g, ' ')
          .trim()
          .slice(0, 60)
          .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Player';

      const smashId = await generateUniqueSmashId();

      user = new User({
        email: cleanEmail,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        authProviders: ['otp'],
        name: defaultName,
        role: 'player',
        smashId,
        onboardingComplete: false,
      });
      await user.save();
    } else if (!user.emailVerified) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }

    return { ...buildLegacyProfile(user), isNewUser };
  },

  async getProfile(userId: string) {
    const user = await User.findById(userId)
      .select('-__v -tokenVersion -passwordHash -googleSub')
      .lean();
    if (!user) throw new Error('User not found');
    return user;
  },
};
