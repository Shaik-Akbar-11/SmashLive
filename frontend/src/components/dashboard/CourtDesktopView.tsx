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
          {/* Live Now Table */}
          <div className="app-card overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <h3 className="text-sm font-semibold text-foreground">
                  Live Now
                </h3>
                <Badge variant="secondary" className="text-xs font-medium tabular-nums">
                  {matches.length} active
                </Badge>
              </div>
              <Link
                to="/live-match/active"
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                View all <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
              </div>
            ) : matches.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="py-3 px-6 text-xs font-medium text-muted-foreground">
                        Match
                      </th>
                      <th className="py-3 px-4 text-xs font-medium text-muted-foreground">
                        Matchup
                      </th>
                      <th className="py-3 px-4 text-xs font-medium text-muted-foreground">
                        Location
                      </th>
                      <th className="py-3 px-4 text-xs font-medium text-muted-foreground text-center">
                        Score
                      </th>
                      <th className="py-3 px-6 text-xs font-medium text-muted-foreground text-right">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {matches.map((match, i) => {
                      const { p1, p2 } = getMatchPlayers(match);
                      const score = match.current_score || [0, 0];
                      const location = getMatchLocation(match);
                      const link = getMatchLink(match);
                      const isMyMatch =
                        myId && match.createdBy && String(match.createdBy) === String(myId);

                      return (
                        <tr
                          key={match._id || match.id || i}
                          onClick={() => navigate(link)}
                          className="hover:bg-muted/50 cursor-pointer transition-colors group"
                        >
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-red-500 shrink-0" />
                              <div>
                                <p className="text-sm font-semibold text-foreground truncate max-w-[180px]">
                                  {match.name || 'Friendly Match'}
                                </p>
                                <p className="text-xs text-muted-foreground capitalize">
                                  {match.category || 'Live'}{isMyMatch ? ' · You' : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <p className="text-sm font-medium text-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                              {p1} <span className="text-muted-foreground font-normal mx-1">vs</span> {p2}
                            </p>
                          </td>
                          <td className="py-4 px-4">
                            {location ? (
                              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 text-sky-500" />
                                {location}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground/60">—</span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-center">
                            <span className="inline-flex items-center justify-center bg-[#0B1F3A] text-sky-400 font-mono font-bold text-sm tabular-nums px-3 py-1 rounded-lg min-w-[60px]">
                              {score[0]}–{score[1]}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-lg text-xs font-medium border-border"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(link);
                              }}
                            >
                              Watch <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-12 text-center">
                <Radio className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  No active matches in network
                </p>
                <Button
                  size="sm"
                  onClick={() => navigate('/live-match/create')}
                  className="mt-4 h-9 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold"
                >
                  Start a Match
                </Button>
              </div>
            )}
          </div>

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

        {/* Right column: Quick Actions + Featured Circuits */}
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

          {/* Featured Circuits */}
          <div className="app-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" /> Featured Circuits
              </h3>
              <Link
                to="/tournaments"
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                All
              </Link>
            </div>
            <div className="divide-y divide-border">
              {tournaments.length > 0 ? (
                tournaments.map((t, i) => (
                  <Link
                    key={t._id || t.id || i}
                    to={`/tournament/${t._id || t.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-muted/50 transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-sky-400 shrink-0">
                        <Trophy className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                          {t.name}
                        </p>
                        <p className="text-xs text-muted-foreground capitalize truncate">
                          {t.city || '—'} · {t.status?.replace(/_/g, ' ') || 'Open'}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 shrink-0" />
                  </Link>
                ))
              ) : (
                <div className="py-10 text-center">
                  <p className="text-sm text-muted-foreground">
                    No circuits found
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default CourtDesktopView;
