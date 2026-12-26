import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const scrollPositions = new Map<string, number>();

function resetScrollContainersToTop() {
  // Primary window / document scroll reset (immediate — no scroll animation)
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;

  // Reset any independent scrollable layout containers (never modals/dialogs/portals)
  document.querySelectorAll<HTMLElement>('[data-scroll-container], main').forEach((el) => {
    if (el.closest('[role="dialog"], [data-radix-portal]')) return;
    const style = window.getComputedStyle(el);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollTop > 0
    ) {
      el.scrollTop = 0;
    }
  });
}

/**
 * Global scroll manager for React Router:
 * - Resets scroll to the top immediately on PUSH/REPLACE pathname changes.
 * - Ignores query/filter changes, live score updates, notifications, modals, and re-renders.
 * - Respects intentional hash anchor links (#section).
 * - Preserves and restores scroll positions for browser Back/Forward (POP) navigation.
 */
export const ScrollManager = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const prevKeyRef = useRef<string>(location.key);
  const prevPathnameRef = useRef<string>(location.pathname);

  // Disable conflicting browser auto-restoration so ScrollManager handles PUSH/REPLACE/POP reliably
  useEffect(() => {
    if (typeof window === 'undefined' || !('scrollRestoration' in window.history)) return;
    const prev = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = prev;
    };
  }, []);

  // Continuously record current scroll offset against the active history entry key
  useEffect(() => {
    const activeKey = location.key;
    prevKeyRef.current = activeKey;

    const savePosition = () => {
      scrollPositions.set(activeKey, window.scrollY || document.documentElement.scrollTop || 0);
    };

    window.addEventListener('scroll', savePosition, { passive: true });
    return () => {
      window.removeEventListener('scroll', savePosition);
      savePosition();
    };
  }, [location.key]);

  useEffect(() => {
    const pathnameChanged = location.pathname !== prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;

    // Respect intentional anchor links (#id)
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const targetEl = targetId ? document.getElementById(targetId) : null;
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }

    // Never reset scroll when only search params/filters/state change on the same page
    if (!pathnameChanged) return;

    // Browser Back / Forward: restore saved scroll position if we have one
    if (navigationType === 'POP') {
      const savedY = scrollPositions.get(location.key);
      if (typeof savedY === 'number') {
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedY, left: 0, behavior: 'instant' as ScrollBehavior });
        });
      }
      return;
    }

    // Standard forward / link navigation (PUSH / REPLACE): jump straight to top
    resetScrollContainersToTop();
  }, [location.pathname, location.hash, location.key, navigationType]);

  return null;
};

export default ScrollManager;
