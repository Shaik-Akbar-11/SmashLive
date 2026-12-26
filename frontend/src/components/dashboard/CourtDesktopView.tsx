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
  recentResults,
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

      {/* Main 12-column workspace */}
      <section className="grid grid-cols-12 gap-6 items-start">
        {/* Left column: Desktop data tables */}
        <div className="col-span-12 xl:col-span-8 space-y-6">
          {/* Live Matches — compact divider-separated horizontal rows (max 4, no cards) */}
          <section className="space-y-1">
            <div className="px-1 py-2 border-b border-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                <h3 className="text-sm font-semibold text-foreground">Live Matches</h3>
                {matches.length > 0 && (
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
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
              <div className="divide-y divide-border">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-12 flex items-center gap-3 px-2 animate-pulse">
                    <div className="h-6 w-6 rounded-full bg-muted" />
                    <div className="h-3.5 w-48 rounded bg-muted" />
                    <div className="h-3.5 w-20 rounded bg-muted ml-auto" />
                    <div className="h-6 w-14 rounded bg-muted" />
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

                      <div className="flex-1 min-w-0 flex items-center gap-2">
                        <p className="text-sm font-medium text-foreground truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                          {p1} <span className="text-muted-foreground font-normal mx-0.5">vs</span> {p2}
                        </p>
                      </div>

                      <span className="hidden lg:inline text-xs text-muted-foreground capitalize truncate max-w-[200px] shrink-0">
                        {meta}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400 shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                        Live
                      </span>

                      <span className="font-mono font-bold text-sm text-foreground tabular-nums text-right min-w-[54px] shrink-0">
                        {score[0]}–{score[1]}
                      </span>

                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 shrink-0" />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="py-4 px-2 text-xs text-muted-foreground border-b border-border">
                No live matches right now.
              </p>
            )}
          </section>

          {/* Live Tournaments — compact divider-separated horizontal rows (max 4, no cards) */}
          <section className="space-y-1">
            <div className="px-1 py-2 border-b border-border flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500 shrink-0" />
                <h3 className="text-sm font-semibold text-foreground">Live Tournaments</h3>
                {tournaments.length > 0 && (
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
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
              <div className="divide-y divide-border">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="h-12 flex items-center gap-3 px-2 animate-pulse">
                    <div className="h-7 w-7 rounded-lg bg-muted" />
                    <div className="h-3.5 w-44 rounded bg-muted" />
                    <div className="h-3.5 w-24 rounded bg-muted ml-auto" />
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
                  const progressLabel = totalM > 0 ? `${doneM}/${totalM} matches` : `${count} players`;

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
                      </div>

                      <span className="hidden lg:inline-flex items-center gap-1 text-xs text-muted-foreground truncate max-w-[160px] shrink-0">
                        <MapPin className="h-3 w-3 text-sky-500 shrink-0" />
                        <span className="truncate">{venue}</span>
                      </span>

                      <span className="hidden sm:inline text-xs text-muted-foreground tabular-nums shrink-0">
                        {count}{t.max_participants ? `/${t.max_participants}` : ''} entries
                      </span>

                      <span className="hidden md:inline text-xs text-muted-foreground tabular-nums shrink-0 min-w-[78px] text-right">
                        {progressLabel}
                      </span>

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
                No live tournaments right now.
              </p>
            )}
          </section>

          {/* Recent Results Table */}
          <div className="app-card overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-500" />
                <h3 className="text-sm font-semibold text-foreground">
                  Recent Results
                </h3>
              </div>
              <Link
                to="/smashed"
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                View archive <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentResults.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="py-3 px-6 text-xs font-medium text-muted-foreground">
                        Matchup
                      </th>
                      <th className="py-3 px-4 text-xs font-medium text-muted-foreground">
                        Winner
                      </th>
                      <th className="py-3 px-4 text-xs font-medium text-muted-foreground">
                        Game Scores
                      </th>
                      <th className="py-3 px-6 text-xs font-medium text-muted-foreground text-right">
                        Scorecard
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recentResults.map((m, i) => {
                      const { p1, p2 } = getMatchPlayers(m);
                      const winner = m.winner === 1 ? p1 : p2;
                      const games = (m.game_scores || [])
                        .map((g: any) => `${g.scoreA}-${g.scoreB}`)
                        .join(', ');
                      return (
                        <tr
                          key={m._id || m.id || i}
                          onClick={() => navigate(`/match/${m._id || m.id}`)}
                          className="hover:bg-muted/50 cursor-pointer transition-colors group"
                        >
                          <td className="py-3.5 px-6">
                            <p className="text-sm font-medium text-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                              {p1} <span className="text-muted-foreground font-normal mx-1">vs</span> {p2}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                              <Trophy className="h-3.5 w-3.5" />
                              {winner}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-mono text-xs font-medium text-foreground tabular-nums">
                              {games || '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs font-medium text-sky-600 dark:text-sky-400"
                            >
                              Open <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  No completed matches yet
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Quick Actions */}
        <div className="col-span-12 xl:col-span-4 space-y-6">
          {/* Quick Actions 2x2 */}
          <div className="app-card p-5 space-y-4">
            <h3 className="text-xs font-semibold text-muted-foreground">
              Quick Actions
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.label}
                  onClick={() => navigate(action.path)}
                  className="p-4 rounded-xl border border-border bg-background hover:border-sky-500/50 hover:shadow-sm transition-all text-left group active-press"
                >
                  <div
                    className={cn(
                      'h-10 w-10 rounded-lg flex items-center justify-center mb-2.5 transition-transform group-hover:scale-105',
                      action.bg,
                      action.color
                    )}
                  >
                    <action.icon className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{action.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {action.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default CourtDesktopView;
