import {
  SessionService,
  SessionError,
  hashToken,
  getRefreshCookieOptions,
  getCsrfCookieOptions,
} from '../services/session.service';
import { Session } from '../models/Session';
import { User } from '../models/User';
import { authController } from '../controllers/auth.controller';
import { config } from '../config';

function makeRes() {
  const cookiesCleared: string[] = [];
  const cookiesSet: Record<string, any> = {};
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
    cookie(name: string, val: any, opts: any) {
      cookiesSet[name] = { val, opts };
      return this;
    },
    clearCookie(name: string) {
      cookiesCleared.push(name);
      return this;
    },
    cookiesCleared,
    cookiesSet,
  };
  return res;
}

describe('Persistent Session Rotation & Cookie Security', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('rotateSession concurrent-tab grace window & reuse detection', () => {
    it('revokes entire session family immediately when a rotated token is replayed', async () => {
      const oldToken = 'raw-replayed-token';
      const nextHash = hashToken('raw-new-token');
      const now = Date.now();

      jest.spyOn(Session, 'findOne').mockResolvedValue({
        _id: 's1',
        familyId: 'fam-2',
        userId: 'u1',
        tokenHash: hashToken(oldToken),
        replacedByHash: nextHash,
        revokedAt: new Date(now - 500),
        expiresAt: new Date(now + 60_000),
      } as any);
      const nukeSpy = jest.spyOn(Session, 'updateMany').mockResolvedValue({} as any);

      await expect(SessionService.rotateSession(oldToken)).rejects.toMatchObject({
        status: 401,
        code: 'SESSION_REUSE_DETECTED',
        clearCookies: true,
      });
      expect(nukeSpy).toHaveBeenCalledWith(
        { familyId: 'fam-2', revokedAt: null },
        expect.objectContaining({ $set: expect.any(Object) })
      );
    });

    it('revokes entire session family when an explicitly revoked token (no successor) is replayed', async () => {
      const oldToken = 'raw-logged-out-token';
      const now = Date.now();

      jest.spyOn(Session, 'findOne').mockResolvedValue({
        _id: 's1',
        familyId: 'fam-3',
        userId: 'u1',
        tokenHash: hashToken(oldToken),
        replacedByHash: null,
        revokedAt: new Date(now - 200),
        expiresAt: new Date(now + 60_000),
      } as any);
      const nukeSpy = jest.spyOn(Session, 'updateMany').mockResolvedValue({} as any);

      await expect(SessionService.rotateSession(oldToken)).rejects.toMatchObject({
        status: 401,
        code: 'SESSION_REUSE_DETECTED',
        clearCookies: true,
      });
      expect(nukeSpy).toHaveBeenCalled();
    });

    it('returns non-destructive 409 when atomic findOneAndUpdate claim loses a simultaneous race', async () => {
      const oldToken = 'raw-race-token';
      const now = Date.now();

      jest.spyOn(Session, 'findOne').mockResolvedValue({
        _id: 's1',
        familyId: 'fam-4',
        userId: 'u1',
        tokenHash: hashToken(oldToken),
        replacedByHash: null,
        revokedAt: null,
        createdAt: new Date(now - 10_000),
        expiresAt: new Date(now + 60_000),
      } as any);
      jest.spyOn(User, 'findById').mockReturnValue({
        select: async () => ({
          _id: 'u1',
          accountStatus: 'active',
          tokenVersion: 0,
        }),
      } as any);
      jest.spyOn(Session, 'findOneAndUpdate').mockResolvedValue(null as any);
      const nukeSpy = jest.spyOn(Session, 'updateMany');

      await expect(SessionService.rotateSession(oldToken)).rejects.toMatchObject({
        status: 409,
        code: 'REFRESH_IN_PROGRESS',
        clearCookies: false,
      });
      expect(nukeSpy).not.toHaveBeenCalled();
    });
  });

  describe('authController.refresh cookie preservation', () => {
    it('returns 401 NO_SESSION when refresh cookie is absent', async () => {
      const res = makeRes();
      await authController.refresh({ cookies: {}, headers: {} } as any, res);
      expect(res.statusCode).toBe(401);
      expect(res.body.code).toBe('NO_SESSION');
    });

    it('returns 403 CSRF_FAILED WITHOUT clearing cookies when CSRF header mismatches', async () => {
      const res = makeRes();
      await authController.refresh(
        {
          cookies: {
            [config.cookieNameRefresh]: 'valid-refresh',
            [config.cookieNameCsrf]: 'expected-csrf',
          },
          headers: {},
        } as any,
        res
      );
      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe('CSRF_FAILED');
      expect(res.cookiesCleared).toHaveLength(0);
    });

    it('does NOT clear cookies on 409 REFRESH_IN_PROGRESS', async () => {
      jest.spyOn(SessionService, 'rotateSession').mockRejectedValue(
        new SessionError('Session refresh already in progress.', 409, 'REFRESH_IN_PROGRESS', false)
      );
      const res = makeRes();
      await authController.refresh(
        {
          cookies: { [config.cookieNameRefresh]: 'valid-refresh' },
          headers: {},
          socket: { remoteAddress: '127.0.0.1' },
        } as any,
        res
      );
      expect(res.statusCode).toBe(409);
      expect(res.body.code).toBe('REFRESH_IN_PROGRESS');
      expect(res.cookiesCleared).toHaveLength(0);
    });

    it('returns 503 WITHOUT clearing cookies on unexpected DB error', async () => {
      jest.spyOn(SessionService, 'rotateSession').mockRejectedValue(new Error('MongoNetworkTimeoutError'));
      const res = makeRes();
      await authController.refresh(
        {
          cookies: { [config.cookieNameRefresh]: 'valid-refresh' },
          headers: {},
          socket: { remoteAddress: '127.0.0.1' },
        } as any,
        res
      );
      expect(res.statusCode).toBe(503);
      expect(res.body.code).toBe('SESSION_TEMP_ERROR');
      expect(res.cookiesCleared).toHaveLength(0);
    });

    it('clears cookies ONLY on definitive SessionError with clearCookies=true', async () => {
      jest.spyOn(SessionService, 'rotateSession').mockRejectedValue(
        new SessionError('Session expired.', 401, 'SESSION_EXPIRED', true)
      );
      const res = makeRes();
      await authController.refresh(
        {
          cookies: { [config.cookieNameRefresh]: 'expired-refresh' },
          headers: {},
          socket: { remoteAddress: '127.0.0.1' },
        } as any,
        res
      );
      expect(res.statusCode).toBe(401);
      expect(res.body.code).toBe('SESSION_EXPIRED');
      expect(res.cookiesCleared).toEqual(
        expect.arrayContaining([config.cookieNameRefresh, config.cookieNameCsrf])
      );
    });
  });

  describe('cookie attribute defaults', () => {
    it('sets HttpOnly refresh cookie scoped to /api/auth and readable CSRF cookie at /', () => {
      const refreshOpts = getRefreshCookieOptions(undefined, new Date(Date.now() + 86_400_000));
      const csrfOpts = getCsrfCookieOptions(undefined, new Date(Date.now() + 86_400_000));
      expect(refreshOpts.httpOnly).toBe(true);
      expect(refreshOpts.path).toBe('/api/auth');
      expect(csrfOpts.httpOnly).toBe(false);
      expect(csrfOpts.path).toBe('/');
    });
  });
});
