import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trophy, Zap, Activity, ChevronRight, Calendar, Users, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import SmashRating from '@/components/dashboard/SmashRating';
import GlobalSearch from '@/components/dashboard/GlobalSearch';
import { MatchCardSkeleton } from '@/components/ui/skeleton-cards';
import { cn } from '@/lib/utils';
import {
  type CourtViewProps,
  getMatchLink,
  getMatchLocation,
  getMatchPlayers,
} from '@/features/dashboard/court.types';

const QUICK_ACTIONS = [
  { label: 'Schedule', icon: Calendar, path: '/my-circuits', color: 'text-sky-600', bg: 'bg-sky-50' },
  { label: 'Matches', icon: Zap, path: '/smashed', color: 'text-indigo-600', bg: 'bg-indigo-50' },
  { label: 'Tourney', icon: Trophy, path: '/tournaments', color: 'text-amber-600', bg: 'bg-amber-50' },
  { label: 'Players', icon: Users, path: '/players', color: 'text-emerald-600', bg: 'bg-emerald-50' },
];

/**
 * Mobile App Dashboard view — reproduces the uploaded SmashLive Light & Dark mode screenshots.
 */
export const CourtMobileView: React.FC<CourtViewProps> = ({
  profile,
  stats,
  userRank,
  siteStats,
  matches,
  tournaments,
  recentResults,
  loading,
  rating,
  level,
  xp,
}) => {
  const navigate = useNavigate();
  const firstName = profile?.name?.split(' ')[0] || 'Athlete';
  const myId = profile?._id || profile?.id;

  return (
    <main className="md:hidden px-4 py-4 space-y-5 pb-32">
      {/* 1. Header & Quick Stats */}
      <section className="space-y-3">
        <div className="flex justify-between items-center">
          <h1 className="uppercase italic text-base font-black text-foreground">
            Hello, {firstName}! 🔥
          </h1>
          <Badge className="bg-sky-500 text-white border-none text-[10px] font-black h-6 uppercase rounded-full px-3">
            Active
          </Badge>
        </div>

        <SmashRating
          rating={rating}
          rank={userRank ?? undefined}
          ratingChange={stats?.ratingChange}
          level={level}
          xp={xp}
        />

        {/* Personal quick stats */}
        {(stats || profile?.matchesPlayed > 0) && (
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Matches', val: stats?.matchesPlayed ?? profile?.matchesPlayed ?? 0, color: 'text-sky-600 dark:text-sky-400' },
              { label: 'Wins', val: stats?.matchesWon ?? profile?.matchesWon ?? 0, color: 'text-green-600 dark:text-green-400' },
              { label: 'Points', val: stats?.rankingPoints ?? profile?.rankingPoints ?? 0, color: 'text-indigo-600 dark:text-indigo-400' },
            ].map((s, i) => (
              <div key={i} className="app-card p-3 text-center">
                <p className={cn('text-lg font-black leading-tight', s.color)}>{s.val}</p>
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Platform stats */}
        {siteStats && (
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { label: 'Athletes', val: siteStats.athletes },
              { label: 'Tournaments', val: siteStats.tourneys },
              { label: 'Participants', val: siteStats.participants },
            ].map((s, i) => (
              <div
                key={i}
                className="flex items-center gap-2 bg-white border border-slate-100 rounded-xl px-4 py-2 shrink-0 shadow-sm"
              >
                <TrendingUp className="h-3 w-3 text-sky-500" />
                <span className="text-[9px] font-black text-slate-400 uppercase">{s.label}</span>
                <span className="text-sm font-black text-[#0B1F3A]">{s.val}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Global Search */}
      <GlobalSearch />

      {/* 3. Quick Actions Grid */}
      <div className="grid grid-cols-4 gap-2">
        {QUICK_ACTIONS.map((action, i) => (
          <button
            key={i}
            onClick={() => navigate(action.path)}
            className="flex flex-col items-center gap-1.5 p-3 app-card active-press"
          >
            <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center', action.bg, action.color)}>
              <action.icon className="h-5 w-5" />
            </div>
            <span className="text-[10px] font-black uppercase text-[#0B1F3A]">{action.label}</span>
          </button>
        ))}
      </div>

      {/* 4. Live Matches — compact divider-separated horizontal rows (max 4, no cards) */}
      <section className="space-y-1">
        <div className="flex items-center justify-between px-1 py-1.5 border-b border-border">
          <h2 className="text-xs font-bold text-foreground flex items-center gap-2">
            <span className="h-2 w-2 bg-red-500 rounded-full animate-pulse" />
            Live Matches
            {matches.length > 0 && (
              <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                {matches.length}
              </span>
            )}
          </h2>
          <Link to="/live-match/active" className="text-xs font-semibold text-sky-600 dark:text-sky-400">
            View All
          </Link>
        </div>

        {loading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-12 flex items-center gap-2.5 px-1 animate-pulse">
                <div className="h-6 w-6 rounded-full bg-muted shrink-0" />
                <div className="h-3.5 flex-1 rounded bg-muted" />
                <div className="h-4 w-12 rounded bg-muted shrink-0" />
              </div>
            ))}
          </div>
        ) : matches.length > 0 ? (
          <div className="divide-y divide-border border-b border-border">
            {matches.slice(0, 4).map((match, i) => {
              const { p1, p2 } = getMatchPlayers(match);
              const score = match.current_score || [0, 0];
              const location = getMatchLocation(match);
              const link = getMatchLink(match);
              const meta = [match.category, match.court ? `Court ${match.court}` : location]
                .filter(Boolean)
                .join(' · ');

              return (
                <Link
                  to={link}
                  key={match._id || match.id || i}
                  className="flex items-center gap-2.5 px-1 py-2.5 hover:bg-muted/50 transition-colors"
                >
                  <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {p1} <span className="text-muted-foreground font-normal">vs</span> {p2}
                    </p>
                    {meta && (
                      <p className="text-[11px] text-muted-foreground truncate capitalize">{meta}</p>
                    )}
                  </div>
                  <span className="font-mono font-bold text-sm text-foreground tabular-nums text-right min-w-[44px] shrink-0">
                    {score[0]}–{score[1]}
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="py-3 px-1 text-xs text-muted-foreground border-b border-border">
            No live matches right now.
          </p>
        )}
      </section>

      {/* 5. Live Tournaments — compact divider-separated horizontal rows (max 4, no cards) */}
      <section className="space-y-1">
        <div className="flex items-center justify-between px-1 py-1.5 border-b border-border">
          <h2 className="text-xs font-bold text-foreground flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-amber-500" />
            Live Tournaments
          </h2>
          <Link to="/tournaments?status=in_progress" className="text-xs font-semibold text-sky-600 dark:text-sky-400">
            View All
          </Link>
        </div>
        {loading ? (
          <div className="divide-y divide-border">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-12 flex items-center gap-2.5 px-1 animate-pulse">
                <div className="h-7 w-7 rounded-lg bg-muted shrink-0" />
                <div className="h-3.5 flex-1 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : tournaments.length > 0 ? (
          <div className="divide-y divide-border border-b border-border">
            {tournaments.slice(0, 4).map((t, i) => (
              <Link
                to={`/tournament/${t._id || t.id}`}
                key={t._id || t.id || i}
                className="flex items-center gap-2.5 px-1 py-2.5 hover:bg-muted/50 transition-colors"
              >
                <div className="h-7 w-7 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-sky-400 shrink-0">
                  <Trophy className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{t.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {t.venue || t.city || '—'} · {t.participantCount || 0} entries
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                  Live
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="py-3 px-1 text-xs text-muted-foreground border-b border-border">
            No live tournaments right now.
          </p>
        )}
      </section>

      {/* 6. Recent Results */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="uppercase italic text-sm font-black text-foreground flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-500" /> Recent Results
          </h2>
          <Link to="/smashed" className="text-[11px] font-black text-sky-600 uppercase">
            View All
          </Link>
        </div>
        {recentResults.length === 0 ? (
          <div className="py-6 text-center bg-white/50 border border-dashed rounded-xl border-slate-200">
            <p className="text-[11px] font-black text-slate-400 uppercase italic">No completed matches yet</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {recentResults.map((m, i) => {
              const { p1, p2 } = getMatchPlayers(m);
              const winner = m.winner === 1 ? p1 : p2;
              const games = (m.game_scores || []).map((g: any) => `${g.scoreA}-${g.scoreB}`).join(', ');
              return (
                <div
                  key={m._id || m.id || i}
                  onClick={() => navigate(`/match/${m._id || m.id}`)}
                  className="app-card p-3 flex items-center gap-3 cursor-pointer active-press group"
                >
                  <div className="h-9 w-9 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
                    <Trophy className="h-4 w-4 text-amber-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-black text-[#0B1F3A] uppercase truncate">
                      {p1} vs {p2}
                    </p>
                    <p className="text-[9px] font-bold text-sky-600 uppercase truncate">
                      {winner} won{games ? ` · ${games}` : ''}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-200 group-hover:text-sky-500 shrink-0" />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
};

export default CourtMobileView;
