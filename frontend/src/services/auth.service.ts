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

const RAW_API_URL = String(import.meta.env.VITE_API_URL || '').trim().replace(/[.\s]+$/, '').replace(/\/+$/, '');
const API_URL = RAW_API_URL || '/api';

const normalizeEmail = (email: string): string =>
  String(email).trim().toLowerCase();

const AUTH_TIMEOUT = 35_000;

let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let inMemoryLastRefreshedUser: UserProfile | null = null;
let refreshInFlight: Promise<string | null> | null = null;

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

  setAccessToken(token: string | null, csrfToken?: string | null) {
    inMemoryAccessToken = token;
    if (csrfToken !== undefined) inMemoryCsrfToken = csrfToken;
  },

  isLoggedIn(): boolean {
    return localStorage.getItem('isLoggedIn') === 'true';
  },

  /** Single-flight silent session refresh via HttpOnly refresh cookie. */
  async refreshAccessToken(): Promise<string | null> {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      try {
        const csrf = getCsrfToken();
        const res = await authFetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          },
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            inMemoryAccessToken = null;
            inMemoryCsrfToken = null;
          }
          return null;
        }
        const data = await parseJson(res);
        if (data.token) {
          inMemoryAccessToken = data.token;
          if (data.csrfToken) inMemoryCsrfToken = data.csrfToken;
          if (data.user) {
            inMemoryLastRefreshedUser = data.user as UserProfile;
            this.setLocalSession({ ...data.user, token: data.token, csrfToken: data.csrfToken });
          }
          return data.token as string;
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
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

  async getMe(): Promise<UserProfile | null> {
    let token = inMemoryAccessToken;
    if (!token) {
      inMemoryLastRefreshedUser = null;
      token = await this.refreshAccessToken();
      if (!token) return null;
      // Avoid a second sequential /auth/me round trip when /auth/refresh already returned the user
      if (inMemoryLastRefreshedUser) {
        const cached = inMemoryLastRefreshedUser;
        inMemoryLastRefreshedUser = null;
        return cached;
      }
    }
    const res = await authFetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      const renewed = await this.refreshAccessToken();
      if (!renewed) return null;
      const retry = await authFetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${renewed}` },
      });
      if (retry.status === 401) return null;
      if (!retry.ok) throw new Error(`Account request failed (${retry.status})`);
      return (await parseJson(retry)) as UserProfile;
    }
    if (!res.ok) throw new Error(`Account request failed (${res.status})`);
    return (await parseJson(res)) as UserProfile;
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

  setLocalSession(profile: UserProfile) {
    if (!profile) return;
    const { token, csrfToken, ...profileWithoutSecrets } = profile;
    if (token) inMemoryAccessToken = token;
    if (csrfToken) inMemoryCsrfToken = csrfToken;

    try {
      // Never persist long-lived tokens in localStorage; remove any legacy token on upgrade.
      localStorage.removeItem('authToken');
      localStorage.setItem('isLoggedIn', 'true');
      localStorage.setItem('userProfile', JSON.stringify(profileWithoutSecrets));
    } catch {
      // ignore storage errors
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
    inMemoryAccessToken = null;
    inMemoryCsrfToken = null;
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
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event('storage'));
  },
};
