import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AuthService, type UserProfile } from '@/services/auth.service';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  error: string | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  retrySession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Check whether there is a session hint; even without one, we verify gently when needed.
  const hasHint = useRef<boolean>(AuthService.isLoggedIn());
  const [status, setStatus] = useState<AuthStatus>(() =>
    AuthService.getToken() && AuthService.getCachedUser() ? 'authenticated' : 'initializing'
  );
  const [user, setUser] = useState<UserProfile | null>(() => AuthService.getCachedUser());
  const [error, setError] = useState<string | null>(null);

  const runRestore = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setStatus((prev) => (prev === 'authenticated' ? prev : 'initializing'));
      setError(null);
    }
    const result = await AuthService.restoreSession();
    if (result.status === 'authenticated') {
      setUser(result.user);
      setError(null);
      setStatus('authenticated');
      return;
    }
    if (result.status === 'unauthenticated') {
      // Only wipe local hint if we had one — avoids firing unnecessary broadcast logout storms for guests
      if (AuthService.isLoggedIn()) {
        AuthService.logout();
      }
      setUser(null);
      setError(null);
      setStatus('unauthenticated');
      return;
    }
    // Transient network / cold-start / 5xx error — preserve local hint and show retry state on protected pages
    setError(result.message);
    setStatus('error');
  }, []);

  // Single deduplicated bootstrap on mount (survives React 18 StrictMode via restoreSession() single-flight)
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (AuthService.getToken() && AuthService.getCachedUser()) {
        if (!active) return;
        setUser(AuthService.getCachedUser());
        setStatus('authenticated');
        return;
      }

      // If no localStorage hint exists, we still attempt ONE silent HttpOnly refresh
      // so users with a valid cookie after clearing site data or opening a fresh tab are restored!
      const result = await AuthService.restoreSession();
      if (!active) return;
      if (result.status === 'authenticated') {
        setUser(result.user);
        setError(null);
        setStatus('authenticated');
      } else if (result.status === 'unauthenticated') {
        if (AuthService.isLoggedIn()) {
          AuthService.logout();
        }
        setUser(null);
        setError(null);
        setStatus('unauthenticated');
      } else {
        // If the user had no session hint, don't trap public visitors in an error state
        if (!hasHint.current) {
          setStatus('unauthenticated');
        } else {
          setError(result.message);
          setStatus('error');
        }
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to AuthService updates (login, onboarding, refresh, logout, cross-tab BroadcastChannel)
  useEffect(() => {
    return AuthService.subscribe((event) => {
      if (event.type === 'session_updated') {
        if (event.user) setUser(event.user);
        setError(null);
        setStatus('authenticated');
      } else if (event.type === 'logout') {
        setUser(null);
        setError(null);
        setStatus('unauthenticated');
      }
    });
  }, []);

  // Automatically recover when network reconnects after a transient failure
  useEffect(() => {
    const onOnline = () => {
      if (status === 'error' && AuthService.isLoggedIn()) {
        void runRestore(false);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [status, runRestore]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      error,
      isAuthenticated: status === 'authenticated',
      isInitializing: status === 'initializing',
      retrySession: () => runRestore(false),
    }),
    [status, user, error, runRestore]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
