import { Request, Response } from 'express';
import { AuthService, AuthError, buildSelfProfile } from '../services/auth.service';
import { sendOtp, verifyOtp } from '../services/otp.service';
import {
  SessionService,
  SessionError,
  setAuthCookies,
  clearAuthCookies,
  extractSessionMeta,
  verifyCsrfToken,
} from '../services/session.service';
import { config } from '../config';

function sendAuthError(res: Response, error: unknown, fallback = 'Authentication failed.', fallbackStatus = 400) {
  if (error instanceof AuthError) {
    return res.status(error.status).json({
      message: error.message,
      ...(error.code ? { code: error.code } : {}),
    });
  }
  const msg = error instanceof Error ? error.message : fallback;
  return res.status(fallbackStatus).json({ message: msg || fallback });
}

export const authController = {
  // ── New Primary Auth: Email + Password ─────────────────────────────────────

  async registerPassword(req: Request, res: Response) {
    try {
      const { name, email, password } = req.body;
      const result = await AuthService.registerWithPassword({ name, email, password });
      res.status(201).json(result);
    } catch (error) {
      sendAuthError(res, error, 'Registration failed.');
    }
  },

  async loginPassword(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      const bundle = await AuthService.loginWithPassword(
        { email, password },
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, bundle.refreshToken, bundle.csrfToken, bundle.expiresAt);
      res.json({
        ...bundle.user,
        token: bundle.accessToken,
        csrfToken: bundle.csrfToken,
      });
    } catch (error) {
      sendAuthError(res, error, 'Invalid email or password.', 401);
    }
  },

  async verifyEmail(req: Request, res: Response) {
    try {
      const { token } = req.body;
      const bundle = await AuthService.verifyEmailToken(token, extractSessionMeta(req));
      setAuthCookies(res, req, bundle.refreshToken, bundle.csrfToken, bundle.expiresAt);
      res.json({
        message: bundle.message,
        email: bundle.email,
        ...bundle.user,
        token: bundle.accessToken,
        csrfToken: bundle.csrfToken,
      });
    } catch (error) {
      sendAuthError(res, error, 'Invalid or expired verification link.', 400);
    }
  },

  async resendVerification(req: Request, res: Response) {
    try {
      const { email } = req.body;
      const result = await AuthService.resendVerificationEmail(email);
      res.json(result);
    } catch (error) {
      sendAuthError(res, error, 'Unable to send verification email.', 400);
    }
  },

  // ── Google Sign-In & Account Linking ───────────────────────────────────────

  async googleAuth(req: Request, res: Response) {
    try {
      const { credential } = req.body;
      const bundle = await AuthService.authenticateWithGoogle(
        credential,
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, bundle.refreshToken, bundle.csrfToken, bundle.expiresAt);
      res.status(bundle.isNewUser ? 201 : 200).json({
        ...bundle.user,
        isNewUser: bundle.isNewUser,
        linkedExisting: Boolean(bundle.linkedExisting),
        token: bundle.accessToken,
        csrfToken: bundle.csrfToken,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('not configured')) {
        return res.status(503).json({ message: msg, code: 'GOOGLE_NOT_CONFIGURED' });
      }
      sendAuthError(res, error, 'Google sign-in failed.', 401);
    }
  },

  async linkGoogle(req: any, res: Response) {
    try {
      const { credential } = req.body;
      const user = await AuthService.linkGoogleAccount(String(req.user._id), credential);
      res.json({ message: 'Google account linked successfully.', user });
    } catch (error) {
      sendAuthError(res, error, 'Unable to link Google account.', 400);
    }
  },

  async unlinkGoogle(req: any, res: Response) {
    try {
      const user = await AuthService.unlinkGoogleAccount(String(req.user._id));
      res.json({ message: 'Google account unlinked.', user });
    } catch (error) {
      sendAuthError(res, error, 'Unable to unlink Google account.', 400);
    }
  },

  // ── Legacy OTP Account Migration ───────────────────────────────────────────

  async migrateAccount(req: Request, res: Response) {
    try {
      const { email, otp, password, googleCredential } = req.body;
      await verifyOtp(email, otp);
      const bundle = await AuthService.migrateLegacyOtpAccount(
        { email, password, googleCredential },
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, bundle.refreshToken, bundle.csrfToken, bundle.expiresAt);
      res.json({
        message: 'Account migrated successfully! Your profile, ratings, and history are preserved.',
        ...bundle.user,
        token: bundle.accessToken,
        csrfToken: bundle.csrfToken,
      });
    } catch (error) {
      sendAuthError(res, error, 'Account migration failed.', 400);
    }
  },

  // ── Password Recovery & Change ─────────────────────────────────────────────

  async forgotPassword(req: Request, res: Response) {
    try {
      const { email } = req.body;
      const result = await AuthService.forgotPassword(email);
      res.json(result);
    } catch (error) {
      sendAuthError(res, error, 'Unable to process password reset request.', 400);
    }
  },

  async resetPassword(req: Request, res: Response) {
    try {
      const { token, password } = req.body;
      const result = await AuthService.resetPassword(token, password);
      clearAuthCookies(res, req);
      res.json(result);
    } catch (error) {
      sendAuthError(res, error, 'Unable to reset password.', 400);
    }
  },

  async changePassword(req: any, res: Response) {
    try {
      const { currentPassword, newPassword } = req.body;
      const result = await AuthService.changePassword(
        String(req.user._id),
        currentPassword,
        newPassword
      );
      // Issue a fresh session for the current device so the user stays signed in smoothly
      const fresh = await SessionService.createSession(
        String(req.user._id),
        (req.user.tokenVersion ?? 0) + 1,
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, fresh.refreshToken, fresh.csrfToken, fresh.expiresAt);
      res.json({
        message: 'Password updated successfully.',
        user: result.user,
        token: fresh.accessToken,
        csrfToken: fresh.csrfToken,
      });
    } catch (error) {
      sendAuthError(res, error, 'Unable to update password.', 400);
    }
  },

  // ── Persistent Sessions: Refresh, List, Revoke, Logout ─────────────────────

  async refresh(req: Request, res: Response) {
    try {
      const rawRefresh = req.cookies?.[config.cookieNameRefresh];
      if (!rawRefresh) {
        return res.status(401).json({ message: 'No active session.', code: 'NO_SESSION' });
      }
      // Double-submit CSRF check when sl_csrf cookie is present.
      // Do NOT clear sl_refresh on CSRF failure so a stale tab cannot destroy a valid session.
      if (req.cookies?.[config.cookieNameCsrf] && !verifyCsrfToken(req)) {
        return res.status(403).json({
          message: 'CSRF validation failed.',
          code: 'CSRF_FAILED',
        });
      }

      const rotated = await SessionService.rotateSession(
        rawRefresh,
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, rotated.refreshToken, rotated.csrfToken, rotated.expiresAt);
      // Reuse the user already loaded by SessionService.rotateSession (avoids duplicate DB round trip)
      res.json({
        token: rotated.accessToken,
        csrfToken: rotated.csrfToken,
        user: buildSelfProfile(rotated.user),
      });
    } catch (error) {
      if (error instanceof SessionError) {
        if (error.clearCookies) clearAuthCookies(res, req);
        return res.status(error.status).json({
          message: error.message,
          code: error.code,
        });
      }
      // Unexpected server/DB error — preserve auth cookies so the user can retry cleanly!
      return res.status(503).json({
        message: 'Session service temporarily unavailable. Please retry.',
        code: 'SESSION_TEMP_ERROR',
      });
    }
  },

  async me(req: any, res: Response) {
    try {
      const user = await AuthService.getMe(String(req.user._id));
      res.json(user);
    } catch (error) {
      sendAuthError(res, error, 'Unable to load account.', 400);
    }
  },

  async listSessions(req: any, res: Response) {
    try {
      const sessions = await SessionService.listActiveSessions(
        String(req.user._id),
        req.sessionId
      );
      res.json({ sessions });
    } catch (error) {
      sendAuthError(res, error, 'Unable to load sessions.', 400);
    }
  },

  async revokeSession(req: any, res: Response) {
    try {
      const ok = await SessionService.revokeSessionById(
        String(req.params.sessionId),
        String(req.user._id)
      );
      if (!ok) return res.status(404).json({ message: 'Session not found.' });
      res.json({ message: 'Session revoked.' });
    } catch (error) {
      sendAuthError(res, error, 'Unable to revoke session.', 400);
    }
  },

  async logout(req: any, res: Response) {
    try {
      const rawRefresh = req.cookies?.[config.cookieNameRefresh];
      if (rawRefresh) {
        await SessionService.revokeByToken(rawRefresh);
      } else if (req.sessionId && req.user?._id) {
        await SessionService.revokeSessionById(String(req.sessionId), String(req.user._id));
      }
      clearAuthCookies(res, req);
      res.json({ message: 'Logged out successfully.' });
    } catch (error) {
      clearAuthCookies(res, req);
      sendAuthError(res, error, 'Logged out.');
    }
  },

  async logoutAll(req: any, res: Response) {
    try {
      await SessionService.revokeAllUserSessions(String(req.user._id));
      clearAuthCookies(res, req);
      res.json({ message: 'Signed out from all devices.' });
    } catch (error) {
      sendAuthError(res, error, 'Unable to sign out from all devices.', 400);
    }
  },

  async completeOnboarding(req: any, res: Response) {
    try {
      const user = await AuthService.completeOnboarding(String(req.user._id), req.body);
      res.json(user);
    } catch (error) {
      sendAuthError(res, error, 'Unable to save onboarding profile.', 400);
    }
  },

  // ── Legacy OTP Endpoints (temporarily retained for migration/recovery) ─────

  async sendOtp(req: Request, res: Response) {
    try {
      const { email } = req.body;
      await sendOtp(email);
      res.json({ message: 'If that email is valid, an OTP has been sent.' });
    } catch (error: any) {
      const msg = error?.message || '';
      console.error('[Auth] sendOtp failed:', error?.name || 'Error', msg);
      const safeMessages = [
        'Please wait before requesting another OTP.',
        'Email service timed out. Please try again in a moment.',
        'Email service is temporarily unreachable. Please try again shortly.',
        'Email service authentication failed. Please contact support.',
      ];
      const publicMsg = safeMessages.includes(msg)
        ? msg
        : 'Unable to send OTP. Please try again.';
      const status = msg.includes('timed out') || msg.includes('unreachable') ? 503 : 400;
      res.status(status).json({ message: publicMsg });
    }
  },

  async register(req: Request, res: Response) {
    try {
      const { name, email, otp, gender, state, district } = req.body;
      await verifyOtp(email, otp);
      const user = await AuthService.loginOrRegister({ email, name, gender, state, district });
      res.status(201).json(user);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  },

  async login(req: Request, res: Response) {
    try {
      const { email, otp } = req.body;
      await verifyOtp(email, otp);
      const user = await AuthService.login({ email });
      res.json(user);
    } catch (error: any) {
      res.status(401).json({ message: error.message });
    }
  },

  async verifyOtpUnified(req: Request, res: Response) {
    try {
      const { email, otp } = req.body;
      await verifyOtp(email, otp);
      const result = await AuthService.verifyAndAuthenticate({ email });
      const bundle = await SessionService.createSession(
        String(result._id),
        0,
        extractSessionMeta(req)
      );
      setAuthCookies(res, req, bundle.refreshToken, bundle.csrfToken, bundle.expiresAt);
      res.status(result.isNewUser ? 201 : 200).json({
        ...result,
        token: bundle.accessToken,
        csrfToken: bundle.csrfToken,
      });
    } catch (error: any) {
      res.status(401).json({ message: error.message || 'Invalid or expired OTP.' });
    }
  },

  async profile(req: any, res: Response) {
    try {
      const user = await AuthService.getMe(req.user._id.toString());
      res.json(user);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  },
};
