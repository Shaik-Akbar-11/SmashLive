/**
 * Pings the backend every 10 minutes to prevent Render free tier from sleeping.
 * Render sleeps after 15 minutes — 10 min interval keeps it always awake.
 */
const RAW_API_URL = import.meta.env.VITE_API_URL || '';
const API_URL = RAW_API_URL.startsWith('http')
  ? RAW_API_URL.replace(/\/api\/?$/, '')
  : import.meta.env.PROD
    ? 'https://smashlive.onrender.com'
    : '';

let started = false;

export function startKeepAlive() {
  if (started) return;
  started = true;
  // Ping immediately on app load
  fetch(`${API_URL}/health`).catch(() => {});
  // Ping every 10 minutes only while tab is visible (saves battery/network in background tabs)
  setInterval(() => {
    if (typeof document !== 'undefined' && document.hidden) return;
    fetch(`${API_URL}/health`).catch(() => {});
  }, 10 * 60 * 1000);
}
