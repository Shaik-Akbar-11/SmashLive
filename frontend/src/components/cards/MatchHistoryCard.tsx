import React from 'react';
import {
  Trophy,
  Calendar,
  MapPin,
  Share2,
  ChevronRight,
  ShieldCheck,
  Trash2,
  Zap,
  Clock,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface MatchHistoryCardProps {
  match: any;
  onView: () => void;
  onShare?: () => void;
  /** ONLY pass true when authoritative ownership + lifecycle eligibility checks pass. Never shown for completed/verified/disputed/live/tournament matches. */
  canDelete?: boolean;
  onDelete?: () => void;
}

function extractSide(players: any, side: 'A' | 'B'): { label: string; initials: string } {
  const names: string[] = [];
  if (side === 'A') {
    if (Array.isArray(players?.sideA) && players.sideA.length > 0) {
      players.sideA.forEach((p: any) => p?.name && names.push(String(p.name)));
    } else if (players?.p1?.name) {
      names.push(String(players.p1.name));
    }
  } else {
    if (Array.isArray(players?.sideB) && players.sideB.length > 0) {
      players.sideB.forEach((p: any) => p?.name && names.push(String(p.name)));
    } else if (players?.p2?.name) {
      names.push(String(players.p2.name));
    }
  }
  const label = names.length > 0 ? names.join(' / ') : side === 'A' ? 'Side A' : 'Side B';
  const initials = (names[0] || side)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  return { label, initials: initials || side };
}

function statusMeta(status?: string): { label: string; className: string } {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'verified') return { label: 'Completed', className: 'bg-slate-700 text-white' };
  if (s === 'live') return { label: 'Live', className: 'bg-red-500 text-white' };
  if (s === 'walkover') return { label: 'Walkover', className: 'bg-amber-600 text-white' };
  if (s === 'retired') return { label: 'Retired', className: 'bg-amber-600 text-white' };
  if (s === 'disputed') return { label: 'Disputed', className: 'bg-rose-600 text-white' };
  if (s === 'cancelled') return { label: 'Cancelled', className: 'bg-muted text-muted-foreground' };
  if (s === 'abandoned') return { label: 'Abandoned', className: 'bg-muted text-muted-foreground' };
  if (s === 'result_pending') return { label: 'Pending Review', className: 'bg-amber-500/20 text-amber-700 dark:text-amber-300' };
  if (s === 'draft') return { label: 'Draft', className: 'bg-muted text-muted-foreground' };
  return { label: 'Scheduled', className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
}

/**
 * Standardized Match History / Result Card used across Match History, My Circuits,
 * Completed Matches, and Tournament Results.
 * Destructive Delete button is strictly hidden for completed, verified, disputed,
 * live, tournament, and non-creator matches.
 */
export const MatchHistoryCard: React.FC<MatchHistoryCardProps> = React.memo(
  ({ match, onView, onShare, canDelete = false, onDelete }) => {
    const sideA = extractSide(match?.players, 'A');
    const sideB = extractSide(match?.players, 'B');
    const status = statusMeta(match?.status);
    const setsWon: [number, number] = Array.isArray(match?.sets_won) ? [match.sets_won[0] ?? 0, match.sets_won[1] ?? 0] : [0, 0];
    const currentScore: [number, number] = Array.isArray(match?.current_score) ? [match.current_score[0] ?? 0, match.current_score[1] ?? 0] : [0, 0];
    const gameScores: any[] = Array.isArray(match?.game_scores) ? match.game_scores : [];
    const winner = match?.winner === 1 ? 1 : match?.winner === 2 ? 2 : null;
    const isVerified = match?.verificationStatus === 'verified' || match?.status === 'verified';
    const isCompletedLike = ['completed', 'verified', 'walkover', 'retired', 'result_pending', 'disputed'].includes(
      String(match?.status || '').toLowerCase()
    );
    const venue = match?.venue || match?.city || match?.toss?.venue || match?.toss?.city || '';
    const dateIso = match?.completedAt || match?.scheduledAt || match?.updatedAt || match?.createdAt;
    const dateLabel = dateIso
      ? new Date(dateIso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';
    const timeLabel = match?.scheduledAt
      ? new Date(match.scheduledAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      : '';
    const categoryLabel = [
      match?.category ? String(match.category).charAt(0).toUpperCase() + String(match.category).slice(1) : '',
      match?.match_type ? String(match.match_type).charAt(0).toUpperCase() + String(match.match_type).slice(1) : '',
    ]
      .filter(Boolean)
      .join(' · ');

    // Double-lock UI: never display Delete on completed/verified/disputed/live/tournament matches
    const showDelete =
      canDelete &&
      Boolean(onDelete) &&
      !match?.tournamentId &&
      (match?.status === 'draft' || match?.status === 'scheduled');

    return (
      <article
        onClick={onView}
        className="app-card p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all h-full group"
      >
        <div className="space-y-3.5">
          {/* Header: status + classification + optional verified indicator */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <Badge className={cn('border-none text-[10px] font-semibold px-2.5 h-6 shrink-0', status.className)}>
                {match?.status === 'live' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse mr-1.5" />
                )}
                {status.label}
              </Badge>
              {isVerified && (
                <Badge className="border-none bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold px-2 h-6 gap-1 shrink-0">
                  <ShieldCheck className="h-3 w-3" /> Verified
                </Badge>
              )}
              {categoryLabel && (
                <span className="text-[11px] font-medium text-muted-foreground truncate">
                  {categoryLabel}
                </span>
              )}
            </div>
            {showDelete && (
              <Button
                type="button"
                size="icon"
                variant="outline"
                aria-label="Delete uncommitted match"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
                className="h-8 w-8 rounded-lg border-rose-500/30 text-rose-500 hover:bg-rose-500/10 shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          {/* Match / Tournament name */}
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 truncate">
              {match?.name || 'Badminton Match'}
            </p>
            {match?.round && (
              <p className="text-[11px] text-muted-foreground truncate">{match.round}</p>
            )}
          </div>

          {/* Main Score Section */}
          <div className="rounded-xl bg-muted/40 border border-border p-3.5 space-y-2.5">
            {/* Side A */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0',
                    winner === 1 ? 'bg-amber-500 text-white' : 'bg-[#0B1F3A] text-sky-400'
                  )}
                >
                  {sideA.initials}
                </div>
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-semibold truncate',
                      winner === 1 ? 'text-foreground font-bold' : winner === 2 ? 'text-muted-foreground' : 'text-foreground'
                    )}
                  >
                    {sideA.label}
                  </span>
                  {winner === 1 && <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                </div>
              </div>
              {isCompletedLike || match?.status === 'live' ? (
                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                  <span className={cn('text-lg font-bold', winner === 1 ? 'text-foreground' : 'text-muted-foreground')}>
                    {gameScores.length > 0 && isCompletedLike ? setsWon[0] : currentScore[0]}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="h-px bg-border" />

            {/* Side B */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={cn(
                    'h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0',
                    winner === 2 ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-[#0B1F3A] dark:text-slate-100'
                  )}
                >
                  {sideB.initials}
                </div>
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-sm font-semibold truncate',
                      winner === 2 ? 'text-foreground font-bold' : winner === 1 ? 'text-muted-foreground' : 'text-foreground'
                    )}
                  >
                    {sideB.label}
                  </span>
                  {winner === 2 && <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                </div>
              </div>
              {isCompletedLike || match?.status === 'live' ? (
                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                  <span className={cn('text-lg font-bold', winner === 2 ? 'text-foreground' : 'text-muted-foreground')}>
                    {gameScores.length > 0 && isCompletedLike ? setsWon[1] : currentScore[1]}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* Individual game scores */}
          {gameScores.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {gameScores.map((g: any, idx: number) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-md bg-muted border border-border font-mono text-[11px] font-semibold text-foreground tabular-nums"
                >
                  G{idx + 1}: {g.scoreA}–{g.scoreB}
                </span>
              ))}
            </div>
          )}

          {/* Match meta */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {dateLabel && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                {dateLabel}
              </span>
            )}
            {timeLabel && !isCompletedLike && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                {timeLabel}
              </span>
            )}
            {venue && (
              <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                <span className="truncate">{venue}</span>
              </span>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div
          className="flex items-center gap-2 pt-3 border-t border-border"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            onClick={onView}
            className="flex-1 h-9 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold"
          >
            {isCompletedLike ? 'View Result' : match?.status === 'live' ? 'Watch Live' : 'View Match'}
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
          {onShare && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Share match"
              onClick={onShare}
              className="h-9 w-9 rounded-xl shrink-0"
            >
              <Share2 className="h-3.5 w-3.5 text-sky-500" />
            </Button>
          )}
        </div>
      </article>
    );
  }
);

MatchHistoryCard.displayName = 'MatchHistoryCard';
export default MatchHistoryCard;
