/**
 * Centralized environment-aware public URL builder for SmashLive.
 * - Never embeds localhost into production shareable links, QR codes, or invitations.
 * - Validates configured origins strictly to http(s) URLs.
 * - Supports future custom domains via `VITE_PUBLIC_APP_URL`.
 */

const PRODUCTION_FALLBACK_ORIGIN = 'https://smash-live.vercel.app';

function sanitizeOrigin(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function isLocalHostname(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

export function getPublicOrigin(): string {
  const configured = sanitizeOrigin(import.meta.env.VITE_PUBLIC_APP_URL);
  if (configured) {
    if (import.meta.env.PROD && isLocalHostname(configured)) {
      return PRODUCTION_FALLBACK_ORIGIN;
    }
    return configured;
  }

  if (import.meta.env.PROD) {
    if (typeof window !== 'undefined') {
      const winOrigin = sanitizeOrigin(window.location.origin);
      if (winOrigin && !isLocalHostname(winOrigin)) return winOrigin;
    }
    return PRODUCTION_FALLBACK_ORIGIN;
  }

  // Development: allow window origin (e.g. http://localhost:8080) or prod fallback
  if (typeof window !== 'undefined') {
    const winOrigin = sanitizeOrigin(window.location.origin);
    if (winOrigin) return winOrigin;
  }
  return PRODUCTION_FALLBACK_ORIGIN;
}

export function buildPublicUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getPublicOrigin()}${normalized}`;
}

export const getTournamentRegUrl = (slug: string) =>
  buildPublicUrl(`/register/${encodeURIComponent(slug)}`);

export const getTournamentUrl = (idOrSlug: string) =>
  buildPublicUrl(`/tournament/${encodeURIComponent(idOrSlug)}`);

export const getMatchUrl = (id: string) =>
  buildPublicUrl(`/match/${encodeURIComponent(id)}`);

export const getBroadcastUrl = (id: string) =>
  buildPublicUrl(`/broadcast/${encodeURIComponent(id)}`);

export const getPlayerProfileUrl = (idOrSmashId: string) =>
  buildPublicUrl(`/player/${encodeURIComponent(idOrSmashId)}`);

export const getInvitationUrl = (invitePath: string) =>
  buildPublicUrl(invitePath);

/**
 * Generates a crisp QR code URL with generous quiet-zone margin for reliable mobile scanning.
 * Never embeds credentials or private data — only encodes the validated public URL.
 */
export const getQrCodeUrl = (targetUrl: string, size = 320) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=12&ecc=M&data=${encodeURIComponent(targetUrl)}`;

/**
 * Client-side helper mirroring backend strict match deletion rules.
 * Used purely for hiding destructive buttons — backend enforces authoritatively.
 */
export function canDeleteMatchUi(match: any, currentUserId?: string | null): boolean {
  if (!match || !currentUserId) return false;
  if (!match.createdBy || String(match.createdBy) !== String(currentUserId)) return false;
  if (match.tournamentId) return false;
  return match.status === 'draft' || match.status === 'scheduled';
}
