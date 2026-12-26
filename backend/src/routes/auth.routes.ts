import express from 'express';
import { authController } from '../controllers/auth.controller';
import { protect } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  otpSendLimiter,
  authAttemptLimiter,
  registerLimiter,
  passwordResetLimiter,
} from '../middlewares/rateLimit.middleware';
import {
  sendOtpSchema,
  registerPasswordSchema,
  loginPasswordSchema,
  googleAuthSchema,
  verifyEmailTokenSchema,
  resendVerificationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  migrateAccountSchema,
  completeOnboardingSchema,
  registerSchema,
  loginSchema,
} from '../validations/auth.validation';
import { User } from '../models/User';
import { SessionService, clearAuthCookies } from '../services/session.service';
import { buildSelfProfile } from '../services/auth.service';
import { config } from '../config';

const router = express.Router();

// GET /api/auth/config — public, non-secret client auth config (lets frontend enable Google automatically)
router.get('/config', (_req, res) => {
  res.json({
    googleEnabled: Boolean(config.googleClientId),
    googleClientId: config.googleClientId || null,
  });
});

// ── Primary Auth: Email + Password ───────────────────────────────────────────
router.post('/register',            registerLimiter,      validate(registerPasswordSchema),   authController.registerPassword);
router.post('/login',               authAttemptLimiter,   validate(loginPasswordSchema),      authController.loginPassword);
router.post('/verify-email',        authAttemptLimiter,   validate(verifyEmailTokenSchema),   authController.verifyEmail);
router.post('/resend-verification', otpSendLimiter,       validate(resendVerificationSchema), authController.resendVerification);

// ── Primary Auth: Google Sign-In & Linking ───────────────────────────────────
router.post('/google',              authAttemptLimiter,   validate(googleAuthSchema),         authController.googleAuth);
router.post('/link-google',         protect,              validate(googleAuthSchema),         authController.linkGoogle);
router.post('/unlink-google',       protect,                                                  authController.unlinkGoogle);

// ── Password Recovery & Management ───────────────────────────────────────────
router.post('/forgot-password',     passwordResetLimiter, validate(forgotPasswordSchema),     authController.forgotPassword);
router.post('/reset-password',      passwordResetLimiter, validate(resetPasswordSchema),      authController.resetPassword);
router.post('/change-password',     protect,              validate(changePasswordSchema),     authController.changePassword);

// ── Persistent Sessions ──────────────────────────────────────────────────────
router.post('/refresh',             authAttemptLimiter,                                       authController.refresh);
router.post('/logout',                                                                        authController.logout);
router.post('/logout-all',          protect,                                                  authController.logoutAll);
router.get('/sessions',             protect,                                                  authController.listSessions);
router.delete('/sessions/:sessionId', protect,                                                authController.revokeSession);

// ── Self Identity & Onboarding ───────────────────────────────────────────────
router.get('/me',                   protect,                                                  authController.me);
router.get('/profile',              protect,                                                  authController.profile);
router.post('/complete-onboarding', protect,              validate(completeOnboardingSchema), authController.completeOnboarding);

// ── Legacy OTP Migration & Temporary Fallback ────────────────────────────────
router.post('/send-otp',            otpSendLimiter,       validate(sendOtpSchema),            authController.sendOtp);
router.post('/verify-otp',          authAttemptLimiter,   validate(loginSchema),              authController.verifyOtpUnified);
router.post('/migrate-account',     authAttemptLimiter,   validate(migrateAccountSchema),     authController.migrateAccount);
router.post('/register-otp',        authAttemptLimiter,   validate(registerSchema),           authController.register);
router.post('/login-otp',           authAttemptLimiter,   validate(loginSchema),              authController.login);

// GET /api/auth/check-email — enumeration-safe neutral response (kept for legacy callers)
router.get('/check-email', authAttemptLimiter, (_req, res) => {
  res.json({ exists: false, message: 'Continue to sign in or create an account.' });
});

// PATCH /api/auth/profile — update own profile (strict allowlist; never role/auth internals)
router.patch('/profile', protect, async (req: any, res) => {
  try {
    const allowed = [
      'name', 'username', 'gender', 'country', 'state', 'district',
      'playingLevel', 'preferredCategory', 'dominantHand', 'interests', 'age',
      'onboardingComplete', 'club', 'university', 'avatar', 'isPublic',
    ];
    const update: Record<string, any> = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) update[k] = req.body[k];
    });

    if (update.name !== undefined) {
      if (typeof update.name !== 'string' || !update.name.trim() || update.name.trim().length > 80) {
        return res.status(400).json({ message: 'Name must be between 1 and 80 characters' });
      }
      update.name = update.name.trim();
    }
    if (update.username !== undefined) {
      const clean = String(update.username).trim().toLowerCase();
      if (clean && !/^[a-z0-9_.-]{3,30}$/.test(clean)) {
        return res.status(400).json({ message: 'Username must be 3–30 chars (letters, numbers, _, ., -).' });
      }
      if (clean) {
        const taken = await User.findOne({ username: clean, _id: { $ne: req.user._id } }).select('_id').lean();
        if (taken) return res.status(409).json({ message: 'That username is already taken.' });
        update.username = clean;
      } else {
        delete update.username;
      }
    }
    if (update.age !== undefined && update.age !== null && update.age !== '') {
      const ageNum = Number(update.age);
      if (!Number.isInteger(ageNum) || ageNum < 5 || ageNum > 120) {
        return res.status(400).json({ message: 'Age must be a valid number between 5 and 120' });
      }
      update.age = ageNum;
    } else if (update.age === '') {
      delete update.age;
    }
    if (
      update.playingLevel !== undefined &&
      update.playingLevel !== '' &&
      !['beginner', 'intermediate', 'advanced', 'professional'].includes(update.playingLevel)
    ) {
      return res.status(400).json({ message: 'Invalid playing level' });
    }
    if (update.playingLevel === '') delete update.playingLevel;

    if (update.dominantHand !== undefined && update.dominantHand !== '' && !['right', 'left'].includes(update.dominantHand)) {
      return res.status(400).json({ message: 'Invalid dominant hand' });
    }
    if (update.dominantHand === '') delete update.dominantHand;

    if (update.interests !== undefined) {
      if (!Array.isArray(update.interests)) {
        return res.status(400).json({ message: 'Interests must be an array' });
      }
      update.interests = update.interests.filter((x: string) =>
        ['player', 'coach', 'organizer', 'enthusiast'].includes(x)
      );
    }

    if (update.isPublic !== undefined) {
      update.isPublic = Boolean(update.isPublic);
    }
    if (
      typeof update.avatar === 'string' &&
      update.avatar.trim() &&
      /^(javascript|vbscript):/i.test(update.avatar.trim())
    ) {
      return res.status(400).json({ message: 'Invalid avatar URL' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, {
      returnDocument: 'after',
      runValidators: true,
    })
      .select('+passwordHash +googleSub')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json(
      buildSelfProfile({
        ...user,
        _hasPassword: Boolean((user as any).passwordHash),
        _hasGoogle: Boolean((user as any).googleSub),
      })
    );
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/auth/export — download own account data (GDPR/DPDP portability; excludes secrets)
router.get('/export', protect, async (req: any, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('-__v -tokenVersion -passwordHash -googleSub')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.setHeader('Content-Disposition', 'attachment; filename="smashlive-account-export.json"');
    res.json({ exportedAt: new Date().toISOString(), user });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/auth/me — anonymize PII, remove credentials & social links, revoke all sessions
router.delete('/me', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    await Promise.all([
      User.updateMany({ followers: uid }, { $pull: { followers: uid } }),
      User.updateMany({ following: uid }, { $pull: { following: uid } }),
      SessionService.revokeAllUserSessions(String(uid)),
      User.findByIdAndUpdate(uid, {
        $set: {
          name: 'Deleted Player',
          emailVerified: false,
          isPublic: false,
          avatar: '',
          club: '',
          university: '',
          district: '',
          state: '',
          onboardingComplete: false,
          accountStatus: 'deleted',
          authProviders: [],
          interests: [],
          followers: [],
          following: [],
        },
        $unset: {
          email: '',
          emailVerifiedAt: '',
          username: '',
          mobile: '',
          age: '',
          gender: '',
          passwordHash: '',
          passwordUpdatedAt: '',
          googleSub: '',
          googleEmail: '',
        },
      }),
    ]);
    clearAuthCookies(res, req);
    res.json({ message: 'Account deleted and personal data removed.' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
