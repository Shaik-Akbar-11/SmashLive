import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

function isSafeInternalPath(raw: unknown): raw is string {
  return (
    typeof raw === 'string' &&
    /^\/(?!\/)/.test(raw) &&
    !raw.includes('\\') &&
    !raw.startsWith('/login')
  );
}

/**
 * Returns the logical parent route for any sub-page so Back never drops
 * users unexpectedly onto the landing page `/` or exits the app.
 */
export function getParentFallback(pathname: string, isLoggedIn = false): string {
  if (pathname.startsWith('/tournament/')) return '/tournaments';
  if (pathname === '/tournaments/create') return '/tournaments';
  if (pathname.startsWith('/register/')) return '/tournaments';
  if (pathname === '/live-match/create') return '/live-match/active';
  if (pathname.startsWith('/scoring/')) return '/live-match/active';
  if (pathname.startsWith('/broadcast/create')) return '/broadcast/center';
  if (pathname.startsWith('/broadcast/') && pathname !== '/broadcast/center') {
    return '/live-match/active';
  }
  if (pathname.startsWith('/match/')) return '/live-match/active';
  if (pathname === '/player/edit') return '/player/me';
  if (pathname.startsWith('/player/') && pathname !== '/player/me') return '/players';
  if (pathname === '/privacy' || pathname === '/terms' || pathname === '/support') {
    return isLoggedIn ? '/dashboard' : '/';
  }
  return isLoggedIn ? '/dashboard' : '/live-match/active';
}

/**
 * Smart back navigation:
 * 1. If `location.state.from` is a safe internal path, go there directly.
 * 2. Else if React Router has a valid in-app previous entry (`idx > 0`), go `-1`.
 * 3. Else navigate to the explicit logical parent fallback (never exits the app
 *    or dumps signed-in users back to `/` unexpectedly).
 */
export function useSmartBack(fallback?: string) {
  const navigate = useNavigate();
  const location = useLocation();

  return useCallback(() => {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    const stateFrom =
      location.state && typeof location.state === 'object' && 'from' in location.state
        ? (location.state as { from?: unknown }).from
        : undefined;

    if (isSafeInternalPath(stateFrom) && stateFrom !== location.pathname) {
      navigate(stateFrom);
      return;
    }

    const historyIdx =
      window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (historyIdx > 0) {
      navigate(-1);
      return;
    }

    const target = fallback || getParentFallback(location.pathname, isLoggedIn);
    navigate(target, { replace: true });
  }, [navigate, location, fallback]);
}
