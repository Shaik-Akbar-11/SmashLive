const isProd = process.env.NODE_ENV === 'production';

export const config = {
  port: process.env.PORT || 5001,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/smashlive',
  jwtSecret:
    process.env.JWT_SECRET ||
    (isProd ? '' : 'dev_only_local_jwt_secret_do_not_use_in_prod'),
  // Short-lived access token (~15 min); sessions persist via rotating HttpOnly refresh cookies.
  accessTokenExpire: process.env.ACCESS_TOKEN_EXPIRE || '15m',
  // Legacy fallback field preserved for compatibility with older callers/tests.
  jwtExpire: process.env.JWT_EXPIRE || process.env.ACCESS_TOKEN_EXPIRE || '15m',
  refreshTokenTtlDays: Math.max(1, Math.min(90, Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 30)),
  emailVerifyTtlHours: 24,
  passwordResetTtlMinutes: 30,
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  frontendUrl: (
    process.env.FRONTEND_URL ||
    (isProd ? 'https://smash-live.vercel.app' : 'http://localhost:8080')
  ).replace(/\/$/, ''),
  cookieNameRefresh: 'sl_refresh',
  cookieNameCsrf: 'sl_csrf',
  isProd,
};

export const validateConfig = (): void => {
  if (isProd) {
    if (!config.jwtSecret || config.jwtSecret.length < 32) {
      throw new Error('FATAL: JWT_SECRET must be set and at least 32 characters in production.');
    }
    if (!process.env.MONGODB_URI) {
      throw new Error('FATAL: MONGODB_URI must be set in production.');
    }
    if (!process.env.BREVO_API_KEY) {
      throw new Error('FATAL: BREVO_API_KEY must be set in production.');
    }
    if (!config.googleClientId) {
      console.warn(
        '[Config] GOOGLE_CLIENT_ID is not set — Google Sign-In endpoint will return 503 until configured.'
      );
    }
  }
};
