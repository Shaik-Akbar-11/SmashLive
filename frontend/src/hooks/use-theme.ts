/**
 * Theme hook — light / dark / system.
 * Persists choice in localStorage under 'smash_theme'.
 * Applies/removes the 'dark' class on <html> so Tailwind dark: variants work.
 */

import { useState, useEffect, useCallback } from 'react';

export type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'smash_theme';

function getSystemDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const shouldBeDark = theme === 'dark' || (theme === 'system' && getSystemDark());
  if (shouldBeDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

// Apply theme before first paint (called from main.tsx inline script equivalent)
export function applyStoredTheme() {
  const stored = (localStorage.getItem(STORAGE_KEY) as Theme) ?? 'system';
  applyTheme(stored);
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
    return stored ?? 'system';
  });

  // Apply immediately on mount and whenever theme state changes
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Track system preference changes when theme === 'system'
  useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    localStorage.setItem(STORAGE_KEY, next);
    setThemeState(next);
  }, []);

  const isDark = theme === 'dark' || (theme === 'system' && getSystemDark());

  return { theme, setTheme, isDark };
}
