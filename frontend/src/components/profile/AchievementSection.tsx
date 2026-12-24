import React, { useMemo, useState } from 'react';
import { Award, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BadgeItem {
  id: string;
  label: string;
  description: string;
  category?: 'attack' | 'defense' | 'consistency' | 'clutch' | 'career';
  emoji?: string;
  tier?: 'bronze' | 'silver' | 'gold' | null;
  unlocked?: boolean;
  value?: number;
  target?: number;
  nextTier?: 'bronze' | 'silver' | 'gold' | null;
  progress?: number;
  unit?: string;
  requirementText?: string;
}

const TIER_STYLES: Record<string, { label: string; pill: string; ring: string; bar: string }> = {
  gold: {
    label: 'Gold',
    pill: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-400/50',
    ring: 'border-amber-300 dark:border-amber-500/40 bg-amber-50/50 dark:bg-amber-500/5',
    bar: 'bg-amber-500',
  },
  silver: {
    label: 'Silver',
    pill: 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-500',
    ring: 'border-slate-300 dark:border-slate-500/50 bg-slate-50/60 dark:bg-slate-500/5',
    bar: 'bg-slate-500 dark:bg-slate-300',
  },
  bronze: {
    label: 'Bronze',
    pill: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-400/40',
    ring: 'border-orange-200 dark:border-orange-500/35 bg-orange-50/50 dark:bg-orange-500/5',
    bar: 'bg-orange-500',
  },
};

const FALLBACK_EMOJI: Record<string, string> = {
  winning_streak: '🔥',
  tournament_performer: '🏆',
  finalist: '🥈',
  elite_player: '👑',
  smasher: '⚡',
  defender: '🛡️',
  accumulator: '🧱',
  net_artist: '🎯',
  ace_server: '🚀',
  clutch_finisher: '🔥',
  comeback_king: '👑',
  dominator: '💪',
  iron_wall: '🪨',
};

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'attack', label: 'Attack' },
  { id: 'defense', label: 'Defense' },
  { id: 'consistency', label: 'Consistency' },
  { id: 'clutch', label: 'Clutch' },
  { id: 'career', label: 'Career' },
] as const;

interface AchievementSectionProps {
  badges?: BadgeItem[];
  catalog?: BadgeItem[];
}

const AchievementSection: React.FC<AchievementSectionProps> = ({ badges = [], catalog = [] }) => {
  const [category, setCategory] = useState<string>('all');

  const items = useMemo<BadgeItem[]>(() => {
    const source = catalog.length > 0 ? catalog : badges.map((b) => ({ ...b, unlocked: true }));
    if (category === 'all') return source;
    return source.filter((b) => (b.category || 'career') === category);
  }, [badges, catalog, category]);

  const unlockedCount = useMemo(
    () => (catalog.length > 0 ? catalog.filter((b) => b.unlocked).length : badges.length),
    [badges.length, catalog]
  );
  const totalCount = catalog.length > 0 ? catalog.length : badges.length;

  if (totalCount === 0) {
    return (
      <div className="py-24 text-center app-card border-2 border-dashed flex flex-col items-center justify-center gap-4">
        <Award className="h-12 w-12 text-muted-foreground/40" />
        <div className="space-y-1 px-4">
          <h3 className="text-xl font-black text-foreground uppercase italic">No Badges Yet</h3>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
            Play matches and tag Smashes, Net kills, Defenses &amp; Aces to unlock badges.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header summary */}
      <div className="app-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
            <Award className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-black text-muted-foreground uppercase tracking-wider">
              Performance Badges
            </p>
            <p className="text-lg font-black text-foreground">
              {unlockedCount} <span className="text-muted-foreground font-bold text-sm">/ {totalCount} Unlocked</span>
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all',
                category === c.id
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                  : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Badge cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {items.map((b) => {
          const isUnlocked = !!b.unlocked;
          const tierStyle = b.tier ? TIER_STYLES[b.tier] : null;
          const emoji = b.emoji || FALLBACK_EMOJI[b.id] || '🎖️';
          const progress = typeof b.progress === 'number' ? b.progress : isUnlocked ? 100 : 0;

          return (
            <div
              key={b.id}
              className={cn(
                'rounded-2xl border p-4 space-y-3 transition-all',
                isUnlocked && tierStyle
                  ? tierStyle.ring
                  : 'bg-card border-border opacity-85'
              )}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={cn(
                    'h-12 w-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 border',
                    isUnlocked
                      ? 'bg-background border-border shadow-sm'
                      : 'bg-muted border-border grayscale opacity-60'
                  )}
                >
                  {isUnlocked ? emoji : <Lock className="h-5 w-5 text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-black uppercase tracking-wide text-foreground truncate">
                      {b.label}
                    </p>
                    {isUnlocked && tierStyle ? (
                      <span
                        className={cn(
                          'shrink-0 px-2 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider',
                          tierStyle.pill
                        )}
                      >
                        {tierStyle.label}
                      </span>
                    ) : (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-[10px] font-black uppercase tracking-wider">
                        Locked
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-muted-foreground leading-snug">
                    {b.description}
                  </p>
                </div>
              </div>

              {/* Progress bar to next tier */}
              {typeof b.value === 'number' && typeof b.target === 'number' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-muted-foreground">
                      {b.nextTier
                        ? `Next: ${b.nextTier.toUpperCase()}`
                        : 'Max Tier Reached'}
                    </span>
                    <span className="text-foreground font-mono">
                      {b.value} / {b.target} {b.unit || ''}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        tierStyle ? tierStyle.bar : 'bg-sky-500'
                      )}
                      style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                    />
                  </div>
                  {!isUnlocked && b.requirementText && (
                    <p className="text-[11px] text-muted-foreground">{b.requirementText}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AchievementSection;
