import React from 'react';
import { MapPin, Trophy, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PlayerCardProps {
  id: string;
  name: string;
  smashId?: string;
  avatar?: string;
  state?: string;
  district?: string;
  rankingPoints?: number;
  matchesPlayed?: number;
  rank?: number;
  onClick?: () => void;
  action?: React.ReactNode;
  className?: string;
}

function getInitials(name: string): string {
  const parts = (name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Unified horizontal SmashLive player card:
 * Leading avatar → Primary info → Supporting metadata → Rank/points or action.
 */
export const PlayerCard: React.FC<PlayerCardProps> = ({
  name,
  smashId,
  avatar,
  state,
  district,
  rankingPoints,
  matchesPlayed,
  rank,
  onClick,
  action,
  className,
}) => {
  const location = [district, state].filter(Boolean).join(', ');

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className={cn(
        'rounded-2xl border border-border bg-card p-4 flex items-center gap-3.5 transition-colors',
        onClick && 'cursor-pointer hover:border-sky-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
        className
      )}
    >
      {typeof rank === 'number' && (
        <span className="w-7 text-center text-xs font-extrabold text-muted-foreground tabular-nums shrink-0">
          #{rank}
        </span>
      )}

      <div className="h-11 w-11 rounded-full bg-[#0B1F3A] dark:bg-sky-500/20 text-white dark:text-sky-300 border border-border flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
        {avatar ? (
          <img src={avatar} alt={name} className="h-full w-full object-cover" />
        ) : (
          getInitials(name)
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-sm font-bold text-foreground truncate">{name}</p>
          {smashId && (
            <span className="text-[10px] font-mono font-semibold text-muted-foreground bg-muted px-1.5 py-0.5 rounded shrink-0">
              {smashId}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {location && (
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0" /> {location}
            </span>
          )}
          {typeof matchesPlayed === 'number' && (
            <span className="tabular-nums">{matchesPlayed} matches</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {typeof rankingPoints === 'number' && (
          <div className="text-right">
            <p className="text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums leading-none inline-flex items-center gap-1">
              <Trophy className="h-3.5 w-3.5 text-amber-500" /> {rankingPoints}
            </p>
            <p className="text-[10px] font-semibold text-muted-foreground mt-0.5">pts</p>
          </div>
        )}
        {action ?? (onClick && <ChevronRight className="h-4 w-4 text-muted-foreground" />)}
      </div>
    </div>
  );
};

export default PlayerCard;
