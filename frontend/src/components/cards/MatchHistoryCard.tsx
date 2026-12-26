import React from 'react';
import { Link } from 'react-router-dom';
import {
  Trophy,
  Calendar,
  MapPin,
  Share2,
  ChevronRight,
  ShieldCheck,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface MatchHistoryCardProps {
  match: any;
  /** When provided and present on either team, orients the viewer's team on the LEFT and shows Victory/Defeat. */
  viewerUserId?: string | null;
  onView: () => void;
  onShare?: () => void;
  /** ONLY pass true when authoritative ownership + lifecycle eligibility checks pass. Never shown for completed/verified/disputed/live/tournament matches. */
  canDelete?: boolean;
  onDelete?: () => void;
}

interface SideMember {
  id: string;
  name: string;
  avatar: string;
  initials: string;
}

interface SideInfo {
  members: SideMember[];
  label: string;
  containsViewer: boolean;
}

function toInitials(name: string): string {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'P';
}

function extractSide(players: any, side: 'A' | 'B', viewerUserId?: string | null): SideInfo {
  const rawList: any[] = [];
  if (side === 'A') {
    if (Array.isArray(players?.sideA) && players.sideA.length > 0) {
      rawList.push(...players.sideA);
    } else if (players?.p1) {
      rawList.push(players.p1);
    }
  } else {
    if (Array.isArray(players?.sideB) && players.sideB.length > 0) {
      rawList.push(...players.sideB);
    } else if (players?.p2) {
      rawList.push(players.p2);
    }
  }

  const members: SideMember[] = rawList
    .filter((p) => p && (p.name || p._id || p.id))
    .map((p) => {
      const id = String(p._id || p.id || '');
      const name = String(p.name || (side === 'A' ? 'Side A' : 'Side B'));
      return {
        id,
        name,
        avatar: p.avatar || p.image || '',
        initials: toInitials(name),
      };
    });

  const label = members.length > 0 ? members.map((m) => m.name).join(' / ') : side === 'A' ? 'Side A' : 'Side B';
  const containsViewer = Boolean(
    viewerUserId && members.some((m) => m.id && String(m.id) === String(viewerUserId))
  );
  return { members, label, containsViewer };
}

function formatDuration(startedAt?: string, completedAt?: string): string | null {
  if (!startedAt || !completedAt) return null;
  const mins = Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 1 || mins > 600) return null;
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function outcomeStatusMeta(status?: string): { label: string; className: string } {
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

const SideAvatars: React.FC<{ members: SideMember[]; isWinner: boolean; align: 'left' | 'right' }> = ({
  members,
  isWinner,
  align,
}) => {
  const list = members.length > 0 ? members.slice(0, 2) : [{ id: '', name: 'P', avatar: '', initials: 'P' }];
  return (
    <div className={cn('flex -space-x-1.5 shrink-0', align === 'right' && 'justify-end')}>
      {list.map((m, idx) =>
        m.avatar ? (
          <img
            key={`${m.id}-${idx}`}
            src={m.avatar}
            alt={m.name}
            className={cn(
              'h-8 w-8 rounded-full object-cover ring-2 ring-background',
              isWinner && 'ring-amber-400'
            )}
          />
        ) : (
          <span
            key={`${m.id}-${idx}`}
            className={cn(
              'h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-bold ring-2 ring-background',
              isWinner
                ? 'bg-amber-500 text-white'
                : align === 'left'
                  ? 'bg-[#0B1F3A] text-sky-400'
                  : 'bg-slate-200 dark:bg-slate-700 text-[#0B1F3A] dark:text-slate-100'
            )}
          >
            {m.initials}
          </span>
        )
      )}
    </div>
  );
};

/**
 * Standardized Match Result Card used across Match History, My Circuits,
 * Completed Matches, and Tournament Results.
 * - Orients the current user's side on the LEFT (presentation-only) when `viewerUserId` participated.
 * - Never shows Victory/Defeat when viewer did not participate (organizer/public view).
 * - Never displays Delete on completed, verified, disputed, live, or tournament matches.
 */
export const MatchHistoryCard: React.FC<MatchHistoryCardProps> = React.memo(
  ({ match, viewerUserId, onView, onShare, canDelete = false, onDelete }) => {
    const rawSideA = extractSide(match?.players, 'A', viewerUserId);
    const rawSideB = extractSide(match?.players, 'B', viewerUserId);

    // Presentation-only orientation flip when viewer originally played on Side B
    const flip = Boolean(viewerUserId && !rawSideA.containsViewer && rawSideB.containsViewer);
    const leftSide = flip ? rawSideB : rawSideA;
    const rightSide = flip ? rawSideA : rawSideB;
    const viewerParticipated = rawSideA.containsViewer || rawSideB.containsViewer;

    const rawSets: [number, number] = Array.isArray(match?.sets_won)
      ? [Number(match.sets_won[0] ?? 0), Number(match.sets_won[1] ?? 0)]
      : [0, 0];
    const rawCurr: [number, number] = Array.isArray(match?.current_score)
      ? [Number(match.current_score[0] ?? 0), Number(match.current_score[1] ?? 0)]
      : [0, 0];
    const setsWon: [number, number] = flip ? [rawSets[1], rawSets[0]] : rawSets;
    const currentScore: [number, number] = flip ? [rawCurr[1], rawCurr[0]] : rawCurr;

    const rawGameScores: any[] = Array.isArray(match?.game_scores) ? match.game_scores : [];
    const gameScores = rawGameScores.map((g) => ({
      left: flip ? Number(g.scoreB ?? 0) : Number(g.scoreA ?? 0),
      right: flip ? Number(g.scoreA ?? 0) : Number(g.scoreB ?? 0),
    }));

    const rawWinner = match?.winner === 1 ? 1 : match?.winner === 2 ? 2 : null;
    const winnerSide: 1 | 2 | null =
      rawWinner === null ? null : flip ? (rawWinner === 1 ? 2 : 1) : rawWinner;

    const statusStr = String(match?.status || '').toLowerCase();
    const status = outcomeStatusMeta(statusStr);
    const isCompletedLike = ['completed', 'verified', 'walkover', 'retired', 'result_pending', 'disputed'].includes(statusStr);
    const isNormalOutcome = ['completed', 'verified', 'walkover', 'retired'].includes(statusStr);
    const isVerified = match?.verificationStatus === 'verified' || statusStr === 'verified';
    const isWalkover = statusStr === 'walkover';

    // Determine personal Victory / Defeat only for participating viewers on authoritative outcomes
    const personalResult: 'win' | 'loss' | null =
      viewerParticipated && isNormalOutcome && winnerSide !== null
        ? winnerSide === 1
          ? 'win'
          : 'loss'
        : null;

    const categoryText = match?.category
      ? String(match.category).charAt(0).toUpperCase() + String(match.category).slice(1)
      : 'Friendly';
    const typeText = match?.match_type === 'mixed'
      ? 'Mixed Doubles'
      : match?.match_type === 'doubles'
        ? 'Doubles'
        : 'Singles';

    const dateIso = match?.completedAt || match?.scheduledAt || match?.updatedAt || match?.createdAt;
    const dateLabel = dateIso
      ? new Date(dateIso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';
    const venue = match?.venue || match?.city || match?.toss?.venue || match?.toss?.city || '';
    const duration = isCompletedLike ? formatDuration(match?.startedAt, match?.completedAt) : null;

    const headlineLeft = gameScores.length > 0 && isCompletedLike ? setsWon[0] : currentScore[0];
    const headlineRight = gameScores.length > 0 && isCompletedLike ? setsWon[1] : currentScore[1];
    const scoreCaption = isCompletedLike
      ? gameScores.length > 0
        ? 'Games Won'
        : 'Final Score'
      : statusStr === 'live'
        ? 'Live Score'
        : '';

    // Double-lock UI: never display Delete on completed/verified/disputed/live/tournament matches
    const showDelete =
      canDelete &&
      Boolean(onDelete) &&
      !match?.tournamentId &&
      (statusStr === 'draft' || statusStr === 'scheduled');

    return (
      <article
        onClick={onView}
        className="app-card p-5 flex flex-col gap-3.5 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all h-full group"
      >
        {/* 1. Header: Result (Victory/Defeat or Status) + Classification + Type */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {personalResult === 'win' ? (
              <Badge className="border-none bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold px-2.5 h-6 gap-1 shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5" /> Victory
              </Badge>
            ) : personalResult === 'loss' ? (
              <Badge className="border-none bg-rose-600/15 text-rose-700 dark:text-rose-300 text-[11px] font-semibold px-2.5 h-6 gap-1 shrink-0">
                <XCircle className="h-3.5 w-3.5" /> Defeat
              </Badge>
            ) : (
              <Badge className={cn('border-none text-[11px] font-semibold px-2.5 h-6 shrink-0', status.className)}>
                {statusStr === 'live' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse mr-1.5" />
                )}
                {statusStr === 'disputed' && <AlertTriangle className="h-3 w-3 mr-1" />}
                {status.label}
              </Badge>
            )}
            {isVerified && (
              <Badge className="border-none bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium px-2 h-6 gap-1 shrink-0">
                <ShieldCheck className="h-3 w-3" /> Verified
              </Badge>
            )}
            <span className="text-[11px] font-medium text-muted-foreground truncate">
              {categoryText} · {typeText}
            </span>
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

        {/* 2. Event source: Tournament (+ round) or Individual Match */}
        <div className="min-w-0">
          {match?.tournamentId ? (
            <Link
              to={`/tournament/${match.tournamentId}`}
              onClick={(e) => e.stopPropagation()}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline truncate block"
            >
              {match.name || 'Tournament Match'}
              {match.round ? ` · ${match.round}` : ''}
            </Link>
          ) : (
            <p className="text-xs font-medium text-muted-foreground truncate">
              {match?.name && match.name !== 'Friendly Match' ? match.name : `Individual Match · ${categoryText}`}
            </p>
          )}
        </div>

        {/* 3. Main Result Section: Left Team — Central Prominent Score — Right Team */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-3 border-y border-border/70">
          {/* Left side (viewer's team in personal history) */}
          <div className="flex flex-col items-start gap-1.5 min-w-0">
            <SideAvatars members={leftSide.members} isWinner={winnerSide === 1} align="left" />
            <div className="min-w-0 w-full">
              <p
                className={cn(
                  'text-sm leading-tight truncate flex items-center gap-1',
                  winnerSide === 1 ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
                )}
                title={leftSide.label}
              >
                <span className="truncate">{leftSide.label}</span>
                {winnerSide === 1 && <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
              </p>
              {leftSide.containsViewer && (
                <p className="text-[10px] font-medium text-sky-600 dark:text-sky-400">Your Side</p>
              )}
            </div>
          </div>

          {/* Center prominent score */}
          <div className="text-center shrink-0 px-1">
            {isWalkover ? (
              <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide">
                Walkover
              </p>
            ) : isCompletedLike || statusStr === 'live' ? (
              <>
                <p className="font-mono font-bold text-2xl sm:text-[26px] leading-none tabular-nums text-foreground">
                  <span className={winnerSide === 1 ? 'text-foreground' : winnerSide === 2 ? 'text-muted-foreground' : ''}>
                    {headlineLeft}
                  </span>
                  <span className="text-muted-foreground/60 mx-1">:</span>
                  <span className={winnerSide === 2 ? 'text-foreground' : winnerSide === 1 ? 'text-muted-foreground' : ''}>
                    {headlineRight}
                  </span>
                </p>
                {scoreCaption && (
                  <p className="text-[10px] font-medium text-muted-foreground mt-1">{scoreCaption}</p>
                )}
              </>
            ) : (
              <p className="text-xs font-semibold text-muted-foreground uppercase">vs</p>
            )}
          </div>

          {/* Right side (opponent) */}
          <div className="flex flex-col items-end gap-1.5 min-w-0 text-right">
            <SideAvatars members={rightSide.members} isWinner={winnerSide === 2} align="right" />
            <div className="min-w-0 w-full">
              <p
                className={cn(
                  'text-sm leading-tight truncate flex items-center justify-end gap-1',
                  winnerSide === 2 ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
                )}
                title={rightSide.label}
              >
                {winnerSide === 2 && <Trophy className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                <span className="truncate">{rightSide.label}</span>
              </p>
              {rightSide.containsViewer && (
                <p className="text-[10px] font-medium text-sky-600 dark:text-sky-400">Your Side</p>
              )}
            </div>
          </div>
        </div>

        {/* 4. Individual game scores strip (only games actually played) */}
        {!isWalkover && gameScores.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {gameScores.map((g, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded-md bg-muted font-mono text-[11px] tabular-nums"
              >
                <span className="text-muted-foreground mr-1">G{idx + 1}:</span>
                <span className={g.left > g.right ? 'font-bold text-foreground' : 'text-muted-foreground'}>
                  {g.left}
                </span>
                <span className="text-muted-foreground/60 mx-0.5">–</span>
                <span className={g.right > g.left ? 'font-bold text-foreground' : 'text-muted-foreground'}>
                  {g.right}
                </span>
              </span>
            ))}
          </div>
        )}

        {/* 5. Compact metadata */}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground min-h-[18px]">
          {dateLabel && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              {dateLabel}
            </span>
          )}
          {venue && (
            <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
              <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              <span className="truncate">{venue}</span>
            </span>
          )}
          {match?.court && (
            <span className="text-[11px]">Court {match.court}</span>
          )}
          {duration && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              {duration}
            </span>
          )}
        </div>

        {/* 6. Simple footer actions */}
        <div
          className="mt-auto flex items-center gap-2 pt-3 border-t border-border"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            onClick={onView}
            className="flex-1 h-9 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold"
          >
            {isCompletedLike ? 'View Result' : statusStr === 'live' ? 'Watch Live' : 'View Match'}
            <ChevronRight className="ml-1 h-3.5 w-3.5" />
          </Button>
          {onShare && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Share match result"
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
