/**
 * ThemeToggle — cycles Light → Dark → System and shows the current state.
 * Designed to drop into the existing Navbar without layout changes.
 */

import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme, type Theme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';

const OPTIONS: { value: Theme; icon: React.ElementType; label: string }[] = [
  { value: 'light',  icon: Sun,     label: 'Light' },
  { value: 'dark',   icon: Moon,    label: 'Dark' },
  { value: 'system', icon: Monitor, label: 'System' },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const cycle = () => {
    const idx = OPTIONS.findIndex(o => o.value === theme);
    const next = OPTIONS[(idx + 1) % OPTIONS.length];
    setTheme(next.value);
  };

  const current = OPTIONS.find(o => o.value === theme) ?? OPTIONS[2];
  const Icon = current.icon;

  return (
    <button
      onClick={cycle}
      title={`Theme: ${current.label} — click to change`}
      className={cn(
        'relative p-2 rounded-full transition-all',
        'text-[#0B1F3A]/60 hover:bg-slate-100',
        'dark:text-slate-300 dark:hover:bg-slate-800',
      )}
      aria-label={`Current theme: ${current.label}. Click to toggle.`}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}
