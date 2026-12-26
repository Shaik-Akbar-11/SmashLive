import React, { useState, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { motion } from 'framer-motion';
import {
  ArrowRight, Activity, Trophy, Users,
  Zap, TrendingUp, Monitor, Radio, ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Link, useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { MatchAPI, AnalyticsAPI } from '@/services/api';
import { useSocketEvent } from '@/hooks/use-socket';

const Index = () => {
  const navigate = useNavigate();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [stats, setStats]           = useState({ athletes: 0, tourneys: 0 });
  const [liveMatches, setLiveMatches] = useState<any[]>([]);

  const fetchLive = async () => {
    try {
      const matches = await MatchAPI.getAll('live');
      setLiveMatches(matches.slice(0, 3));
    } catch {
      setLiveMatches([]);
    }
  };

  useEffect(() => {
    setIsLoggedIn(localStorage.getItem('isLoggedIn') === 'true');
    // Platform stats
    AnalyticsAPI.getStats()
      .then(s => setStats({ athletes: s.athletes, tourneys: s.tourneys }))
      .catch(() => {});
    fetchLive();
  }, []);

  // Real-time live feed updates
  useSocketEvent('feed:match_created',   () => fetchLive());
  useSocketEvent('feed:match_completed', () => fetchLive());
  useSocketEvent('feed:score_update',    (payload) => {
    setLiveMatches(prev => prev.map(m =>
      String(m._id) === String(payload.matchId || payload._id)
        ? { ...m, ...payload }
        : m
    ));
  });

  const featureGroups = [
    { category: 'Live Scores',  desc: 'Real-time court updates',    icon: Activity, color: 'text-sky-500',     bg: 'bg-sky-50 dark:bg-sky-500/15',         to: '/live-match/active' },
    { category: 'Tournaments',  desc: 'Draws, brackets & entry',    icon: Trophy,   color: 'text-amber-500',   bg: 'bg-amber-50 dark:bg-amber-500/15',     to: '/tournaments' },
    { category: 'Rankings',     desc: 'National & state ladders',   icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-500/15', to: '/rankings' },
    { category: 'Players',      desc: 'Profiles, stats & H2H',      icon: Users,    color: 'text-indigo-500',  bg: 'bg-indigo-50 dark:bg-indigo-500/15',   to: '/players' },
  ];

  return (
    <div className="bg-background text-foreground overflow-x-hidden pb-8">
      <Navbar />

      {/* Hero */}
      <section className="relative bg-muted/40 border-b border-border px-4 sm:px-6 lg:px-10 xl:px-12 py-10 md:py-16 lg:py-20">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-border">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-medium text-foreground">Platform live · Free to use</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground leading-[1.05] tracking-tight">
                Smash<span className="text-sky-500">Live</span>
              </h1>
              <div className="h-1 w-16 bg-sky-500 rounded-full" />
            </div>

            <p className="text-base md:text-lg text-muted-foreground leading-relaxed max-w-2xl">
              The badminton network built for{' '}
              <span className="text-foreground font-semibold">real-time scores</span>, tournament brackets, live broadcasts, and verified rankings.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:max-w-md">
              <Link to={isLoggedIn ? '/dashboard' : '/login'} className="flex-1">
                <Button size="lg" className="w-full h-12 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-semibold text-sm hover:bg-[#132d52] dark:hover:bg-sky-600 transition-colors">
                  Enter the Court <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/live-match/active" className="flex-1">
                <Button size="lg" variant="outline" className="w-full h-12 rounded-xl font-semibold text-sm border-border gap-2">
                  <Radio className="h-4 w-4 text-red-500" /> Watch Live
                </Button>
              </Link>
            </div>
          </div>

          {/* Platform stats */}
          <div className="lg:col-span-5 bg-card p-6 md:p-8 rounded-2xl border border-border shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-semibold text-foreground">Live Pulse</h2>
              </div>
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-none h-6 px-2.5 text-xs font-medium rounded-full">Online</Badge>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/50 p-4 rounded-xl border border-border text-center">
                <p className="text-xs font-medium text-muted-foreground mb-1">Players</p>
                <p className="text-2xl md:text-3xl font-bold text-foreground tabular-nums">{stats.athletes || '—'}</p>
              </div>
              <div className="bg-muted/50 p-4 rounded-xl border border-border text-center">
                <p className="text-xs font-medium text-muted-foreground mb-1">Circuits</p>
                <p className="text-2xl md:text-3xl font-bold text-foreground tabular-nums">{stats.tourneys || '—'}</p>
              </div>
              <div className="bg-muted/50 p-4 rounded-xl border border-border text-center">
                <p className="text-xs font-medium text-muted-foreground mb-1">Live Now</p>
                <p className="text-2xl md:text-3xl font-bold text-red-500 tabular-nums">{liveMatches.length}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Matches Feed */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-10 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2.5">
            <span className="h-2 w-2 bg-red-500 rounded-full animate-pulse" />
            Live Now
          </h2>
          <Link to="/live-match/active" className="text-sm font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1">
            View all <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {liveMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {liveMatches.map((match: any) => {
              const p1 = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
              const p2 = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
              const score = match.current_score || [0, 0];
              return (
                <motion.div
                  key={match._id}
                  layoutId={match._id}
                  onClick={() => navigate(`/broadcast/${match._id}`)}
                  className="app-card p-5 flex items-center justify-between gap-4 cursor-pointer active-press group hover:border-sky-500/40 transition-colors"
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-medium text-muted-foreground truncate">
                        {match.name || 'Friendly Match'}
                      </p>
                      {(match.toss?.city || match.toss?.venue || match.city) && (
                        <span className="text-xs text-muted-foreground/80 truncate">
                          · {match.toss?.city || match.toss?.venue || match.city}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-foreground text-base truncate">{p1}</p>
                    <p className="font-semibold text-foreground text-base truncate">{p2}</p>
                  </div>
                  <div className="text-right shrink-0 space-y-1.5">
                    <p className="text-2xl font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums leading-none">{score[0]}–{score[1]}</p>
                    <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-none text-xs font-medium px-2">Live</Badge>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center bg-card border border-dashed border-border rounded-2xl">
            <Radio className="h-7 w-7 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">No live matches right now</p>
            <Link to="/live-match/create" className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline mt-2 inline-block">
              Start one →
            </Link>
          </div>
        )}
      </section>

      {/* Feature grid (single unique clickable set — no duplicates) */}
      <section className="w-full py-6 md:py-10 px-4 sm:px-6 lg:px-10 xl:px-12 space-y-5">
        <h2 className="text-lg font-bold text-foreground">What's Inside</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {featureGroups.map((group) => (
            <Link
              key={group.category}
              to={group.to}
              className="p-5 rounded-xl bg-card border border-border space-y-3 hover:border-sky-500/50 hover:shadow-sm transition-all group block"
            >
              <div className={cn('h-10 w-10 rounded-lg flex items-center justify-center', group.bg, group.color)}>
                <group.icon className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                  {group.category}
                </h3>
                <p className="text-xs text-muted-foreground">{group.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Index;
