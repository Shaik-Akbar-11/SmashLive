import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response, CookieOptions } from 'express';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { config } from '../config';

const DAY_MS = 24 * 60 * 60 * 1000;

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

/** Detect whether the incoming request is truly cross-site vs same-origin/dev proxy. */
function isCrossSiteRequest(req?: Request): boolean {
  if (!req || !config.isProd) return false;
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = String(host).split(',')[0].trim().toLowerCase();
    // If frontend is proxied through Vercel (/api rewrite), origin matches x-forwarded-host
    // or is the trusted Vercel frontend origin talking directly to Render.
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
  const ua = String(req.headers['user-agent'] || '').slice(0, 240);
  const ip = String(req.ip || req.socket.remoteAddress || '').slice(0, 64);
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
      throw new Error('Refresh token missing.');
    }

    const oldHash = hashToken(rawRefreshToken);
    const existing = await Session.findOne({ tokenHash: oldHash });

    if (!existing) {
      throw new Error('Invalid or expired session.');
    }

    // Reuse detection: token already consumed or explicitly revoked -> nuke entire family
    if (existing.revokedAt || existing.replacedByHash) {
      await Session.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      throw new Error('Session security alert: please sign in again.');
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      existing.revokedAt = new Date();
      await existing.save();
      throw new Error('Session expired. Please sign in again.');
    }

    const user = await User.findById(existing.userId).select('-passwordHash -googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      existing.revokedAt = new Date();
      await existing.save();
      throw new Error('Account unavailable. Please sign in again.');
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
      await Session.updateMany(
        { familyId: existing.familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      throw new Error('Session expired. Please sign in again.');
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
