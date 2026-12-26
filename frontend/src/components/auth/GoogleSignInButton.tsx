import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { AuthService } from '@/services/auth.service';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
              logo_alignment?: 'left' | 'center';
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  disabled?: boolean;
  className?: string;
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const ENV_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

let gisScriptPromise: Promise<void> | null = null;
let cachedConfigClientId: string | null | undefined;

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

async function resolveGoogleClientId(): Promise<string | null> {
  if (ENV_CLIENT_ID) return ENV_CLIENT_ID;
  if (cachedConfigClientId !== undefined) return cachedConfigClientId;
  try {
    const res = await fetch(`${AuthService.apiUrl}/auth/config`);
    if (!res.ok) {
      cachedConfigClientId = null;
      return null;
    }
    const data = await res.json();
    cachedConfigClientId = typeof data?.googleClientId === 'string' && data.googleClientId.trim()
      ? data.googleClientId.trim()
      : null;
    return cachedConfigClientId;
  } catch {
    cachedConfigClientId = null;
    return null;
  }
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  onCredential,
  onError,
  text = 'continue_with',
  disabled = false,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const errorRef = useRef(onError);
  errorRef.current = onError;

  const [clientId, setClientId] = useState<string | null>(ENV_CLIENT_ID || null);
  const [gisReady, setGisReady] = useState(false);

  const label =
    text === 'signup_with'
      ? 'Sign up with Google'
      : text === 'signin_with'
        ? 'Sign in with Google'
        : 'Continue with Google';

  useEffect(() => {
    let cancelled = false;
    resolveGoogleClientId().then((id) => {
      if (!cancelled && id) setClientId(id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const render = () => {
      if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
      const isDark = document.documentElement.classList.contains('dark');
      const width = Math.min(440, Math.max(260, containerRef.current.clientWidth || 380));
      containerRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) => {
          if (resp?.credential) {
            callbackRef.current(resp.credential);
          } else {
            errorRef.current?.('Google sign-in did not return a credential.');
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        type: 'standard',
        theme: isDark ? 'filled_black' : 'outline',
        size: 'large',
        text,
        shape: 'rectangular',
        logo_alignment: 'center',
        width,
      });
      setGisReady(true);
    };

    loadGisScript()
      .then(() => {
        if (!cancelled) render();
      })
      .catch(() => {
        if (!cancelled) setGisReady(false);
      });

    const observer = new MutationObserver(() => {
      if (window.google?.accounts?.id) render();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [clientId, text]);

  const handleFallbackClick = () => {
    if (!clientId) {
      errorRef.current?.(
        'Google Sign-In needs GOOGLE_CLIENT_ID configured in your backend environment (Render) and VITE_GOOGLE_CLIENT_ID in Vercel. Please sign in with email and password for now.'
      );
      return;
    }
    errorRef.current?.('Google Sign-In failed to load. Please check your connection or ad blocker.');
  };

  return (
    <div
      className={cn(
        'w-full min-h-[46px] flex flex-col justify-center',
        disabled && 'pointer-events-none opacity-60',
        className
      )}
    >
      {/* Official Google Identity Services button when configured & loaded */}
      {clientId && (
        <div
          ref={containerRef}
          className={cn('w-full flex justify-center', !gisReady && 'hidden')}
        />
      )}

      {/* Clean official-style Google button shown immediately / when Client ID is not yet added */}
      {(!clientId || !gisReady) && (
        <button
          type="button"
          onClick={handleFallbackClick}
          disabled={disabled}
          className="w-full h-[46px] rounded-xl border-[1.5px] border-input bg-background hover:bg-muted/50 text-foreground font-semibold text-sm flex items-center justify-center gap-3 transition-colors"
        >
          <GoogleGlyph />
          <span>{label}</span>
        </button>
      )}
    </div>
  );
};

const GoogleGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export default GoogleSignInButton;
