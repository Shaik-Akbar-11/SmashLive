import React from 'react';
import {
  Play,
  Calendar,
  Clock,
  MapPin,
  Trash2,
  Loader2,
  Share2,
  Trophy,
  Zap,
  WifiOff,
  Radio,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type MatchCardVariant = 'live' | 'scheduled' | 'completed';

export interface MatchCardProps {
  match: any;
  variant: MatchCardVariant;
  canScore?: boolean;
  canDelete?: boolean;
  isOwner?: boolean;
  isDeleting?: boolean;
  isStarting?: boolean;
  isEligible?: boolean;
  disconnected?: boolean;
  lastSyncedAt?: Date | null;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
  onDelete?: (e: React.MouseEvent) => void;
  onShare?: (e: React.MouseEvent) => void;
}

function getSideNames(players: any, side: 'A' | 'B'): { label: string; initials: string } {
  const list: string[] = [];
  if (side === 'A') {
    if (Array.isArray(players?.sideA) && players.sideA.length > 0) {
      players.sideA.forEach((p: any) => p?.name && list.push(p.name));
    } else if (players?.p1?.name) {
      list.push(players.p1.name);
    }
  } else {
    if (Array.isArray(players?.sideB) && players.sideB.length > 0) {
      players.sideB.forEach((p: any) => p?.name && list.push(p.name));
    } else if (players?.p2?.name) {
      list.push(players.p2.name);
    }
  }
  const label = list.length > 0 ? list.join(' / ') : side === 'A' ? 'Side A' : 'Side B';
  const initials = (list[0] || (side === 'A' ? 'A' : 'B'))
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return { label, initials: initials || side };
}

function formatDuration(startedAt?: string, completedAt?: string): string | null {
  if (!startedAt || !completedAt) return null;
  const mins = Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins <= 0 || mins > 300) return null;
  return `${mins} min`;
}

export const MatchCard: React.FC<MatchCardProps> = React.memo(
  ({
    match,
    variant,
    canScore = false,
    canDelete = false,
    isOwner = false,
    isDeleting = false,
    isStarting = false,
    isEligible = false,
    disconnected = false,
    lastSyncedAt,
    onPrimaryAction,
    onSecondaryAction,
    onDelete,
    onShare,
  }) => {
    const sideA = getSideNames(match?.players, 'A');
    const sideB = getSideNames(match?.players, 'B');
    const score = Array.isArray(match?.current_score) ? match.current_score : [0, 0];
    const setsWon = Array.isArray(match?.sets_won) ? match.sets_won : [0, 0];
    const gameScores: any[] = Array.isArray(match?.game_scores) ? match.game_scores : [];
    const currentGame = match?.current_game || 1;
    const serving = match?.serving === 2 ? 2 : 1;
    const venue = match?.venue || match?.toss?.venue || match?.toss?.city;
    const categoryLabel = [match?.match_type || 'singles', match?.category].filter(Boolean).join(' · ');
    const eventLabel = match?.name || (match?.tournamentId ? 'Tournament Match' : 'Casual Match');
    const duration = variant === 'completed' ? formatDuration(match?.startedAt, match?.completedAt) : null;
    const winnerSide = match?.winner === 1 ? 1 : match?.winner === 2 ? 2 : null;

    const scheduledText = match?.scheduledAt
      ? new Date(match.scheduledAt).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Time TBD';

    return (
      <article
        onClick={onPrimaryAction}
        className="app-card p-4 sm:p-5 flex flex-col gap-3.5 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all h-full group"
      >
        <div className="flex-1 flex flex-col gap-3">
          {/* Header row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {variant === 'live' && (
                <Badge className="bg-red-500 text-white border-none text-[10px] font-black uppercase px-2.5 h-6 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse mr-1.5" />
                  LIVE
                </Badge>
              )}
              {variant === 'scheduled' && (
                <>
                  <Badge className="bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-none text-[10px] font-black uppercase px-2.5 h-6 shrink-0">
                    Scheduled
                  </Badge>
                  {isEligible && (
                    <Badge className="bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-none text-[10px] font-black uppercase px-2 h-6 shrink-0">
                      Ready
                    </Badge>
                  )}
                </>
              )}
              {variant === 'completed' && (
                <Badge className="bg-slate-700 text-white border-none text-[10px] font-black uppercase px-2.5 h-6 shrink-0">
                  {match?.outcome && match.outcome !== 'normal' ? match.outcome : 'Completed'}
                </Badge>
              )}
              {isOwner && (
                <Badge className="bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20 text-[10px] font-bold px-2 h-6 shrink-0">
                  Your Match
                </Badge>
              )}
              <span className="text-[11px] font-bold text-muted-foreground uppercase truncate">
                {categoryLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              {variant === 'live' && disconnected && (
                <span title="Reconnecting — score may be outdated" className="text-amber-500 p-1">
                  <WifiOff className="h-4 w-4" />
                </span>
              )}
              {variant === 'live' && !disconnected && (
                <Radio className="h-4 w-4 text-red-500 animate-pulse" />
              )}
              {canDelete && onDelete && (
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Delete match"
                  onClick={onDelete}
                  disabled={isDeleting}
                  className="h-8 w-8 rounded-lg border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                >
                  {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                </Button>
              )}
            </div>
          </div>

          {/* Event title */}
          <p className="text-xs font-black text-sky-600 dark:text-sky-400 uppercase tracking-wider truncate">
            {eventLabel}
          </p>

          {/* Players & Scoreboard */}
          <div className="rounded-2xl bg-muted/50 border border-border p-3.5 space-y-2.5">
            {/* Side A */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center text-xs font-black shrink-0',
                    winnerSide === 1
                      ? 'bg-amber-500 text-white'
                      : 'bg-[#0B1F3A] text-sky-400'
                  )}
                >
                  {sideA.initials}
                </div>
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-black uppercase truncate',
                      winnerSide === 1 ? 'text-foreground' : winnerSide === 2 ? 'text-muted-foreground' : 'text-foreground'
                    )}
                  >
                    {sideA.label}
                  </span>
                  {variant === 'live' && serving === 1 && (
                    <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" title="Serving" />
                  )}
                  {variant === 'completed' && winnerSide === 1 && (
                    <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  )}
                </div>
              </div>

              {variant !== 'scheduled' && (
                <div className="flex items-center gap-2 shrink-0 font-mono">
                  <span className="text-xs font-black text-muted-foreground">{setsWon[0]}</span>
                  <span className="text-xl font-black text-foreground min-w-[28px] text-right">
                    {variant === 'live'
                      ? score[0]
                      : gameScores.length > 0
                      ? gameScores[gameScores.length - 1].scoreA
                      : score[0]}
                  </span>
                </div>
              )}
            </div>

            <div className="h-px bg-border" />

            {/* Side B */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center text-xs font-black shrink-0',
                    winnerSide === 2
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-[#0B1F3A] dark:text-slate-100'
                  )}
                >
                  {sideB.initials}
                </div>
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-black uppercase truncate',
                      winnerSide === 2 ? 'text-foreground' : winnerSide === 1 ? 'text-muted-foreground' : 'text-foreground'
                    )}
                  >
                    {sideB.label}
                  </span>
                  {variant === 'live' && serving === 2 && (
                    <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0" title="Serving" />
                  )}
                  {variant === 'completed' && winnerSide === 2 && (
                    <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  )}
                </div>
              </div>

              {variant !== 'scheduled' && (
                <div className="flex items-center gap-2 shrink-0 font-mono">
                  <span className="text-xs font-black text-muted-foreground">{setsWon[1]}</span>
                  <span className="text-xl font-black text-foreground min-w-[28px] text-right">
                    {variant === 'live'
                      ? score[1]
                      : gameScores.length > 0
                      ? gameScores[gameScores.length - 1].scoreB
                      : score[1]}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Previous / Individual game scores */}
          {gameScores.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {gameScores.map((g: any, idx: number) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-lg bg-muted border border-border font-mono text-[11px] font-black text-foreground"
                >
                  G{idx + 1}: {g.scoreA}–{g.scoreB}
                </span>
              ))}
              {variant === 'live' && (
                <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase ml-1">
                  Game {currentGame}
                </span>
              )}
            </div>
          )}

          {/* Meta row — min height reserves uniform slot so cards align across every row */}
          <div className="mt-auto min-h-[20px] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
            {variant === 'scheduled' && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-sky-500" />
                {scheduledText}
              </span>
            )}
            {match?.court && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-sky-500" />
                Court {match.court}
              </span>
            )}
            {venue && (
              <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span className="truncate">{venue}</span>
              </span>
            )}
            {duration && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-emerald-500" />
                {duration}
              </span>
            )}
            {variant === 'live' && lastSyncedAt && (
              <span className="ml-auto text-[10px] font-bold text-muted-foreground">
                {disconnected ? 'Outdated' : `Synced ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
              </span>
            )}
          </div>
        </div>

        {/* Action footer */}
        <div
          className="mt-auto flex items-center gap-2 pt-3 border-t border-border"
          onClick={(e) => e.stopPropagation()}
        >
          {variant === 'live' && (
            <>
              <Button
                onClick={onPrimaryAction}
                className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider gap-1.5"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> View Live
              </Button>
              {canScore && onSecondaryAction && (
                <Button
                  variant="outline"
                  onClick={onSecondaryAction}
                  className="h-10 px-3.5 rounded-xl text-xs font-black uppercase tracking-wider gap-1.5"
                >
                  <Zap className="h-3.5 w-3.5 text-sky-500" /> Score
                </Button>
              )}
            </>
          )}

          {variant === 'scheduled' && (
            <>
              <Button
                variant="outline"
                onClick={onPrimaryAction}
                className="flex-1 h-10 rounded-xl text-xs font-black uppercase tracking-wider"
              >
                View Match
              </Button>
              {canScore && onSecondaryAction && (
                <Button
                  onClick={onSecondaryAction}
                  disabled={isStarting}
                  className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider gap-1.5"
                >
                  {isStarting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  {isEligible ? 'Start Now' : 'Start Early'}
                </Button>
              )}
            </>
          )}

          {variant === 'completed' && (
            <>
              <Button
                onClick={onPrimaryAction}
                className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider"
              >
                View Scorecard
              </Button>
              {onShare && (
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Share match result"
                  onClick={onShare}
                  className="h-10 w-10 rounded-xl shrink-0"
                >
                  <Share2 className="h-4 w-4 text-sky-500" />
                </Button>
              )}
            </>
          )}
        </div>
      </article>
    );
  }
);

MatchCard.displayName = 'MatchCard';
export default MatchCard;
