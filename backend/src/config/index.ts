const isProd = process.env.NODE_ENV === 'production';

export const config = {
  port:      process.env.PORT        || 5001,
  mongoUri:  process.env.MONGODB_URI || 'mongodb://localhost:27017/smashlive',
  jwtSecret: process.env.JWT_SECRET  || (isProd ? '' : 'dev_only_local_jwt_secret_do_not_use_in_prod'),
  // Default to 90 days so tokens survive app/browser restarts until manual logout.
  jwtExpire: process.env.JWT_EXPIRE  || '90d',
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
  }
};
