import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import {
  Calendar, Trophy, Activity, Zap,
  ChevronRight, MapPin, Clock, Loader2,
  AlertCircle, History
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { MatchAPI, TournamentAPI, UserAPI } from '@/services/api';
import { cn } from '@/lib/utils';
import { useSocketEvent } from '@/hooks/use-socket';

const MyCircuits = () => {
  const navigate = useNavigate();
  const [loading,              setLoading]              = useState(true);
  const [liveMatches,          setLiveMatches]          = useState<any[]>([]);
  const [scheduledMatches,     setScheduledMatches]     = useState<any[]>([]);
  const [completedMatches,     setCompletedMatches]     = useState<any[]>([]);
  const [myTournaments,        setMyTournaments]        = useState<any[]>([]);

  const profile = (() => {
    try { return JSON.parse(localStorage.getItem('userProfile') || '{}'); } catch { return {}; }
  })();
  const myId    = profile._id || profile.id || '';
  const smashId = (profile.smashId || profile.smash_id || '').trim().toLowerCase();
  const myName  = (profile.name || '').trim().toLowerCase();
  const mobile  = (profile.mobile || '').trim().toLowerCase();

  const sideIncludesMe = (side: any) => {
    if (!side) return false;
    const str = JSON.stringify(side).toLowerCase();
    if (myId && str.includes(String(myId).toLowerCase())) return true;
    if (smashId && str.includes(smashId)) return true;
    if (mobile && str.includes(mobile)) return true;
    if (myName) {
      const candidates = Array.isArray(side) ? side : [side];
      return candidates.some((p: any) => (p?.name || '').trim().toLowerCase() === myName);
    }
    return false;
  };

  const matchesMe = (m: any) => {
    const p = m?.players;
    if (!p) return false;
    return sideIncludesMe(p.p1) || sideIncludesMe(p.p2) || sideIncludesMe(p.sideA) || sideIncludesMe(p.sideB);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [allMatches, allLive, allScheduled] = await Promise.all([
        MatchAPI.getAll(),
        MatchAPI.getAll('live'),
        MatchAPI.getAll('scheduled'),
      ]);

      setLiveMatches(allLive.filter(matchesMe).map(m => ({ ...m, id: m._id || m.id })));
      setScheduledMatches(allScheduled.filter(matchesMe).map(m => ({ ...m, id: m._id || m.id })));
      setCompletedMatches(
        allMatches
          .filter(m => m.status === 'completed' && matchesMe(m))
          .slice(0, 10)
          .map(m => ({ ...m, id: m._id || m.id }))
      );

      // Tournaments: fetch stats which includes participations
      if (myId) {
        try {
          const stats = await UserAPI.getStats(myId);
          setMyTournaments(stats.tournaments || []);
        } catch {
          setMyTournaments([]);
        }
      }
    } catch {
      setLiveMatches([]);
      setCompletedMatches([]);
    } finally {
      setLoading(false);
    }
  }, [myId, mobile, myName]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Real-time: refresh when match score updates
  useSocketEvent('feed:score_update', (payload) => {
    setLiveMatches(prev => prev.map(m =>
      (m._id || m.id) === payload.matchId
        ? { ...m, current_score: payload.current_score, status: payload.status }
        : m
    ));
  });

  useSocketEvent('feed:match_completed', () => { fetchData(); });
  useSocketEvent('feed:match_created',   () => { fetchData(); });

  const getScore = (m: any) => m.current_score ? `${m.current_score[0]}-${m.current_score[1]}` : '0-0';
  const getP1    = (m: any) => m.players?.p1?.name || m.players?.sideA?.[0]?.name || 'Side A';
  const getP2    = (m: any) => m.players?.p2?.name || m.players?.sideB?.[0]?.name || 'Side B';

  const getMatchResult = (m: any) => {
    const isSideA = sideIncludesMe(m?.players?.p1) || sideIncludesMe(m?.players?.sideA);
    const won = m.winner === (isSideA ? 1 : 2);
    return won ? 'W' : 'L';
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-8">

        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-sky-500" />
            <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">My Activity</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight leading-none">My Circuits</h1>
          {profile.name && (
            <p className="text-xs font-medium text-muted-foreground">
              {profile.smashId || profile.smash_id || ''}{profile.state ? ` · ${profile.state}` : ''}
            </p>
          )}
        </div>

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="h-8 w-8 text-sky-500 animate-spin" /></div>
        ) : (
          <div className="space-y-8 md:space-y-0 md:grid md:grid-cols-2 md:gap-6 md:items-start">

            {/* Scheduled matches */}
            {scheduledMatches.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                  <Clock className="h-4 w-4" /> Scheduled
                </h2>
                {scheduledMatches.map(m => {
                  const eligible = !m.scheduledAt || new Date(m.scheduledAt) <= new Date();
                  const timeStr = m.scheduledAt
                    ? new Date(m.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                    : 'Anytime';
                  return (
                    <div key={m.id} className="bg-card border border-amber-500/30 rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Match'}</p>
                          <p className="text-xs text-muted-foreground">{getP1(m)} vs {getP2(m)}</p>
                          <p className="text-xs font-medium text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />{timeStr}
                          </p>
                        </div>
                        {eligible
                          ? <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-none text-xs font-medium shrink-0">Ready</Badge>
                          : <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-xs font-medium shrink-0">Waiting</Badge>
                        }
                      </div>
                      <Button
                        onClick={() => navigate('/live-match/active')}
                        className={cn(
                          'w-full h-10 rounded-xl font-semibold text-xs gap-2',
                          eligible ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white hover:bg-[#132d52] dark:hover:bg-sky-600' : 'bg-muted text-muted-foreground'
                        )}>
                        {eligible ? 'Start Match — Go to Live tab' : `Opens at ${timeStr}`}
                      </Button>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Live matches */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-2">
                <Activity className="h-4 w-4" /> Live Now
              </h2>
              {liveMatches.length > 0 ? liveMatches.map(m => (
                <div key={m.id} onClick={() => navigate(`/broadcast/${m.id}`)}
                  className="bg-card border border-sky-500/30 rounded-2xl p-4 flex items-center gap-4 cursor-pointer hover:border-sky-500/60 transition-colors">
                  <div className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Live Match'}</p>
                    <p className="text-xs text-muted-foreground">{getP1(m)} vs {getP2(m)}</p>
                  </div>
                  <span className="font-bold text-lg font-mono text-sky-600 dark:text-sky-400 tabular-nums shrink-0">{getScore(m)}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                </div>
              )) : (
                <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card">
                  <p className="text-sm text-muted-foreground">No live matches right now</p>
                </div>
              )}
            </section>

            {/* Recent match history */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                  <History className="h-4 w-4" /> Recent Matches
                </h2>
                <button onClick={() => navigate('/smashed')} className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center">
                  All <ChevronRight className="inline h-3.5 w-3.5" />
                </button>
              </div>
              {completedMatches.length > 0 ? completedMatches.map(m => {
                const result = getMatchResult(m);
                return (
                  <div key={m.id} onClick={() => navigate(`/match/${m.id}`)}
                    className="bg-card border border-border rounded-2xl p-4 flex items-center gap-4 cursor-pointer hover:border-sky-500/40 transition-colors">
                    <div className={cn('h-10 w-10 rounded-xl flex items-center justify-center font-bold text-white text-sm shrink-0',
                      result === 'W' ? 'bg-emerald-600' : 'bg-red-500')}>
                      {result}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Match'}</p>
                      <p className="text-xs text-muted-foreground truncate">{getP1(m)} vs {getP2(m)}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold font-mono text-xs text-foreground tabular-nums">{getScore(m)}</p>
                      <p className="text-xs text-muted-foreground capitalize">{m.match_type}</p>
                    </div>
                  </div>
                );
              }) : (
                <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card">
                  <p className="text-sm text-muted-foreground">No completed matches yet</p>
                </div>
              )}
            </section>

            {/* My tournaments */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                <Trophy className="h-4 w-4" /> My Tournaments
              </h2>
              {myTournaments.length > 0 ? myTournaments.map((t, i) => (
                <div key={t._id || i} onClick={() => t._id && navigate(`/tournament/${t._id}`)}
                  className={cn('bg-card border border-border rounded-2xl p-4 flex items-center gap-4 transition-colors',
                    t._id ? 'cursor-pointer hover:border-amber-500/40' : '')}>
                  <div className="h-10 w-10 rounded-xl bg-[#0B1F3A] flex items-center justify-center text-sky-400 shrink-0">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground text-sm truncate">{t.name}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {t.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-sky-500" />{t.city}</span>}
                      {t.date && <span>{t.date}</span>}
                    </div>
                  </div>
                  <Badge className={cn('text-white border-none text-xs font-medium capitalize shrink-0',
                    t.result === 'winner' ? 'bg-amber-500' :
                    t.result === 'eliminated' ? 'bg-red-500' : 'bg-sky-500')}>
                    {t.result || 'registered'}
                  </Badge>
                </div>
              )) : (
                <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card space-y-2">
                  <AlertCircle className="h-6 w-6 text-muted-foreground/40 mx-auto" />
                  <p className="text-sm text-muted-foreground">No tournament registrations</p>
                  <Button onClick={() => navigate('/tournaments')} variant="ghost" className="text-sky-600 dark:text-sky-400 font-semibold text-xs hover:bg-transparent">
                    Find Tournaments
                  </Button>
                </div>
              )}
            </section>

          </div>
        )}
      </main>
    </div>
  );
};

export default MyCircuits;
