/**
 * SmashLive Authentication Client
 *
 * Security model:
 * - Short-lived access tokens (~15 min) are kept strictly in memory (never localStorage).
 * - Long-lived sessions (up to 30 days) use Secure HttpOnly rotating refresh cookies
 *   proxied same-origin via `/api/*` (Vercel rewrite in prod, Vite proxy in dev).
 * - Double-submit CSRF header (`X-CSRF-Token`) is sent on refresh requests.
 * - Single-flight refresh promise prevents concurrent rotation race conditions.
 */

import { API_URL } from '@/utils/apiBase';

const normalizeEmail = (email: string): string =>
  String(email).trim().toLowerCase();

const AUTH_TIMEOUT = 35_000;
const AUTH_CHANNEL_NAME = 'smashlive_auth';
const REFRESH_LOCK_NAME = 'smashlive_auth_refresh';

export type RefreshResult =
  | { status: 'ok'; token: string; user?: UserProfile }
  | { status: 'unauthenticated'; code?: string }
  | { status: 'transient'; reason: string };

export type RestoreSessionResult =
  | { status: 'authenticated'; user: UserProfile }
  | { status: 'unauthenticated' }
  | { status: 'error'; message: string };

type AuthListener = (event: {
  type: 'session_updated' | 'logout';
  user?: UserProfile;
}) => void;

const listeners = new Set<AuthListener>();

let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let inMemoryLastRefreshedUser: UserProfile | null = null;
let inMemoryUser: UserProfile | null = null;
let lastRefreshSuccessAt = 0;
let refreshInFlight: Promise<RefreshResult> | null = null;
let restoreInFlight: Promise<RestoreSessionResult> | null = null;
let authChannel: BroadcastChannel | null = null;

function notifyListeners(event: { type: 'session_updated' | 'logout'; user?: UserProfile }) {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // keep other subscribers alive
    }
  });
}

function getAuthChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!authChannel) {
    authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    authChannel.addEventListener('message', (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'session_updated' && typeof msg.token === 'string') {
        inMemoryAccessToken = msg.token;
        if (msg.csrfToken) inMemoryCsrfToken = msg.csrfToken;
        lastRefreshSuccessAt = Date.now();
        if (msg.user) {
          inMemoryUser = msg.user as UserProfile;
          inMemoryLastRefreshedUser = msg.user as UserProfile;
          try {
            localStorage.setItem('isLoggedIn', 'true');
            localStorage.setItem('userProfile', JSON.stringify(msg.user));
          } catch {
            // ignore storage errors
          }
          notifyListeners({ type: 'session_updated', user: msg.user as UserProfile });
        }
      } else if (msg.type === 'logout') {
        clearLocalStateOnly();
        notifyListeners({ type: 'logout' });
      }
    });
  }
  return authChannel;
}

function broadcastMessage(msg: object) {
  try {
    getAuthChannel()?.postMessage(msg);
  } catch {
    // ignore BroadcastChannel errors on restricted webviews
  }
}

function clearLocalStateOnly() {
  inMemoryAccessToken = null;
  inMemoryCsrfToken = null;
  inMemoryLastRefreshedUser = null;
  inMemoryUser = null;
  lastRefreshSuccessAt = 0;
  try {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('authToken');
    localStorage.removeItem('userProfile');
    localStorage.removeItem('smashlive_notifications');
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith('smashlive_notifications:') || k.startsWith('cache_matches')) {
        localStorage.removeItem(k);
      }
    });
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith('smashlive_onboarding_')) {
        sessionStorage.removeItem(k);
      }
    });
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('storage'));
  }
}

/** Run refresh inside Web Locks API when available so concurrent tabs serialize cleanly. */
async function withCrossTabRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(REFRESH_LOCK_NAME, fn);
  }
  return fn();
}

// Initialize cross-tab listener eagerly in browser contexts
if (typeof window !== 'undefined') {
  getAuthChannel();
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function getCsrfToken(): string | null {
  return readCookie('sl_csrf') || inMemoryCsrfToken;
}

async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT);
  try {
    return await fetch(url, {
      ...options,
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('The server is taking too long to respond. It may be starting up — please try again in a moment.');
    }
    if (err instanceof Error && (err.message === 'Failed to fetch' || err.message.includes('fetch'))) {
      throw new Error('Unable to reach the server. It may be starting up — please wait a moment and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export class AuthRequestError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function parseJson(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export interface UserProfile {
  _id: string;
  name: string;
  username?: string;
  email: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  gender?: string;
  country?: string;
  state?: string;
  district?: string;
  role: string;
  smashId?: string;
  onboardingComplete: boolean;
  playingLevel?: string;
  preferredCategory?: string;
  dominantHand?: 'right' | 'left';
  interests?: string[];
  avatar?: string;
  club?: string;
  university?: string;
  isPublic?: boolean;
  authProviders?: string[];
  hasPassword?: boolean;
  hasGoogle?: boolean;
  googleEmail?: string | null;
  lastLoginAt?: string | null;
  token?: string;
  csrfToken?: string;
  isNewUser?: boolean;
}

export interface ActiveSession {
  _id: string;
  userAgent: string;
  ip: string;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export const AuthService = {
  normalizeEmail,
  apiUrl: API_URL,

  getToken(): string | null {
    return inMemoryAccessToken;
  },

  getCachedUser(): UserProfile | null {
    return inMemoryUser;
  },

  subscribe(listener: AuthListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  setAccessToken(token: string | null, csrfToken?: string | null) {
    inMemoryAccessToken = token;
    if (csrfToken !== undefined) inMemoryCsrfToken = csrfToken;
  },

  isLoggedIn(): boolean {
    return localStorage.getItem('isLoggedIn') === 'true';
  },

  /**
   * Single-flight, cross-tab locked session refresh via HttpOnly refresh cookie.
   * Distinguishes definitive `unauthenticated` (401/revoked/expired) from `transient`
   * failures (offline, timeout, 5xx, 429, cold start) so users are NEVER logged out
   * by temporary connectivity or server glitches.
   */
  async refreshSession(_retryAttempt = 0): Promise<RefreshResult> {
    if (refreshInFlight && _retryAttempt === 0) return refreshInFlight;

    const run = async (): Promise<RefreshResult> => {
      return withCrossTabRefreshLock(async () => {
        // Another tab may have just refreshed and broadcast the new token while we waited for the lock.
        if (inMemoryAccessToken && Date.now() - lastRefreshSuccessAt < 3_000 && _retryAttempt === 0) {
          return {
            status: 'ok',
            token: inMemoryAccessToken,
            user: inMemoryUser || undefined,
          };
        }

        try {
          const csrf = getCsrfToken();
          const res = await authFetch(`${API_URL}/auth/refresh`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
            },
          });

          const data = await parseJson(res);

          if (res.ok && data.token) {
            inMemoryAccessToken = data.token;
            if (data.csrfToken) inMemoryCsrfToken = data.csrfToken;
            lastRefreshSuccessAt = Date.now();
            if (data.user) {
              const user = data.user as UserProfile;
              inMemoryUser = user;
              inMemoryLastRefreshedUser = user;
              this.setLocalSession({ ...user, token: data.token, csrfToken: data.csrfToken }, false);
              broadcastMessage({
                type: 'session_updated',
                token: data.token,
                csrfToken: data.csrfToken,
                user,
              });
            } else {
              broadcastMessage({
                type: 'session_updated',
                token: data.token,
                csrfToken: data.csrfToken,
              });
            }
            return { status: 'ok', token: data.token as string, user: data.user as UserProfile | undefined };
          }

          // Concurrent rotation race on backend — wait briefly and retry once without clearing cookies.
          if (res.status === 409 && _retryAttempt < 2) {
            await new Promise((r) => setTimeout(r, 250 + _retryAttempt * 150));
            if (inMemoryAccessToken && Date.now() - lastRefreshSuccessAt < 3_000) {
              return { status: 'ok', token: inMemoryAccessToken, user: inMemoryUser || undefined };
            }
            return this.refreshSession(_retryAttempt + 1);
          }

          // CSRF mismatch: re-read cookie once in case a sibling tab rotated sl_csrf.
          if (res.status === 403 && data?.code === 'CSRF_FAILED') {
            if (_retryAttempt < 1) {
              inMemoryCsrfToken = readCookie('sl_csrf');
              if (inMemoryCsrfToken) {
                return this.refreshSession(_retryAttempt + 1);
              }
            }
            // Do NOT destroy session hint if the CSRF cookie simply isn't readable yet in this context.
            return { status: 'transient', reason: data?.message || 'Unable to verify session token.' };
          }

          // Definitive authentication rejection from server.
          if (res.status === 401) {
            inMemoryAccessToken = null;
            inMemoryCsrfToken = null;
            inMemoryUser = null;
            return { status: 'unauthenticated', code: data?.code };
          }

          // 429, 500, 502, 503, 504 — transient server issue; preserve session state.
          return {
            status: 'transient',
            reason: data?.message || `Server temporarily unavailable (${res.status}).`,
          };
        } catch (err) {
          // Network failure, timeout, Render cold start — NEVER clear session!
          return {
            status: 'transient',
            reason: err instanceof Error ? err.message : 'Unable to reach the server.',
          };
        }
      });
    };

    if (_retryAttempt === 0) {
      refreshInFlight = run().finally(() => {
        refreshInFlight = null;
      });
      return refreshInFlight;
    }
    return run();
  },

  /** Backward-compatible wrapper returning access token or null. */
  async refreshAccessToken(): Promise<string | null> {
    const res = await this.refreshSession();
    return res.status === 'ok' ? res.token : null;
  },

  // ── Email + Password ───────────────────────────────────────────────────────

  async registerWithPassword(payload: {
    name: string;
    email: string;
    password: string;
    acceptedTerms: true;
  }): Promise<{ message: string; emailSent: boolean }> {
    const res = await authFetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: payload.name.trim(),
        email: normalizeEmail(payload.email),
        password: payload.password,
        acceptedTerms: payload.acceptedTerms,
      }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Registration failed.', res.status, data.code);
    return data;
  },

  async loginWithPassword(email: string, password: string): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email), password }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Invalid email or password.', res.status, data.code);
    this.setLocalSession(data);
    return data as UserProfile;
  },

  async verifyEmail(token: string): Promise<UserProfile & { message: string }> {
    const res = await authFetch(`${API_URL}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Invalid or expired verification link.', res.status, data.code);
    if (data.token) {
      this.setLocalSession(data);
    }
    return data;
  },

  async resendVerification(email: string): Promise<{ message: string }> {
    const res = await authFetch(`${API_URL}/auth/resend-verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to resend verification email.', res.status, data.code);
    return data;
  },

  // ── Google Sign-In & Linking ───────────────────────────────────────────────

  async loginWithGoogle(credential: string): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Google sign-in failed.', res.status, data.code);
    this.setLocalSession(data);
    return data as UserProfile;
  },

  async linkGoogle(credential: string): Promise<UserProfile> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/link-google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ credential }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Could not link Google account.', res.status, data.code);
    if (data.user) this.setLocalSession({ ...data.user, token });
    return data.user as UserProfile;
  },

  async unlinkGoogle(): Promise<UserProfile> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/unlink-google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Could not unlink Google account.', res.status, data.code);
    if (data.user) this.setLocalSession({ ...data.user, token });
    return data.user as UserProfile;
  },

  // ── Password Recovery & Management ─────────────────────────────────────────

  async forgotPassword(email: string): Promise<{ message: string }> {
    const res = await authFetch(`${API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to process request.', res.status, data.code);
    return data;
  },

  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const res = await authFetch(`${API_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to reset password.', res.status, data.code);
    return data;
  },

  async changePassword(currentPassword: string | undefined, newPassword: string): Promise<UserProfile> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Could not update password.', res.status, data.code);
    if (data.user) {
      this.setLocalSession({ ...data.user, token: data.token, csrfToken: data.csrfToken });
    }
    return data.user as UserProfile;
  },

  // ── Legacy OTP Migration ───────────────────────────────────────────────────

  async sendOtp(email: string): Promise<void> {
    const res = await authFetch(`${API_URL}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to send OTP. Please try again.', res.status, data.code);
  },

  async verifyOtpUnified(email: string, otp: string): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email), otp }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Invalid or expired OTP.', res.status, data.code);
    this.setLocalSession(data);
    return data as UserProfile;
  },

  async migrateLegacyAccount(payload: {
    email: string;
    otp: string;
    password?: string;
    googleCredential?: string;
  }): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/migrate-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        email: normalizeEmail(payload.email),
      }),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Account migration failed.', res.status, data.code);
    this.setLocalSession(data);
    return data as UserProfile;
  },

  // ── Account, Sessions & Onboarding ─────────────────────────────────────────

  async ensureAccessToken(): Promise<string> {
    if (inMemoryAccessToken) return inMemoryAccessToken;
    const refreshed = await this.refreshAccessToken();
    if (!refreshed) throw new AuthRequestError('Session expired. Please sign in again.', 401);
    return refreshed;
  },

  /**
   * Deduplicated session restoration used by AuthProvider on app load / refresh.
   * Never logs out on transient network/cold-start/5xx failures.
   */
  async restoreSession(): Promise<RestoreSessionResult> {
    if (restoreInFlight) return restoreInFlight;

    restoreInFlight = (async (): Promise<RestoreSessionResult> => {
      try {
        let token = inMemoryAccessToken;
        if (!token) {
          inMemoryLastRefreshedUser = null;
          const refresh = await this.refreshSession();
          if (refresh.status === 'unauthenticated') {
            return { status: 'unauthenticated' };
          }
          if (refresh.status === 'transient') {
            return { status: 'error', message: refresh.reason };
          }
          token = refresh.token;
          if (refresh.user) {
            inMemoryLastRefreshedUser = null;
            return { status: 'authenticated', user: refresh.user };
          }
          if (inMemoryLastRefreshedUser) {
            const cached = inMemoryLastRefreshedUser;
            inMemoryLastRefreshedUser = null;
            return { status: 'authenticated', user: cached };
          }
        }

        const res = await authFetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          const refresh = await this.refreshSession();
          if (refresh.status === 'unauthenticated') return { status: 'unauthenticated' };
          if (refresh.status === 'transient') return { status: 'error', message: refresh.reason };
          if (refresh.user) return { status: 'authenticated', user: refresh.user };
          const retry = await authFetch(`${API_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${refresh.token}` },
          });
          if (retry.status === 401) return { status: 'unauthenticated' };
          if (!retry.ok) {
            return { status: 'error', message: `Account request failed (${retry.status}).` };
          }
          const retryUser = (await parseJson(retry)) as UserProfile;
          inMemoryUser = retryUser;
          this.setLocalSession({ ...retryUser, token: refresh.token }, false);
          return { status: 'authenticated', user: retryUser };
        }
        if (!res.ok) {
          return { status: 'error', message: `Account request failed (${res.status}).` };
        }
        const user = (await parseJson(res)) as UserProfile;
        inMemoryUser = user;
        this.setLocalSession({ ...user, token }, false);
        return { status: 'authenticated', user };
      } catch (err) {
        return {
          status: 'error',
          message: err instanceof Error ? err.message : 'Unable to reach the server.',
        };
      } finally {
        restoreInFlight = null;
      }
    })();

    return restoreInFlight;
  },

  async getMe(): Promise<UserProfile | null> {
    const res = await this.restoreSession();
    if (res.status === 'authenticated') return res.user;
    if (res.status === 'error') throw new Error(res.message);
    return null;
  },

  async getProfile(): Promise<UserProfile | null> {
    return this.getMe();
  },

  async completeOnboarding(payload: object): Promise<UserProfile> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/complete-onboarding`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Could not save onboarding profile.', res.status, data.code);
    this.setLocalSession({ ...data, token });
    return data as UserProfile;
  },

  async updateProfile(data: object): Promise<UserProfile | null> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });
    const json = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(json.message || 'Update failed', res.status, json.code);
    return json;
  },

  async listSessions(): Promise<ActiveSession[]> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/sessions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to load active sessions.', res.status, data.code);
    return Array.isArray(data.sessions) ? data.sessions : [];
  },

  async revokeSession(sessionId: string): Promise<void> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(data.message || 'Unable to revoke session.', res.status, data.code);
  },

  async exportAccountData(): Promise<any> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export account data');
    return await parseJson(res);
  },

  async deleteAccount(): Promise<void> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await parseJson(res);
    if (!res.ok) throw new AuthRequestError(json.message || 'Failed to delete account', res.status, json.code);
    this.logout();
  },

  setLocalSession(profile: UserProfile, broadcast = true) {
    if (!profile) return;
    const { token, csrfToken, ...profileWithoutSecrets } = profile;
    if (token) {
      inMemoryAccessToken = token;
      lastRefreshSuccessAt = Date.now();
    }
    if (csrfToken) inMemoryCsrfToken = csrfToken;
    inMemoryUser = profileWithoutSecrets as UserProfile;

    try {
      // Never persist long-lived tokens in localStorage; remove any legacy token on upgrade.
      localStorage.removeItem('authToken');
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userProfile', JSON.stringify(profileWithoutSecrets));
    } catch {
      // ignore storage errors
    }
    notifyListeners({ type: 'session_updated', user: profileWithoutSecrets as UserProfile });
    if (broadcast && token) {
      broadcastMessage({
        type: 'session_updated',
        token,
        csrfToken: csrfToken ?? inMemoryCsrfToken,
        user: profileWithoutSecrets,
      });
    }
    window.dispatchEvent(new Event('storage'));
  },

  async logoutAsync(): Promise<void> {
    try {
      await authFetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
        },
      });
    } catch {
      // Always finish local cleanup even offline
    }
    this.logout();
  },

  async logoutAllAsync(): Promise<void> {
    const token = await this.ensureAccessToken();
    const res = await authFetch(`${API_URL}/auth/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const data = await parseJson(res);
      throw new AuthRequestError(data.message || 'Unable to sign out from all devices.', res.status, data.code);
    }
    this.logout();
  },

  logout() {
    clearLocalStateOnly();
    notifyListeners({ type: 'logout' });
    broadcastMessage({ type: 'logout' });
  },
};
