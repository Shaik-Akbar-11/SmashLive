const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

/** Trim + lowercase — mirrors backend normalizeEmail */
const normalizeEmail = (email: string): string =>
  String(email).trim().toLowerCase();

// Auth calls get 35s — Render free tier cold-starts take up to ~30s.
const AUTH_TIMEOUT = 35_000;

/** fetch with an explicit timeout that surfaces a friendly error. */
async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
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

export interface UserProfile {
  _id: string;
  name: string;
  email: string;
  gender?: string;
  state?: string;
  district?: string;
  role: string;
  smashId?: string;
  onboardingComplete: boolean;
  token: string;
}

export const AuthService = {
  normalizeEmail,

  /** GET /api/auth/check-email — returns true/false, or throws on network/server failure */
  async checkEmail(email: string): Promise<boolean> {
    const res = await authFetch(
      `${API_URL}/auth/check-email?email=${encodeURIComponent(normalizeEmail(email))}`,
    );
    if (!res.ok) {
      throw new Error('Unable to verify account right now. Please try again.');
    }
    const data = await res.json();
    return !!data.exists;
  },

  /** POST /api/auth/send-otp */
  async sendOtp(email: string): Promise<void> {
    const res = await authFetch(`${API_URL}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Unable to send OTP. Please try again.');
  },

  /** POST /api/auth/register — verifies OTP then creates account */
  async registerAthlete(profileData: {
    name: string;
    gender: string;
    state: string;
    district: string;
    email: string;
    otp: string;
  }): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...profileData,
        email: normalizeEmail(profileData.email),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Registration failed');
    return data as UserProfile;
  },

  /** POST /api/auth/verify-otp — unified passwordless sign-in or sign-up */
  async verifyOtpUnified(email: string, otp: string): Promise<UserProfile & { isNewUser?: boolean }> {
    const res = await authFetch(`${API_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email), otp }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Invalid or expired OTP.');
    return data as UserProfile & { isNewUser?: boolean };
  },

  /** POST /api/auth/login — verifies OTP then returns profile + JWT */
  async loginWithOtp(email: string, otp: string): Promise<UserProfile> {
    const res = await authFetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizeEmail(email), otp }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Login failed');
    return data as UserProfile;
  },

  async getProfile(): Promise<UserProfile | null> {
    const token = this.getToken();
    if (!token) return null;
    const res = await authFetch(`${API_URL}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    // Only confirmed 401 means the token itself is invalid/expired/revoked.
    // Throw on 403/5xx/transient errors so AppInner keeps the session alive.
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`Profile request failed (${res.status})`);
    return await res.json();
  },

  async updateProfile(data: object): Promise<UserProfile | null> {
    const token = this.getToken();
    if (!token) return null;
    const res = await authFetch(`${API_URL}/auth/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Update failed');
    return json;
  },

  async exportAccountData(): Promise<any> {
    const token = this.getToken();
    if (!token) throw new Error('Not logged in');
    const res = await authFetch(`${API_URL}/auth/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to export account data');
    return await res.json();
  },

  async deleteAccount(): Promise<void> {
    const token = this.getToken();
    if (!token) throw new Error('Not logged in');
    const res = await authFetch(`${API_URL}/auth/me`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Failed to delete account');
    this.logout();
  },

  setLocalSession(profile: UserProfile) {
    if (!profile) return;
    const { token, ...profileWithoutToken } = profile;
    try {
      localStorage.setItem('isLoggedIn', 'true');
      if (token) localStorage.setItem('authToken', token);
    } catch {
      // ignore storage errors
    }
    try {
      // Write profile separately so a large base64 avatar never blocks saving authToken
      localStorage.setItem('userProfile', JSON.stringify(profileWithoutToken));
    } catch {
      // Avoid uncaught QuotaExceededError on devices with tight storage limits
    }
    window.dispatchEvent(new Event('storage'));
  },

  /** POST /api/auth/logout — revokes the active session on the backend, then clears local state */
  async logoutAsync(): Promise<void> {
    const token = this.getToken();
    if (token) {
      try {
        await authFetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Always complete local logout even if network is temporarily down
      }
    }
    this.logout();
  },

  logout() {
    try {
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('authToken');
      localStorage.removeItem('userProfile');
      localStorage.removeItem('smashlive_notifications');
      // Clear any user-scoped notifications & cached live matches on shared devices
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

  getToken(): string | null {
    try {
      const token = localStorage.getItem('authToken');
      if (token) return token;
      // Seamless migration for older sessions that stored token only inside userProfile
      const raw = localStorage.getItem('userProfile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token && typeof parsed.token === 'string') {
          localStorage.setItem('authToken', parsed.token);
          const { token: _legacy, ...rest } = parsed;
          localStorage.setItem('userProfile', JSON.stringify(rest));
          return parsed.token;
        }
      }
    } catch {
      // ignore storage errors
    }
    return null;
  },

  isLoggedIn(): boolean {
    return localStorage.getItem('isLoggedIn') === 'true';
  },
};
