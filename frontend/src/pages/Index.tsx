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
    <div className="min-h-screen bg-white overflow-x-hidden pb-20 md:pb-12">
      <Navbar />

      {/* Hero */}
      <section className="relative bg-[#F8FAFC] px-4 sm:px-6 lg:px-10 xl:px-12 py-10 md:py-16 lg:py-20">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6 md:space-y-7">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-sm">
              <span className="flex h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs font-black uppercase tracking-widest text-[#0B1F3A]">Platform Live</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-5xl md:text-7xl xl:text-8xl font-black text-[#0B1F3A] leading-[0.95] tracking-tighter uppercase italic">
                SMASH <br className="md:hidden" /><span className="text-sky-500">LIVE</span>
              </h1>
              <div className="h-1.5 w-20 md:w-28 bg-sky-500 rounded-full" />
            </div>

            <p className="text-base md:text-xl text-slate-600 font-medium leading-relaxed max-w-2xl">
              The professional badminton network built for{' '}
              <span className="text-[#0B1F3A] font-black">real-time scores</span>, tournament brackets, live broadcasts, and verified rankings.
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 sm:max-w-xl">
              <Link to={isLoggedIn ? '/dashboard' : '/login'} className="flex-1">
                <Button size="lg" className="w-full h-14 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-sm hover:bg-sky-600 shadow-xl border-none uppercase tracking-wider">
                  ENTER THE COURT <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/live-match/active" className="flex-1">
                <Button size="lg" variant="outline" className="w-full h-14 rounded-xl font-black text-sm uppercase tracking-wider border-slate-200 gap-2">
                  <Radio className="h-4 w-4 text-red-500 animate-pulse" /> Watch Live
                </Button>
              </Link>
            </div>
          </div>

          {/* Platform stats */}
          <div className="lg:col-span-5 bg-white p-6 md:p-8 xl:p-10 rounded-[2rem] border border-slate-200 shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-sky-500" />
                <h4 className="text-xs md:text-sm font-black text-[#0B1F3A] uppercase tracking-widest">Live Pulse</h4>
              </div>
              <Badge className="bg-red-500 text-white animate-pulse border-none h-7 px-3.5 text-xs font-black rounded-full uppercase">Online</Badge>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 text-center">
                <p className="text-xs font-black text-slate-500 uppercase mb-1.5">Players</p>
                <p className="text-3xl md:text-4xl font-black text-[#0B1F3A]">{stats.athletes || '—'}</p>
              </div>
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 text-center">
                <p className="text-xs font-black text-slate-500 uppercase mb-1.5">Circuits</p>
                <p className="text-3xl md:text-4xl font-black text-[#0B1F3A]">{stats.tourneys || '—'}</p>
              </div>
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 text-center">
                <p className="text-xs font-black text-slate-500 uppercase mb-1.5">Live Now</p>
                <p className="text-3xl md:text-4xl font-black text-red-500">{liveMatches.length}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Matches Feed */}
      <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-10 md:py-12 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base md:text-lg font-black text-[#0B1F3A] uppercase italic flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 bg-red-500 rounded-full animate-pulse" />
            Live Now
          </h2>
          <Link to="/live-match/active" className="text-xs md:text-sm font-black text-sky-600 hover:text-sky-700 uppercase tracking-wider flex items-center gap-1">
            View All <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {liveMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-5">
            {liveMatches.map((match: any) => {
              const p1 = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
              const p2 = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
              const score = match.current_score || [0, 0];
              return (
                <motion.div
                  key={match._id}
                  layoutId={match._id}
                  onClick={() => navigate(`/broadcast/${match._id}`)}
                  className="app-card p-6 flex items-center justify-between gap-4 cursor-pointer active-press group hover:border-sky-500/40 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <p className="text-xs font-black text-slate-500 uppercase tracking-wider truncate">
                        {match.name || 'Friendly Match'}
                      </p>
                      {(match.toss?.city || match.toss?.venue || match.city) && (
                        <span className="text-xs font-bold text-slate-400 truncate">
                          · {match.toss?.city || match.toss?.venue || match.city}
                        </span>
                      )}
                    </div>
                    <p className="font-black text-[#0B1F3A] uppercase italic text-base md:text-lg truncate">{p1}</p>
                    <p className="font-black text-[#0B1F3A] uppercase italic text-base md:text-lg truncate">{p2}</p>
                  </div>
                  <div className="text-right shrink-0 space-y-1.5">
                    <p className="text-3xl font-black font-mono text-sky-600 leading-none">{score[0]}–{score[1]}</p>
                    <Badge className="bg-red-500 text-white border-none text-[10px] font-black uppercase px-2.5">Live</Badge>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl">
            <Radio className="h-8 w-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-black text-slate-500 uppercase italic">No live matches right now</p>
            <Link to="/live-match/create" className="text-xs font-black text-sky-600 uppercase mt-2 inline-block">
              Start one →
            </Link>
          </div>
        )}
      </section>

      {/* Feature grid (single unique clickable set — no duplicates) */}
      <section className="w-full py-6 md:py-10 px-4 sm:px-6 lg:px-10 xl:px-12 space-y-5">
        <h2 className="text-base md:text-lg font-black text-[#0B1F3A] uppercase italic">What's Inside</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {featureGroups.map((group) => (
            <Link
              key={group.category}
              to={group.to}
              className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3 hover:border-sky-500/50 hover:shadow-md transition-all group block"
            >
              <div className={cn('h-12 w-12 rounded-xl flex items-center justify-center', group.bg, group.color)}>
                <group.icon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm md:text-base font-black text-[#0B1F3A] uppercase italic group-hover:text-sky-500 transition-colors">
                  {group.category}
                </h3>
                <p className="text-xs text-slate-500 font-medium">{group.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Subtle public footer with legal & support links */}
      <footer className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 pt-6 pb-8 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="font-semibold">SmashLive — Every Match. Every Player. Every Smash.</span>
        <div className="flex items-center gap-4 font-semibold">
          <Link to="/broadcast/center" className="hover:text-foreground transition-colors">Broadcast Center</Link>
          <Link to="/support" className="hover:text-foreground transition-colors">Support</Link>
          <Link to="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground transition-colors">Terms</Link>
        </div>
      </footer>
    </div>
  );
};

export default Index;
