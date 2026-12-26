import React from 'react';
import {
  Trophy,
  MapPin,
  Calendar,
  User,
  Users,
  Activity,
  ChevronRight,
  Trash2,
  Clock,
  Layers,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface TournamentCardData {
  id: string;
  _id?: string;
  slug?: string;
  name: string;
  organizer?: string;
  status?: string;
  city?: string;
  venue?: string;
  start_date?: string;
  startDate?: string;
  end_date?: string;
  reg_deadline?: string;
  format?: string;
  category?: string;
  max_participants?: number;
  participantCount?: number;
  matchCount?: number;
  completedMatchCount?: number;
  liveMatchCount?: number;
  courts?: number;
  bannerUrl?: string;
}

interface TournamentCardProps {
  tournament: TournamentCardData;
  canManage?: boolean;
  onView: () => void;
  onRegister?: () => void;
  onDelete?: () => void;
}

function getStatusDisplay(t: TournamentCardData): { label: string; className: string } {
  const status = (t.status || '').toLowerCase();
  if (status === 'registration_open') return { label: 'Registration Open', className: 'bg-green-600 text-white' };
  if (status === 'registration_closed') return { label: 'Registration Closed', className: 'bg-amber-600 text-white' };
  if (status === 'in_progress') return { label: 'Ongoing', className: 'bg-red-500 text-white' };
  if (status === 'draw_generated') return { label: 'Upcoming', className: 'bg-sky-500 text-white' };
  if (status === 'completed') return { label: 'Completed', className: 'bg-slate-600 text-white' };
  if (status === 'cancelled') return { label: 'Cancelled', className: 'bg-rose-700 text-white' };
  return { label: t.status?.replace(/_/g, ' ') || 'Open', className: 'bg-sky-500 text-white' };
}

export const TournamentCard: React.FC<TournamentCardProps> = React.memo(
  ({ tournament: t, canManage = false, onView, onRegister, onDelete }) => {
    const statusInfo = getStatusDisplay(t);
    const startDate = t.start_date || t.startDate;
    const endDate = t.end_date;
    const entries = t.participantCount ?? 0;
    const maxCap = t.max_participants && t.max_participants > 0 ? t.max_participants : 0;
    const regPct = maxCap > 0 ? Math.min(100, Math.round((entries / maxCap) * 100)) : 0;
    const totalMatches = t.matchCount ?? 0;
    const doneMatches = t.completedMatchCount ?? 0;
    const matchPct = totalMatches > 0 ? Math.min(100, Math.round((doneMatches / totalMatches) * 100)) : 0;
    const isOngoing = t.status === 'in_progress';
    const isCompleted = t.status === 'completed';
    const isRegOpen = t.status === 'registration_open';
    const location = [t.venue, t.city].filter(Boolean).join(', ');
    const formatLabel = t.format === 'round_robin' ? 'Round Robin' : t.format === 'knockout' ? 'Knockout' : t.format;
    const categoryLabel = t.category ? t.category.charAt(0).toUpperCase() + t.category.slice(1) : undefined;

    return (
      <article
        onClick={onView}
        className="app-card overflow-hidden flex flex-col justify-between cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all group h-full"
      >
        <div>
          {/* Branded top banner fallback (preserves SmashLive identity) */}
          <div className="relative h-20 bg-[#0B1F3A] overflow-hidden flex items-center justify-between px-5">
            {t.bannerUrl ? (
              <img src={t.bannerUrl} alt={t.name} className="absolute inset-0 h-full w-full object-cover opacity-50" />
            ) : (
              <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-sky-500/20 blur-xl pointer-events-none" />
            )}
            <div className="relative z-10 h-11 w-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sky-400 shrink-0">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="relative z-10 flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5">
                {canManage && (
                  <Badge className="h-6 px-2.5 border border-sky-400/40 bg-sky-500/20 text-sky-200 text-[10px] font-semibold rounded-full">
                    Your Tournament
                  </Badge>
                )}
                <Badge className={cn('h-6 px-3 border-none text-[10px] font-black uppercase tracking-wider rounded-full', statusInfo.className)}>
                  {isOngoing && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse mr-1.5" />}
                  {statusInfo.label}
                </Badge>
              </div>
              <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">
                ID: {String(t.id || t._id).slice(-6).toUpperCase()}
              </span>
            </div>
          </div>

          {/* Card Body */}
          <div className="p-5 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-foreground uppercase italic leading-snug line-clamp-2 group-hover:text-sky-500 transition-colors">
                {t.name}
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                  <span className="truncate max-w-[160px]">{t.organizer || 'Organizer'}</span>
                </span>
                {location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                    <span className="truncate max-w-[170px]">{location}</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
                {startDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                    {endDate && endDate !== startDate ? `${startDate} → ${endDate}` : startDate}
                  </span>
                )}
                {t.reg_deadline && isRegOpen && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    Reg by {t.reg_deadline}
                  </span>
                )}
              </div>
            </div>

            {/* Format / Category / Courts chips */}
            {(formatLabel || categoryLabel || t.courts) && (
              <div className="flex flex-wrap gap-1.5">
                {categoryLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-muted border border-border text-[11px] font-bold text-foreground uppercase">
                    {categoryLabel}
                  </span>
                )}
                {formatLabel && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-muted border border-border text-[11px] font-bold text-muted-foreground uppercase">
                    <Layers className="h-3 w-3 text-sky-500" />
                    {formatLabel}
                  </span>
                )}
                {t.courts && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-muted border border-border text-[11px] font-bold text-muted-foreground uppercase">
                    {t.courts} Courts
                  </span>
                )}
              </div>
            )}

            {/* Capacity & Progress bars */}
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-muted-foreground inline-flex items-center gap-1 uppercase tracking-wider">
                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                    Participants
                  </span>
                  <span className="text-foreground font-mono">
                    {maxCap > 0 ? `${entries} / ${maxCap}` : entries}
                  </span>
                </div>
                {maxCap > 0 && (
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        regPct >= 90 ? 'bg-amber-500' : 'bg-sky-500'
                      )}
                      style={{ width: `${regPct}%` }}
                    />
                  </div>
                )}
              </div>

              {totalMatches > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-muted-foreground inline-flex items-center gap-1 uppercase tracking-wider">
                      <Activity className="h-3.5 w-3.5 text-emerald-500" />
                      Matches
                    </span>
                    <span className="text-foreground font-mono">
                      {doneMatches} / {totalMatches} ({matchPct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${matchPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action footer */}
        <div
          className="px-5 pb-5 pt-3 border-t border-border flex items-center gap-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          {canManage ? (
            <>
              {onDelete && (
                <Button
                  size="icon"
                  variant="outline"
                  aria-label="Delete tournament"
                  onClick={onDelete}
                  className="h-10 w-10 rounded-xl border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              <Button
                onClick={onView}
                className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white text-xs font-black uppercase tracking-wider"
              >
                Manage Tournament <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </>
          ) : (
            <>
              {isRegOpen && onRegister && (
                <Button
                  onClick={onRegister}
                  className="flex-1 h-10 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-black uppercase tracking-wider gap-1.5"
                >
                  <Users className="h-3.5 w-3.5" /> Register Now
                </Button>
              )}
              <Button
                variant="outline"
                onClick={onView}
                className={cn(
                  'h-10 rounded-xl text-xs font-black uppercase tracking-wider',
                  isRegOpen && onRegister ? 'flex-1' : 'w-full'
                )}
              >
                {isOngoing ? 'View Live Results' : isCompleted ? 'View Results' : 'View Tournament'}
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </article>
    );
  }
);

TournamentCard.displayName = 'TournamentCard';
export default TournamentCard;
