import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, CookieOptions } from 'express';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { config } from '../config';

const DAY_MS = 24 * 60 * 60 * 1000;

export class SessionError extends Error {
  status: number;
  code: string;
  clearCookies: boolean;

  constructor(message: string, status: number, code: string, clearCookies: boolean) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'SessionError';
    this.status = status;
    this.code = code;
    this.clearCookies = clearCookies;
  }
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function generateAccessToken(userId: string, tokenVersion = 0, sessionId?: string): string {
  return jwt.sign(
    {
      id: userId,
      tv: tokenVersion,
      ...(sessionId ? { sid: sessionId } : {}),
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.accessTokenExpire as `${number}${'s' | 'm' | 'h' | 'd' | 'w' | 'y'}` | number,
    }
  );
}

/** Detect whether the incoming request is truly cross-site vs same-origin/Vercel/dev proxy. */
function isCrossSiteRequest(req?: Request): boolean {
  if (!req || !config.isProd) return false;
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = forwardedHost || req.headers.host;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    // If Vercel proxies `/api/*` → Render, `x-vercel-id` is set and origin matches our trusted frontendUrl
    if (req.headers['x-vercel-id']) {
      try {
        const frontendHost = new URL(config.frontendUrl).host.toLowerCase();
        if (originHost === frontendHost) return false;
      } catch {
        // ignore invalid frontendUrl
      }
    }
    if (!host) return false;
    const requestHost = String(host).split(',')[0].trim().toLowerCase();
    return originHost !== requestHost;
  } catch {
    return false;
  }
}

export function getRefreshCookieOptions(req?: Request, expiresAt?: Date): CookieOptions {
  const crossSite = isCrossSiteRequest(req);
  const maxAge = expiresAt ? Math.max(0, expiresAt.getTime() - Date.now()) : config.refreshTokenTtlDays * DAY_MS;
  return {
    httpOnly: true,
    secure: config.isProd || crossSite,
    sameSite: crossSite ? 'none' : 'lax',
    path: '/api/auth',
    maxAge,
  };
}

export function getCsrfCookieOptions(req?: Request, expiresAt?: Date): CookieOptions {
  const crossSite = isCrossSiteRequest(req);
  const maxAge = expiresAt ? Math.max(0, expiresAt.getTime() - Date.now()) : config.refreshTokenTtlDays * DAY_MS;
  return {
    httpOnly: false,
    secure: config.isProd || crossSite,
    sameSite: crossSite ? 'none' : 'lax',
    path: '/',
    maxAge,
  };
}

export function setAuthCookies(
  res: Response,
  req: Request,
  refreshToken: string,
  csrfToken: string,
  expiresAt: Date
): void {
  res.cookie(config.cookieNameRefresh, refreshToken, getRefreshCookieOptions(req, expiresAt));
  res.cookie(config.cookieNameCsrf, csrfToken, getCsrfCookieOptions(req, expiresAt));
}

export function clearAuthCookies(res: Response, req: Request): void {
  const crossSite = isCrossSiteRequest(req);
  res.clearCookie(config.cookieNameRefresh, {
    httpOnly: true,
    secure: config.isProd || crossSite,
    sameSite: crossSite ? 'none' : 'lax',
    path: '/api/auth',
  });
  res.clearCookie(config.cookieNameCsrf, {
    httpOnly: false,
    secure: config.isProd || crossSite,
    sameSite: crossSite ? 'none' : 'lax',
    path: '/',
  });
}

export function verifyCsrfToken(req: Request): boolean {
  const cookieToken = req.cookies?.[config.cookieNameCsrf];
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || typeof headerToken !== 'string' || !headerToken) return false;
  const a = Buffer.from(String(cookieToken));
  const b = Buffer.from(headerToken);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export function extractSessionMeta(req: Request): SessionMeta {
  const ua = String(req.headers?.['user-agent'] || '').slice(0, 240);
  const ip = String(req.ip || req.socket?.remoteAddress || '').slice(0, 64);
  return { userAgent: ua, ip };
}

export const SessionService = {
  async createSession(userId: string, tokenVersion: number, meta: SessionMeta = {}) {
    const refreshToken = generateOpaqueToken(32);
    const csrfToken = generateOpaqueToken(24);
    const tokenHash = hashToken(refreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * DAY_MS);

    const session = await Session.create({
      userId,
      tokenHash,
      familyId,
      expiresAt,
      userAgent: meta.userAgent || '',
      ip: meta.ip || '',
      lastUsedAt: new Date(),
    });

    const accessToken = generateAccessToken(userId, tokenVersion, String(session._id));
    return {
      session,
      accessToken,
      refreshToken,
      csrfToken,
      expiresAt,
    };
  },

  /**
   * Rotate a refresh token atomically with reuse detection.
   * If a rotated/revoked token in a family is replayed, the entire family is revoked immediately.
   */
  async rotateSession(rawRefreshToken: string, meta: SessionMeta = {}) {
    if (!rawRefreshToken) {
      throw new SessionError('Refresh token missing.', 401, 'NO_SESSION', true);
    }

    const oldHash = hashToken(rawRefreshToken);
    const existing = await Session.findOne({ tokenHash: oldHash });

    if (!existing) {
      throw new SessionError('Invalid or expired session.', 401, 'SESSION_INVALID', true);
    }

    // Strict reuse detection: any replay of an already-rotated or revoked token revokes the entire family.
    // Simultaneous multi-tab requests are serialized client-side (Web Locks + BroadcastChannel) and
    // atomic DB write races below return non-destructive 409 REFRESH_IN_PROGRESS.
    if (existing.revokedAt || existing.replacedByHash) {
      await Session.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      throw new SessionError(
        'Session security alert: please sign in again.',
        401,
        'SESSION_REUSE_DETECTED',
        true
      );
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      existing.revokedAt = new Date();
      await existing.save();
      throw new SessionError('Session expired. Please sign in again.', 401, 'SESSION_EXPIRED', true);
    }

    const user = await User.findById(existing.userId).select('-passwordHash -googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      existing.revokedAt = new Date();
      await existing.save();
      throw new SessionError('Account unavailable. Please sign in again.', 401, 'ACCOUNT_UNAVAILABLE', true);
    }

    // Atomic single-use claim to prevent concurrent rotation race conditions
    const nextRefreshToken = generateOpaqueToken(32);
    const nextHash = hashToken(nextRefreshToken);
    const nextCsrfToken = generateOpaqueToken(24);
    const now = new Date();
    // Preserve sliding cap at 30 days max from this refresh, while not breaking active sessions
    const maxAbsoluteExpiresAt = new Date(
      existing.createdAt.getTime() + config.refreshTokenTtlDays * DAY_MS
    );
    const nextExpiresAt =
      maxAbsoluteExpiresAt.getTime() > Date.now()
        ? maxAbsoluteExpiresAt
        : new Date(Date.now() + config.refreshTokenTtlDays * DAY_MS);

    const claimed = await Session.findOneAndUpdate(
      { _id: existing._id, revokedAt: null, replacedByHash: null },
      { $set: { replacedByHash: nextHash, revokedAt: now, lastUsedAt: now } },
      { returnDocument: 'after' }
    );

    if (!claimed) {
      // Another request claimed the token concurrently between findOne and findOneAndUpdate.
      throw new SessionError(
        'Session refresh already in progress.',
        409,
        'REFRESH_IN_PROGRESS',
        false
      );
    }

    const nextSession = await Session.create({
      userId: user._id,
      tokenHash: nextHash,
      familyId: existing.familyId,
      expiresAt: nextExpiresAt,
      userAgent: meta.userAgent || existing.userAgent || '',
      ip: meta.ip || existing.ip || '',
      lastUsedAt: now,
    });

    const accessToken = generateAccessToken(
      String(user._id),
      user.tokenVersion ?? 0,
      String(nextSession._id)
    );

    return {
      user,
      session: nextSession,
      accessToken,
      refreshToken: nextRefreshToken,
      csrfToken: nextCsrfToken,
      expiresAt: nextExpiresAt,
    };
  },

  async revokeByToken(rawRefreshToken: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken);
    const doc = await Session.findOne({ tokenHash });
    if (!doc) return;
    await Session.updateMany(
      { familyId: doc.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  },

  async revokeSessionById(sessionId: string, userId: string): Promise<boolean> {
    const doc = await Session.findOneAndUpdate(
      { _id: sessionId, userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { returnDocument: 'after' }
    );
    return Boolean(doc);
  },

  async revokeAllUserSessions(userId: string): Promise<void> {
    await Promise.all([
      Session.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      ),
      User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } }),
    ]);
  },

  async listActiveSessions(userId: string, currentSessionId?: string) {
    const sessions = await Session.find({
      userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ lastUsedAt: -1 })
      .limit(20)
      .select('_id userAgent ip lastUsedAt createdAt expiresAt')
      .lean();

    return sessions.map((s) => ({
      _id: s._id,
      userAgent: s.userAgent || 'Unknown device',
      ip: s.ip || '',
      lastUsedAt: s.lastUsedAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(currentSessionId && String(s._id) === String(currentSessionId)),
    }));
  },
};
