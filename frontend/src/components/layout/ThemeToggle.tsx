/**
 * ThemeToggle — accessible dropdown selector for Light, Dark, and System Default themes.
 * Persists choice in localStorage ('smash_theme') and updates <html>.dark immediately.
 */

import React from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import { useTheme, type Theme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const OPTIONS: { value: Theme; icon: React.ElementType; label: string; desc: string }[] = [
  { value: 'light', icon: Sun, label: 'Light Mode', desc: 'Clean bright interface' },
  { value: 'dark', icon: Moon, label: 'Dark Mode', desc: 'Deep navy low-glare UI' },
  { value: 'system', icon: Monitor, label: 'System Default', desc: 'Matches your device' },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const Icon = current.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Theme: ${current.label}`}
          className={cn(
            'relative p-2 rounded-full transition-all outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
            'text-[#0B1F3A]/70 hover:bg-slate-100',
            'dark:text-slate-300 dark:hover:bg-slate-800'
          )}
          aria-label={`Current theme: ${current.label}. Click to select theme.`}
        >
          <Icon className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5 z-[120]">
        {OPTIONS.map((option) => {
          const active = theme === option.value;
          return (
            <DropdownMenuItem
              key={option.value}
              onClick={() => setTheme(option.value)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer',
                active && 'bg-muted'
              )}
            >
              <option.icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  active ? 'text-sky-500' : 'text-muted-foreground'
                )}
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-foreground leading-none">{option.label}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{option.desc}</p>
              </div>
              {active && <Check className="h-3.5 w-3.5 text-sky-500 shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
