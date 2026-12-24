/**
 * Central API service — all data through MongoDB backend.
 */

import { safeJsonParse } from '@/lib/utils';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const getToken = () => localStorage.getItem('authToken');

// Auth endpoints get 35s (Render free tier cold-starts take up to ~30s).
// All other requests get 15s.
const TIMEOUT_AUTH = 35_000;
const TIMEOUT_DEFAULT = 15_000;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isAuthPath = path.startsWith('/auth/');
  const timeoutMs  = isAuthPath ? TIMEOUT_AUTH : TIMEOUT_DEFAULT;
  const sentToken  = getToken();

  const controller = new AbortController();
  const timeout    = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
        ...(options.headers as Record<string, string> || {}),
      },
    });
    const text = await res.text();
    let data: any = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!res.ok) {
      // Only clear the session if THIS request sent the currently active token
      // and the server explicitly returned 401. Prevents stale in-flight requests
      // or unauthenticated calls from wiping a valid session.
      if (res.status === 401 && !isAuthPath && sentToken && sentToken === getToken()) {
        localStorage.removeItem('authToken');
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('userProfile');
        window.dispatchEvent(new Event('storage'));
      }
      throw new Error(data?.message || `Request failed (${res.status}): ${path}`);
    }
    return data as T;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        isAuthPath
          ? 'The server is taking too long to respond. It may be starting up — please try again in a moment.'
          : 'Request timed out. Please check your connection and try again.'
      );
    }
    // Network-level failure (no connection, DNS, CORS preflight refused)
    if (err instanceof Error && (err.message === 'Failed to fetch' || err.message.includes('fetch'))) {
      throw new Error(
        'Unable to reach the server. It may be starting up — please wait a moment and try again.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

function buildPaginationQuery(params?: PaginationQuery): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

function unwrapList<T>(res: T[] | PaginatedResponse<T>): T[] {
  if (Array.isArray(res)) return res;
  if (res && Array.isArray((res as PaginatedResponse<T>).data)) {
    return (res as PaginatedResponse<T>).data;
  }
  return [];
}

// ── Tournaments ──────────────────────────────────────────────────────────────

export const TournamentAPI = {
  getPage: (status?: string, pagination?: PaginationQuery) => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (pagination?.page !== undefined) qs.set('page', String(pagination.page));
    if (pagination?.limit !== undefined) qs.set('limit', String(pagination.limit));
    const q = qs.toString();
    return request<PaginatedResponse<any>>(`/tournaments${q ? `?${q}` : ''}`);
  },

  getAll: async (status?: string, pagination?: PaginationQuery) =>
    unwrapList(await TournamentAPI.getPage(status, { limit: 100, ...pagination })),

  getById: (id: string) =>
    request<any>(`/tournaments/${id}`),

  create: (data: object) =>
    request<any>('/tournaments', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: object) =>
    request<any>(`/tournaments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  delete: (id: string) =>
    request<any>(`/tournaments/${id}`, { method: 'DELETE' }),

  getParticipants: (id: string) =>
    request<any[]>(`/tournaments/${id}/participants`),

  addParticipant: (id: string, data: object) =>
    request<any>(`/tournaments/${id}/participants`, { method: 'POST', body: JSON.stringify(data) }),

  generateDraw: (id: string) =>
    request<any>(`/tournaments/${id}/draw`, { method: 'POST' }),

  getBracket: (id: string) =>
    request<any[]>(`/tournaments/${id}/bracket`),

  recordResult: (id: string, bracketMatchId: string, winnerParticipantId: string) =>
    request<any>(`/tournaments/${id}/result`, {
      method: 'POST',
      body: JSON.stringify({ bracketMatchId, winnerParticipantId }),
    }),

  byeMatch: (id: string, matchId: string) =>
    request<any>(`/tournaments/${id}/bracket/${matchId}/bye`, { method: 'POST' }),

  scheduleMatch: (id: string, matchId: string, data: { scheduledAt: string; court?: string }) =>
    request<any>(`/tournaments/${id}/bracket/${matchId}/schedule`, { method: 'POST', body: JSON.stringify(data) }),

  getMatches: (id: string) =>
    request<any[]>(`/tournaments/${id}/matches`),

  getStandings: (id: string) =>
    request<any[]>(`/tournaments/${id}/standings`),

  closeRegistration: (id: string) =>
    request<any>(`/tournaments/${id}/close-registration`, { method: 'POST' }),

  approveParticipant: (id: string, participantId: string) =>
    request<any>(`/tournaments/${id}/participants/${participantId}/approve`, { method: 'PATCH' }),

  rejectParticipant: (id: string, participantId: string) =>
    request<any>(`/tournaments/${id}/participants/${participantId}/reject`, { method: 'PATCH' }),
};

// ── Matches ──────────────────────────────────────────────────────────────────

export const MatchAPI = {
  getPage: (status?: string, pagination?: PaginationQuery) => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (pagination?.page !== undefined) qs.set('page', String(pagination.page));
    if (pagination?.limit !== undefined) qs.set('limit', String(pagination.limit));
    const q = qs.toString();
    return request<PaginatedResponse<any>>(`/matches${q ? `?${q}` : ''}`);
  },

  getAll: async (status?: string, pagination?: PaginationQuery) =>
    unwrapList(await MatchAPI.getPage(status, { limit: 100, ...pagination })),

  getById: async (id: string) => {
    if (String(id).startsWith('local_')) {
      const local = safeJsonParse<any>(localStorage.getItem(id), null);
      if (local) return local;
      throw new Error('Local match not found');
    }
    return await request<any>(`/matches/${id}`);
  },

  create: (data: object) =>
    request<any>('/matches', { method: 'POST', body: JSON.stringify(data) }),

  start: (id: string) =>
    request<any>(`/matches/${id}/start`, { method: 'POST' }),

  scorePoint: (
    id: string,
    side: 1 | 2,
    action = 'point',
    opts?: { idempotencyKey?: string; expectedVersion?: number }
  ) =>
    request<{ match: any; gameCompleted: boolean; matchCompleted: boolean; duplicate?: boolean }>(
      `/matches/${id}/score`,
      {
        method: 'POST',
        body: JSON.stringify({
          side,
          action,
          ...(opts?.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
          ...(typeof opts?.expectedVersion === 'number' ? { expectedVersion: opts.expectedVersion } : {}),
        }),
      }
    ),

  undo: (id: string) =>
    request<any>(`/matches/${id}/undo`, { method: 'POST' }),

  end: (id: string) =>
    request<any>(`/matches/${id}/end`, { method: 'POST' }),

  abandon: (id: string) =>
    request<any>(`/matches/${id}/abandon`, { method: 'POST' }),

  correctScore: (id: string, scoreA: number, scoreB: number, reason: string) =>
    request<any>(`/matches/${id}/correct-score`, { method: 'POST', body: JSON.stringify({ scoreA, scoreB, reason }) }),

  addPenalty: (id: string, data: { type: string; side: 1 | 2; player?: string; reason?: string; official?: string; pointAwarded?: boolean }) =>
    request<any>(`/matches/${id}/penalty`, { method: 'POST', body: JSON.stringify(data) }),

  getPenalties: (id: string) =>
    request<any[]>(`/matches/${id}/penalties`),

  transferScorer: (id: string, newScorerId: string, newScorerName: string) =>
    request<any>(`/matches/${id}/transfer-scorer`, { method: 'POST', body: JSON.stringify({ newScorerId, newScorerName }) }),

  startBreak: (id: string, type: string, reason?: string, side?: number) =>
    request<any>(`/matches/${id}/break/start`, { method: 'POST', body: JSON.stringify({ type, reason, side }) }),

  endBreak: (id: string) =>
    request<any>(`/matches/${id}/break/end`, { method: 'POST' }),

  changeCourt: (id: string, court: string, reason?: string) =>
    request<any>(`/matches/${id}/court`, { method: 'POST', body: JSON.stringify({ court, reason }) }),

  changeEnds: (id: string, reason?: string) =>
    request<any>(`/matches/${id}/change-ends`, { method: 'POST', body: JSON.stringify({ reason }) }),

  walkover: (id: string, winningSide: 1 | 2, reason?: string) =>
    request<any>(`/matches/${id}/walkover`, { method: 'POST', body: JSON.stringify({ winningSide, reason }) }),

  retire: (id: string, retiringSide: 1 | 2, reason?: string) =>
    request<any>(`/matches/${id}/retire`, { method: 'POST', body: JSON.stringify({ retiringSide, reason }) }),

  disqualify: (id: string, disqualifiedSide: 1 | 2, reason?: string) =>
    request<any>(`/matches/${id}/disqualify`, { method: 'POST', body: JSON.stringify({ disqualifiedSide, reason }) }),

  updateSettings: (id: string, settings: { total_sets?: number; game_points?: number; court?: string; name?: string; round?: string }) =>
    request<any>(`/matches/${id}/settings`, { method: 'PATCH', body: JSON.stringify(settings) }),

  getAuditLog: (id: string) =>
    request<any[]>(`/matches/${id}/audit`),

  delete: (id: string) =>
    request<any>(`/matches/${id}`, { method: 'DELETE' }),
};

// ── Users ────────────────────────────────────────────────────────────────────

export const UserAPI = {
  getPage: (pagination?: PaginationQuery) =>
    request<PaginatedResponse<any>>(`/users${buildPaginationQuery(pagination)}`),
  getAll: async (pagination?: PaginationQuery) =>
    unwrapList(await UserAPI.getPage({ limit: 100, ...pagination })),
  getById: (id: string) => request<any>(`/users/${id}`),
  getStats: (id: string) => request<any>(`/users/${id}/stats`),
  getRankingsPage: (scope: 'world' | 'state' = 'world', state?: string, district?: string, pagination?: PaginationQuery) => {
    const qs = new URLSearchParams();
    qs.set('scope', scope);
    if (state) qs.set('state', state);
    if (district) qs.set('district', district);
    if (pagination?.page !== undefined) qs.set('page', String(pagination.page));
    if (pagination?.limit !== undefined) qs.set('limit', String(pagination.limit));
    return request<PaginatedResponse<any>>(`/users/rankings?${qs.toString()}`);
  },
  getRankings: async (scope: 'world' | 'state' = 'world', state?: string, district?: string, pagination?: PaginationQuery) =>
    unwrapList(await UserAPI.getRankingsPage(scope, state, district, { limit: 100, ...pagination })),
  getH2H: (aId: string, bId: string) =>
    request<any>(`/users/h2h?a=${encodeURIComponent(aId)}&b=${encodeURIComponent(bId)}`),
  toggleFollow: (targetId: string) =>
    request<{ following: boolean; followersCount: number }>(`/users/${targetId}/follow`, { method: 'POST' }),
  getFollowers: async (id: string, pagination?: PaginationQuery) =>
    unwrapList(await request<any[] | PaginatedResponse<any>>(`/users/${id}/followers${buildPaginationQuery({ limit: 100, ...pagination })}`)),
  getFollowing: async (id: string, pagination?: PaginationQuery) =>
    unwrapList(await request<any[] | PaginatedResponse<any>>(`/users/${id}/following${buildPaginationQuery({ limit: 100, ...pagination })}`)),
};

// ── Entity Autocomplete ───────────────────────────────────────────────────────

export const EntityAPI = {
  search: (type: 'city' | 'venue' | 'club' | 'university', q: string) =>
    request<any[]>(`/entities?type=${type}&q=${encodeURIComponent(q)}`),

  create: (type: 'city' | 'venue' | 'club' | 'university', name: string, extra?: { state?: string; city?: string }) =>
    request<any>('/entities', { method: 'POST', body: JSON.stringify({ type, name, ...extra }) }),
};

// ── Analytics ────────────────────────────────────────────────────────────────

export const AnalyticsAPI = {
  getStats: () =>
    request<{ athletes: number; tourneys: number; participants: number }>('/analytics/stats'),
};

// ── Global Search ─────────────────────────────────────────────────────────────

export const SearchAPI = {
  global: (q: string) =>
    request<{
      players: any[];
      matches: any[];
      tournaments: any[];
      entities: any[];
    }>(`/search?q=${encodeURIComponent(q)}`),
};
