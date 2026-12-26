import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Trophy,
  Zap,
  Activity,
  ChevronRight,
  Calendar,
  Users,
  TrendingUp,
  ArrowUpRight,
  Swords,
  Radio,
  MapPin,
  Plus,
  Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import SmashRating from '@/components/dashboard/SmashRating';
import { cn } from '@/lib/utils';
import {
  type CourtViewProps,
  getMatchLink,
  getMatchLocation,
  getMatchPlayers,
} from '@/features/dashboard/court.types';

const QUICK_ACTIONS = [
  {
    label: 'Schedule',
    desc: 'Upcoming & entries',
    icon: Calendar,
    path: '/my-circuits',
    color: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-500/15',
  },
  {
    label: 'Matches',
    desc: 'Full match archive',
    icon: Zap,
    path: '/smashed',
    color: 'text-indigo-600 dark:text-indigo-400',
    bg: 'bg-indigo-50 dark:bg-indigo-500/15',
  },
  {
    label: 'Tourney',
    desc: 'Browse circuits',
    icon: Trophy,
    path: '/tournaments',
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-500/15',
  },
  {
    label: 'Players',
    desc: 'Discover athletes',
    icon: Users,
    path: '/players',
    color: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-500/15',
  },
];

/**
 * Dedicated Desktop Website Dashboard — wide multi-column layout with desktop tables,
 * KPI strip, and no mobile bottom navigation. Shares 100% of data and handlers with mobile.
 */
export const CourtDesktopView: React.FC<CourtViewProps> = ({
  profile,
  stats,
  userRank,
  siteStats,
  matches,
  tournaments,
  loading,
  rating,
  level,
  xp,
}) => {
  const navigate = useNavigate();
  const firstName = profile?.name?.split(' ')[0] || 'Athlete';
  const myId = profile?._id || profile?.id;

  const personalKpis = [
    {
      label: 'Matches Played',
      val: stats?.matchesPlayed ?? profile?.matchesPlayed ?? 0,
      accent: 'text-sky-600 dark:text-sky-400',
      icon: Activity,
    },
    {
      label: 'Matches Won',
      val: stats?.matchesWon ?? profile?.matchesWon ?? 0,
      accent: 'text-emerald-600 dark:text-emerald-400',
      icon: Trophy,
    },
    {
      label: 'Ranking Points',
      val: stats?.rankingPoints ?? profile?.rankingPoints ?? 0,
      accent: 'text-indigo-600 dark:text-indigo-400',
      icon: Zap,
    },
  ];

  const platformKpis = [
    { label: 'Athletes', val: siteStats?.athletes ?? '—', icon: Users },
    { label: 'Tournaments', val: siteStats?.tourneys ?? '—', icon: Trophy },
    { label: 'Participants', val: siteStats?.participants ?? '—', icon: TrendingUp },
  ];

  return (
    <main className="hidden md:block flex-1 w-full px-6 lg:px-8 xl:px-10 py-6 lg:py-8 space-y-6 pb-12">
      {/* Top welcome strip & primary CTAs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl lg:text-3xl font-bold text-foreground tracking-tight leading-none">
              Hello, {firstName}
            </h2>
            <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-none text-xs font-medium h-6 rounded-full px-2.5">
              Active
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Your real-time badminton command center — ratings, live courts, circuits &amp; recent results.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => navigate('/broadcast/center')}
            className="h-10 rounded-xl font-semibold text-xs gap-2 border-border"
          >
            <Radio className="h-4 w-4 text-sky-500" />
            Studio
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate('/tournaments/create')}
            className="h-10 rounded-xl font-semibold text-xs gap-2 border-border"
          >
            <Plus className="h-4 w-4 text-amber-500" />
            New Tournament
          </Button>
          <Button
            onClick={() => navigate('/live-match/create')}
            className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white font-semibold text-xs gap-2"
          >
            <Swords className="h-4 w-4" />
            Start Match
          </Button>
        </div>
      </div>

      {/* Hero row: SmashRating card + 6 KPI tiles */}
      <section className="grid grid-cols-12 gap-5 items-stretch">
        <div className="col-span-12 xl:col-span-5 flex flex-col [&>div]:flex-1 [&>div]:flex [&>div]:flex-col [&>div]:justify-between [&>div]:p-6">
          <SmashRating
            rating={rating}
            rank={userRank ?? undefined}
            ratingChange={stats?.ratingChange}
            level={level}
            xp={xp}
          />
        </div>

        <div className="col-span-12 xl:col-span-7 grid grid-cols-2 lg:grid-cols-3 gap-4">
          {personalKpis.map((kpi) => (
            <div
              key={kpi.label}
              className="app-card p-4 lg:p-5 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {kpi.label}
                </span>
                <kpi.icon className={cn('h-4 w-4', kpi.accent)} />
              </div>
              <p className={cn('text-3xl font-bold leading-none tracking-tight tabular-nums', kpi.accent)}>
                {kpi.val}
              </p>
            </div>
          ))}
          {platformKpis.map((kpi) => (
            <div
              key={kpi.label}
              className="app-card p-4 lg:p-5 flex flex-col justify-between gap-2 bg-muted/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {kpi.label}
                </span>
                <kpi.icon className="h-4 w-4 text-sky-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-bold leading-none text-foreground tabular-nums">{kpi.val}</p>
                <span className="text-xs text-muted-foreground">Network</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Actions — single compact horizontal row */}
      <section aria-label="Quick Actions">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              onClick={() => navigate(action.path)}
              className="h-12 px-4 rounded-xl border border-border bg-card hover:border-sky-500/50 hover:bg-muted/40 transition-colors flex items-center justify-center gap-2.5 active-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <action.icon className={cn('h-4 w-4 shrink-0', action.color)} />
              <span className="text-sm font-semibold text-foreground truncate">{action.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Live Matches (left 50%) & Live Tournaments (right 50%) side by side */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Live Matches — compact divider-separated horizontal rows (max 4, no cards) */}
        <div className="space-y-1 min-w-0">
          <div className="px-1 py-2 border-b border-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" />
              <h3 className="text-sm font-semibold text-foreground truncate">Live Matches</h3>
              {matches.length > 0 && (
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                  {matches.length} live
                </span>
              )}
            </div>
            <Link
              to="/live-match/active"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              View All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="divide-y divide-border border-b border-border">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-12 flex items-center gap-3 px-2 animate-pulse">
                  <div className="h-6 w-6 rounded-full bg-muted shrink-0" />
                  <div className="h-3.5 flex-1 rounded bg-muted" />
                  <div className="h-5 w-14 rounded bg-muted shrink-0" />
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
                const p1Init = String(p1 || 'A').charAt(0).toUpperCase();
                const p2Init = String(p2 || 'B').charAt(0).toUpperCase();
                const courtInfo = match.court ? `Court ${match.court}` : '';
                const meta = [match.match_type || 'singles', match.category, courtInfo || location]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <Link
                    key={match._id || match.id || i}
                    to={link}
                    className="flex items-center gap-3 px-2 py-2.5 hover:bg-muted/50 transition-colors group"
                  >
                    <div className="flex -space-x-1.5 shrink-0">
                      <span className="h-6 w-6 rounded-full bg-[#0B1F3A] text-sky-400 text-[10px] font-bold flex items-center justify-center ring-1 ring-background">
                        {p1Init}
                      </span>
                      <span className="h-6 w-6 rounded-full bg-slate-700 text-white text-[10px] font-bold flex items-center justify-center ring-1 ring-background">
                        {p2Init}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {p1} <span className="text-muted-foreground font-normal mx-0.5">vs</span> {p2}
                      </p>
                      <p className="text-[11px] text-muted-foreground capitalize truncate">{meta}</p>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                      Live
                    </span>

                    <span className="font-mono font-bold text-sm text-foreground tabular-nums text-right min-w-[52px] shrink-0">
                      {score[0]}–{score[1]}
                    </span>

                    <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 shrink-0" />
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="py-4 px-2 text-xs text-muted-foreground border-b border-border">
              No live matches at the moment.
            </p>
          )}
        </div>

        {/* Live Tournaments — compact divider-separated horizontal rows (max 4, no cards) */}
        <div className="space-y-1 min-w-0">
          <div className="px-1 py-2 border-b border-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-semibold text-foreground truncate">Live Tournaments</h3>
              {tournaments.length > 0 && (
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                  {tournaments.length} live
                </span>
              )}
            </div>
            <Link
              to="/tournaments?status=in_progress"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              View All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="divide-y divide-border border-b border-border">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-12 flex items-center gap-3 px-2 animate-pulse">
                  <div className="h-7 w-7 rounded-lg bg-muted shrink-0" />
                  <div className="h-3.5 flex-1 rounded bg-muted" />
                  <div className="h-4 w-12 rounded bg-muted shrink-0" />
                </div>
              ))}
            </div>
          ) : tournaments.length > 0 ? (
            <div className="divide-y divide-border border-b border-border">
              {tournaments.slice(0, 4).map((t, i) => {
                const totalM = Number(t.matchCount || 0);
                const doneM = Number(t.completedMatchCount || 0);
                const count = Number(t.participantCount || 0);
                const venue = [t.venue, t.city].filter(Boolean).join(', ') || '—';
                const meta = [
                  venue,
                  `${count}${t.max_participants ? `/${t.max_participants}` : ''} entries`,
                  totalM > 0 ? `${doneM}/${totalM} done` : t.format?.replace(/_/g, ' '),
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <Link
                    key={t._id || t.id || i}
                    to={`/tournament/${t._id || t.id}`}
                    className="flex items-center gap-3 px-2 py-2.5 hover:bg-muted/50 transition-colors group"
                  >
                    <div className="h-7 w-7 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-sky-400 shrink-0 overflow-hidden">
                      <Trophy className="h-3.5 w-3.5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {t.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground capitalize truncate">{meta}</p>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                      Live
                    </span>

                    <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 shrink-0" />
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="py-4 px-2 text-xs text-muted-foreground border-b border-border">
              No live tournaments at the moment.
            </p>
          )}
        </div>
      </section>
    </main>
  );
};

export default CourtDesktopView;
