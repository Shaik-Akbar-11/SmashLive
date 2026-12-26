/**
 * Centralized API base URL resolution for SmashLive.
 *
 * Why this matters for session persistence:
 * - In production on Vercel (`*.vercel.app`), `frontend/vercel.json` rewrites
 *   `/api/*` -> `https://smashlive.onrender.com/api/*`.
 * - Routing through same-origin `/api` makes `sl_refresh` (HttpOnly) and `sl_csrf`
 *   FIRST-PARTY cookies, avoiding Safari ITP / Firefox ETP / Chrome third-party
 *   cookie blocking and letting `document.cookie` read `sl_csrf` reliably on refresh.
 * - Even if `VITE_API_URL` was inadvertently configured in Vercel pointing directly
 *   at Render, production Vercel deployments automatically use `/api` unless
 *   `VITE_FORCE_CROSS_ORIGIN_API=true` is explicitly set.
 */

const RAW_API_URL = String(import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/[.\s]+$/, '')
  .replace(/\/+$/, '');

const FORCE_CROSS_ORIGIN = String(import.meta.env.VITE_FORCE_CROSS_ORIGIN_API || '').toLowerCase() === 'true';

function isVercelProdHost(): boolean {
  if (!import.meta.env.PROD || typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'smash-live.vercel.app' || host.endsWith('.vercel.app');
}

function resolveApiUrl(): string {
  if (!RAW_API_URL) return '/api';

  // On Vercel production, force same-origin `/api` rewrite if configured to hit Render directly
  if (!FORCE_CROSS_ORIGIN && isVercelProdHost() && /^https?:\/\/smashlive\.onrender\.com\/api$/i.test(RAW_API_URL)) {
    return '/api';
  }

  return RAW_API_URL;
}

export const API_URL = resolveApiUrl();
