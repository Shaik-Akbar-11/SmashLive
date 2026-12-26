import { Request, Response, NextFunction } from 'express';

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  keyPrefix?: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight zero-dependency sliding-window rate limiter.
 * Uses req.ip (requires `app.set('trust proxy', 1)` behind Render/reverse proxies).
 * For multi-instance horizontal scaling, swap store to Redis.
 */
export function createRateLimiter(opts: RateLimitOptions) {
  const {
    windowMs,
    max,
    message = 'Too many requests. Please try again later.',
    keyPrefix = 'rl',
  } = opts;
  const buckets = new Map<string, Bucket>();

  // Periodically evict expired entries without blocking process exit
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }, Math.max(windowMs, 60_000));
  if (typeof timer.unref === 'function') timer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, max - bucket.count);
    const resetSec = Math.ceil((bucket.resetAt - now) / 1000);

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSec));

    if (bucket.count > max) {
      res.setHeader('Retry-After', String(resetSec));
      return res.status(429).json({ message });
    }
    next();
  };
}

export const otpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'otp-send',
  message: 'Too many OTP requests. Please wait a few minutes before trying again.',
});

export const authAttemptLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'auth-attempt',
  message: 'Too many authentication attempts. Please try again later.',
});

export const registerLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-register',
  message: 'Too many registration attempts. Please try again later.',
});

export const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyPrefix: 'auth-pw-reset',
  message: 'Too many password reset requests. Please try again in a few minutes.',
});

export const searchLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'search',
  message: 'Search rate limit exceeded. Please slow down.',
});

export const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 240,
  keyPrefix: 'api',
  message: 'Too many requests. Please slow down.',
});
