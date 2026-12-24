import express from 'express';
import { authController } from '../controllers/auth.controller';
import { protect } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { otpSendLimiter, authAttemptLimiter } from '../middlewares/rateLimit.middleware';
import { sendOtpSchema, registerSchema, loginSchema } from '../validations/auth.validation';
import { User } from '../models/User';

const router = express.Router();

router.post('/send-otp',   otpSendLimiter,     validate(sendOtpSchema), authController.sendOtp);
router.post('/verify-otp', authAttemptLimiter, validate(loginSchema),   authController.verifyOtpUnified);
router.post('/register',   authAttemptLimiter, validate(registerSchema), authController.register);
router.post('/login',      authAttemptLimiter, validate(loginSchema),    authController.login);
router.get('/profile',   protect,                  authController.profile);

// POST /api/auth/logout — revokes active sessions by incrementing tokenVersion
router.post('/logout', protect, async (req: any, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
    res.json({ message: 'Logged out successfully' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/auth/check-email?email=x
// Returns whether an account exists for this email.
// Same response time for known/unknown (no extra DB-lookup timing leak beyond what login already does).
router.get('/check-email', authAttemptLimiter, async (req, res) => {
  try {
    const email = (req.query.email as string || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ message: 'email is required' });
    const exists = !!(await User.findOne({ email }).select('_id').lean());
    res.json({ exists });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// PATCH /api/auth/profile — update own profile + complete onboarding
router.patch('/profile', protect, async (req: any, res) => {
  try {
    const allowed = [
      'name', 'gender', 'state', 'district',
      'playingLevel', 'preferredCategory', 'age',
      'onboardingComplete', 'club', 'university', 'avatar', 'isPublic',
    ];
    const update: any = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });

    if (update.name !== undefined) {
      if (typeof update.name !== 'string' || !update.name.trim() || update.name.trim().length > 80) {
        return res.status(400).json({ message: 'Name must be between 1 and 80 characters' });
      }
      update.name = update.name.trim();
    }
    if (update.age !== undefined && update.age !== null) {
      const ageNum = Number(update.age);
      if (!Number.isInteger(ageNum) || ageNum < 5 || ageNum > 120) {
        return res.status(400).json({ message: 'Age must be a valid number between 5 and 120' });
      }
      update.age = ageNum;
    }
    if (update.playingLevel !== undefined && update.playingLevel !== '' &&
        !['beginner', 'intermediate', 'advanced', 'professional'].includes(update.playingLevel)) {
      return res.status(400).json({ message: 'Invalid playing level' });
    }
    if (update.playingLevel === '') delete update.playingLevel;

    if (update.isPublic !== undefined) {
      update.isPublic = Boolean(update.isPublic);
    }
    if (typeof update.avatar === 'string' && update.avatar.trim() && /^(javascript|vbscript):/i.test(update.avatar.trim())) {
      return res.status(400).json({ message: 'Invalid avatar URL' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, { returnDocument: 'after', runValidators: true })
      .select('-__v -tokenVersion')
      .lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// GET /api/auth/export — download own account data (GDPR/DPDP portability)
router.get('/export', protect, async (req: any, res) => {
  try {
    const user = await User.findById(req.user._id).select('-__v -tokenVersion -password').lean();
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.setHeader('Content-Disposition', 'attachment; filename="smashlive-account-export.json"');
    res.json({ exportedAt: new Date().toISOString(), user });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/auth/me — anonymize PII, remove social links, and revoke all sessions
router.delete('/me', protect, async (req: any, res) => {
  try {
    const uid = req.user._id;
    await Promise.all([
      User.updateMany({ followers: uid }, { $pull: { followers: uid } }),
      User.updateMany({ following: uid }, { $pull: { following: uid } }),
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
          followers: [],
          following: [],
        },
        $unset: {
          email: '',
          mobile: '',
          age: '',
          gender: '',
        },
        $inc: { tokenVersion: 1 },
      }),
    ]);
    res.json({ message: 'Account deleted and personal data removed.' });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
});

export default router;
