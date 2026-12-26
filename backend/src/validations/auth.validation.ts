import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address.')
  .max(254, 'Email address is too long.');

const passwordField = z
  .string()
  .min(15, 'Password must be at least 15 characters long.')
  .max(256, 'Password must be 256 characters or fewer.');

export const sendOtpSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const registerPasswordSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80, 'Full name is too long.'),
    email: emailField,
    password: passwordField,
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the Terms of Use and Privacy Policy.' }),
    }),
    // role is intentionally excluded — public registration always assigns player
  }),
});

export const loginPasswordSchema = z.object({
  body: z.object({
    email: emailField,
    password: z.string().min(1, 'Password is required.').max(256),
  }),
});

export const googleAuthSchema = z.object({
  body: z.object({
    credential: z.string().min(20, 'Google credential is required.'),
  }),
});

export const verifyEmailTokenSchema = z.object({
  body: z.object({
    token: z.string().min(16, 'Verification token is required.').max(256),
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: emailField,
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(16, 'Reset token is required.').max(256),
    password: passwordField,
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().max(256).optional(),
    newPassword: passwordField,
  }),
});

export const migrateAccountSchema = z.object({
  body: z.object({
    email: emailField,
    otp: z.string().length(6, 'Verification code must be 6 digits.'),
    password: passwordField.optional(),
    googleCredential: z.string().min(20).optional(),
  }),
});

export const completeOnboardingSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_.-]{3,30}$/, 'Username must be 3–30 characters using letters, numbers, _, ., or -.')
      .optional()
      .or(z.literal('')),
    avatar: z.string().max(3_000_000).optional(),
    country: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    district: z.string().trim().max(80).optional(),
    playingLevel: z.enum(['beginner', 'intermediate', 'advanced', 'professional']).optional().or(z.literal('')),
    preferredCategory: z.string().trim().max(60).optional(),
    dominantHand: z.enum(['right', 'left']).optional().or(z.literal('')),
    club: z.string().trim().max(120).optional(),
    interests: z.array(z.enum(['player', 'coach', 'organizer', 'enthusiast'])).max(4).optional(),
  }),
});

// Legacy OTP schemas kept temporarily for migration & compatibility
export const registerSchema = z.object({
  body: z.object({
    name: z.string().min(2),
    email: emailField,
    otp: z.string().length(6),
    gender: z.string().optional(),
    state: z.string().optional(),
    district: z.string().optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: emailField,
    otp: z.string().length(6),
  }),
});
