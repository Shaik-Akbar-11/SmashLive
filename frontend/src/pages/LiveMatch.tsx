import React, { useState, useMemo, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Activity, Play, Plus, Search, Zap, Radio, Loader2, Calendar, Clock, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { MatchAPI, TournamentAPI } from '@/services/api';
import { useSocketEvent } from '@/hooks/use-socket';
import { showError } from '@/utils/toast';

const LiveMatch = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'live' | 'scheduled'>('live');
  const [liveMatches, setLiveMatches] = useState<any[]>([]);
  const [scheduledMatches, setScheduledMatches] = useState<any[]>([]);
  const [liveTournaments, setLiveTournaments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchData = async () => {
    try {
      const [live, scheduled, tourneys] = await Promise.all([
        MatchAPI.getAll('live'),
        MatchAPI.getAll('scheduled'),
        TournamentAPI.getAll(),
      ]);
      const liveList = live.map((m: any) => ({ ...m, id: m._id || m.id }));
      const scheduledList = scheduled.map((m: any) => ({ ...m, id: m._id || m.id }));
      setLiveMatches(liveList);
      setScheduledMatches(scheduledList);
      setLiveTournaments(
        tourneys
          .filter((t: any) => t.status === 'in_progress')
          .map((t: any) => ({ ...t, id: t._id || t.id }))
      );
      // Auto-switch to scheduled tab if no live matches but there are scheduled ones
      if (liveList.length === 0 && scheduledList.length > 0) {
        setActiveTab('scheduled');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  useSocketEvent('feed:score_update', (payload) => {
    setLiveMatches(prev => prev.map(m =>
      (m._id || m.id) === payload.matchId
        ? { ...m, current_score: payload.current_score, serving: payload.serving, status: payload.status }
        : m
    ));
  });

  useSocketEvent('feed:match_created', (match) => {
    const normalized = { ...match, id: match._id || match.id };
    if (normalized.status === 'scheduled') {
      setScheduledMatches(prev =>
        prev.find(m => (m._id || m.id) === normalized.id) ? prev : [normalized, ...prev]
      );
    } else {
      setLiveMatches(prev =>
        prev.find(m => (m._id || m.id) === normalized.id) ? prev : [normalized, ...prev]
      );
    }
  });

  useSocketEvent('feed:match_started', (match) => {
    const id = match._id || match.id;
    setScheduledMatches(prev => prev.filter(m => (m._id || m.id) !== id));
    setLiveMatches(prev => {
      if (prev.find(m => (m._id || m.id) === id)) {
        return prev.map(m => (m._id || m.id) === id ? { ...m, status: 'live' } : m);
      }
      return [{ ...match, id }, ...prev];
    });
  });

  useSocketEvent('feed:match_completed', (match) => {
    setLiveMatches(prev => prev.filter(m => (m._id || m.id) !== String(match._id)));
  });

  useSocketEvent('feed:match_abandoned', (match) => {
    setLiveMatches(prev => prev.filter(m => (m._id || m.id) !== String(match._id)));
  });

  const [starting, setStarting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());

  const currentUserId = useMemo(() => {
    try {
      const profile = localStorage.getItem('userProfile');
      return profile ? JSON.parse(profile)._id : null;
    } catch { return null; }
  }, []);

  const handleDeleteMatch = async (matchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this match permanently? This cannot be undone.')) return;
    setDeleting(matchId);
    try {
      await MatchAPI.delete(matchId);
      setLiveMatches(prev => prev.filter(m => (m._id || m.id) !== matchId));
      setScheduledMatches(prev => prev.filter(m => (m._id || m.id) !== matchId));
    } catch (err: unknown) {
      showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Failed to delete match' : 'Failed to delete match');
    } finally {
      setDeleting(null);
    }
  };

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const handleStartMatch = async (matchId: string) => {
    setStarting(matchId);
    try {
      await MatchAPI.start(matchId);
      setScheduledMatches(prev => prev.filter(m => (m._id || m.id) !== matchId));
      navigate(`/scoring/${matchId}`);
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : 'Could not start match. Please try again.';
      showError(msg);
    } finally {
      setStarting(null);
    }
  };

  const isEligible = (match: any): boolean => {
    if (!match.scheduledAt) return true;
    return new Date(match.scheduledAt) <= now;
  };

  const countdown = (match: any): string => {
    if (!match.scheduledAt) return '';
    const diff = new Date(match.scheduledAt).getTime() - now.getTime();
    if (diff <= 0) return '';
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    if (h > 0) return `in ${h}h ${m}m`;
    return `in ${m}m`;
  };

  const formatScheduled = (match: any): string => {
    if (!match.scheduledAt) return 'Time not set';
    return new Date(match.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const liveItems = useMemo(() => {
    const matches = liveMatches.map(m => ({
      id: m.id, type: 'match', title: m.name,
      p1: m.players?.p1?.name || m.players?.sideA?.[0]?.name || 'Player A',
      p2: m.players?.p2?.name || m.players?.sideB?.[0]?.name || 'Player B',
      score: m.current_score ? `${m.current_score[0]}-${m.current_score[1]}` : '0-0',
      path: `/broadcast/${m.id}`,
    }));
    const tourneys = liveTournaments.map(t => ({
      id: t._id || t.id, type: 'tournament', title: t.name, path: `/tournament/${t._id || t.id}`,
      p1: '', p2: '', score: '',
    }));
    const all = [...matches, ...tourneys];
    if (!query) return all;
    const q = query.toLowerCase();
    return all.filter(i => i.title?.toLowerCase().includes(q) || i.p1?.toLowerCase().includes(q) || i.p2?.toLowerCase().includes(q));
  }, [query, liveMatches, liveTournaments]);

  const filteredScheduled = useMemo(() => {
    if (!query) return scheduledMatches;
    const q = query.toLowerCase();
    return scheduledMatches.filter(m =>
      m.name?.toLowerCase().includes(q) ||
      (m.players?.p1?.name || '').toLowerCase().includes(q) ||
      (m.players?.p2?.name || '').toLowerCase().includes(q) ||
      (m.players?.sideA?.[0]?.name || '').toLowerCase().includes(q)
    );
  }, [query, scheduledMatches]);

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-sky-500 fill-current" />
              <span className="text-xs font-black text-sky-600 uppercase tracking-[0.2em]">Match Hub</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-black text-[#0B1F3A] uppercase italic leading-none">Matches</h1>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative w-full md:w-[380px] lg:w-[420px]">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 pointer-events-none" />
              <Input placeholder="Search Player or Match..." value={query} onChange={e => setQuery(e.target.value)}
                className="h-12 pl-12 bg-white border-[1.5px] border-slate-300 dark:border-slate-600 rounded-xl font-semibold text-sm md:text-base placeholder:text-slate-500 focus:border-sky-500 focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0 shadow-sm transition-all" />
            </div>
            <Button
              onClick={() => navigate('/live-match/create')}
              className="h-12 w-full sm:w-auto px-6 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs md:text-sm uppercase tracking-wider gap-2 shadow-lg hover:bg-sky-500 dark:hover:bg-sky-400 transition-all active:scale-95 shrink-0"
            >
              <Plus className="h-4 w-4" /> Create Match
            </Button>
          </div>
        </div>
        <div className="flex gap-3 md:max-w-md">
          <button onClick={() => setActiveTab('live')}
            className={cn('flex-1 py-3.5 px-5 rounded-xl text-xs md:text-sm font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2.5',
              activeTab === 'live' ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-lg' : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500')}>
            <Radio className={cn('h-4 w-4', activeTab === 'live' ? 'text-red-400 animate-pulse' : 'text-slate-400')} />
            Live
            {liveMatches.length > 0 && <span className="bg-red-500 text-white rounded-full px-2 py-0.5 text-xs font-black leading-none">{liveMatches.length}</span>}
          </button>
          <button onClick={() => setActiveTab('scheduled')}
            className={cn('flex-1 py-3.5 px-5 rounded-xl text-xs md:text-sm font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2.5',
              activeTab === 'scheduled' ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-lg' : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500')}>
            <Calendar className="h-4 w-4" />
            Scheduled
            {scheduledMatches.length > 0 && (
              <span className={cn('rounded-full px-2 py-0.5 text-xs font-black leading-none', activeTab === 'scheduled' ? 'bg-sky-500 text-white' : 'bg-slate-200 text-slate-700')}>
                {scheduledMatches.length}
              </span>
            )}
          </button>
        </div>
        {isLoading ? (
          <div className="py-32 flex flex-col items-center justify-center gap-4">
            <Loader2 className="h-10 w-10 text-sky-500 animate-spin" />
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Checking the court...</p>
          </div>
        ) : activeTab === 'live' ? (
          <>
          {/* Mobile live cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            <AnimatePresence mode="popLayout">
              {liveItems.length > 0 ? liveItems.map(item => (
                <motion.div layout key={item.id} onClick={() => navigate(item.path)} className="app-card p-6 flex flex-col gap-6 cursor-pointer">
                  <div className="flex justify-between items-start">
                    <Badge className={cn('text-white border-none text-[9px] font-black uppercase px-3 h-6', item.type === 'match' ? 'bg-[#0B1F3A]' : 'bg-sky-500')}>
                      {item.type === 'match' ? 'Match' : 'Tournament'}
                    </Badge>
                    <div className="flex items-center gap-2">
                      {item.type === 'match' && currentUserId && liveMatches.find(m => (m._id || m.id) === item.id)?.createdBy && String(liveMatches.find(m => (m._id || m.id) === item.id)?.createdBy) === String(currentUserId) && (
                        <button
                          onClick={(e) => handleDeleteMatch(item.id, e)}
                          disabled={deleting === item.id}
                          className="h-6 w-6 flex items-center justify-center rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          {deleting === item.id
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <Trash2 className="h-3 w-3" />}
                        </button>
                      )}
                      <Radio className="h-3 w-3 text-red-500 animate-pulse" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <p className="text-[9px] font-black text-sky-600 uppercase tracking-widest">{item.title}</p>
                      {item.type === 'match' ? (
                        <div className="font-black text-lg text-[#0B1F3A] uppercase italic leading-none">
                          {item.p1}<br /><span className="text-sky-500 opacity-20 text-xs">VS</span><br />{item.p2}
                        </div>
                      ) : (
                        <div className="font-black text-xl text-[#0B1F3A] uppercase italic leading-none">{item.title}</div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-4">
                      {item.type === 'match' && <span className="text-4xl font-black font-mono text-sky-600">{item.score}</span>}
                      <Button className="h-12 w-12 rounded-xl bg-[#0B1F3A] text-white border-none">
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )) : (
                <div className="py-16 text-center border-2 border-dashed rounded-3xl bg-white/50 border-slate-200 space-y-4">
                  <Activity className="h-10 w-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-black text-slate-400 uppercase tracking-widest italic">No live matches right now</p>
                  <Button
                    onClick={() => navigate('/live-match/create')}
                    className="h-11 px-5 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs uppercase tracking-wider gap-2 hover:bg-sky-500"
                  >
                    <Plus className="h-4 w-4" /> Create Match
                  </Button>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop live card grid */}
          <div className="hidden md:block">
            {liveItems.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                {liveItems.map(item => {
                  const canDelete = item.type === 'match' && currentUserId && liveMatches.find(m => (m._id || m.id) === item.id)?.createdBy && String(liveMatches.find(m => (m._id || m.id) === item.id)?.createdBy) === String(currentUserId);
                  return (
                    <div
                      key={item.id}
                      onClick={() => navigate(item.path)}
                      className="app-card p-6 flex flex-col justify-between gap-5 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all group"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <Badge className={cn('text-white border-none text-xs font-black uppercase px-3 h-7 inline-flex items-center', item.type === 'match' ? 'bg-[#0B1F3A] dark:bg-sky-600' : 'bg-sky-500')}>
                            <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse mr-2" />
                            {item.type === 'match' ? 'Live Match' : 'Live Circuit'}
                          </Badge>
                          {canDelete ? (
                            <Button
                              size="icon"
                              variant="outline"
                              aria-label="Delete match"
                              onClick={(e) => handleDeleteMatch(item.id, e)}
                              disabled={deleting === item.id}
                              className="h-9 w-9 rounded-xl border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                            >
                              {deleting === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          ) : (
                            <Radio className="h-4 w-4 text-red-500 animate-pulse" />
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-xs font-black text-sky-600 dark:text-sky-400 uppercase tracking-widest truncate">
                            {item.title}
                          </p>
                          {item.type === 'match' ? (
                            <div className="flex items-center justify-between gap-4 pt-1">
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-lg font-black text-foreground uppercase italic truncate leading-tight">
                                  {item.p1}
                                </p>
                                <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest">vs</p>
                                <p className="text-lg font-black text-foreground uppercase italic truncate leading-tight">
                                  {item.p2}
                                </p>
                              </div>
                              <span className="shrink-0 inline-flex items-center justify-center bg-[#0B1F3A] text-sky-400 font-mono font-black text-2xl px-4 py-3 rounded-2xl min-w-[88px] shadow-sm">
                                {item.score}
                              </span>
                            </div>
                          ) : (
                            <div className="pt-1 space-y-1">
                              <h3 className="text-2xl font-black text-foreground uppercase italic leading-tight line-clamp-2 group-hover:text-sky-500 transition-colors">
                                {item.title}
                              </h3>
                              <p className="text-sm font-medium text-muted-foreground">
                                Tournament currently in progress
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      <Button className="w-full h-11 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white text-xs font-black uppercase tracking-wider gap-2">
                        <Play className="h-4 w-4 fill-current" />
                        {item.type === 'match' ? 'Watch Live' : 'Open Tournament'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="app-card py-20 text-center space-y-4">
                <Activity className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">No live matches right now</p>
                <Button
                  onClick={() => navigate('/live-match/create')}
                  className="h-11 px-6 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs uppercase tracking-wider gap-2 hover:bg-sky-500"
                >
                  <Plus className="h-4 w-4" /> Create Match
                </Button>
              </div>
            )}
          </div>
          </>
        ) : (
          <>
          {/* Mobile scheduled cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            <AnimatePresence mode="popLayout">
              {filteredScheduled.length > 0 ? filteredScheduled.map(match => {
                const eligible = isEligible(match);
                const p1 = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
                const p2 = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
                return (
                  <motion.div layout key={match.id} className="app-card p-6 space-y-4">
                    <div className="flex justify-between items-start">
                      <Badge className="bg-sky-100 text-sky-700 border-none text-[9px] font-black uppercase px-3 h-6">Scheduled</Badge>
                      {eligible && <Badge className="bg-emerald-100 text-emerald-700 border-none text-[9px] font-black uppercase px-3 h-6">Ready</Badge>}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[9px] font-black text-sky-600 uppercase tracking-widest">{match.name}</p>
                      <p className="font-black text-lg text-[#0B1F3A] uppercase italic leading-tight">
                        {p1} <span className="text-slate-300 text-sm font-normal">vs</span> {p2}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      <span className="flex items-center gap-1.5"><Calendar className="h-3 w-3 text-sky-400" />{formatScheduled(match)}</span>
                      {match.court && <span className="flex items-center gap-1.5"><Clock className="h-3 w-3 text-sky-400" />Court {match.court}</span>}
                    </div>
                  <div className="pt-3 border-t border-slate-50 flex gap-3">
                      <Button onClick={() => navigate(`/scoring/${match.id}`)} variant="outline"
                        className="flex-1 h-11 rounded-xl font-black text-[10px] uppercase border-slate-200 bg-white">
                        View
                      </Button>
                      {currentUserId && match.createdBy && String(match.createdBy) === String(currentUserId) && (
                        <Button
                          onClick={(e) => handleDeleteMatch(match.id, e)}
                          disabled={deleting === match.id}
                          variant="outline"
                          className="h-11 w-11 rounded-xl border-red-100 bg-white text-red-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors p-0"
                        >
                          {deleting === match.id
                            ? <Loader2 className="h-4 w-4 animate-spin" />
                            : <Trash2 className="h-4 w-4" />}
                        </Button>
                      )}
                      {currentUserId && match.createdBy && String(match.createdBy) === String(currentUserId) && (
                        <Button
                          onClick={() => handleStartMatch(match.id)}
                          disabled={starting === match.id}
                          className={cn(
                            'flex-1 h-11 rounded-xl font-black text-[10px] uppercase gap-2 transition-all',
                            'bg-[#0B1F3A] text-white hover:bg-sky-500'
                          )}>
                          {starting === match.id
                            ? <Loader2 className="h-4 w-4 animate-spin" />
                            : eligible
                              ? <><Play className="h-4 w-4 fill-current" /> Start Now</>
                              : <><Play className="h-4 w-4 fill-current" /> Start Early</>
                          }
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              }) : (
                <div className="py-20 text-center border-2 border-dashed rounded-3xl bg-white/50 border-slate-200">
                  <Calendar className="h-10 w-10 text-slate-200 mx-auto mb-3" />
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">No scheduled matches</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop scheduled card grid */}
          <div className="hidden md:block">
            {filteredScheduled.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                {filteredScheduled.map(match => {
                  const eligible = isEligible(match);
                  const p1 = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
                  const p2 = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
                  const isOwner = currentUserId && match.createdBy && String(match.createdBy) === String(currentUserId);
                  return (
                    <div
                      key={match.id}
                      className="app-card p-6 flex flex-col justify-between gap-5 hover:border-sky-500/50 hover:shadow-md transition-all"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border-none text-xs font-black uppercase px-2.5 h-6">
                              Scheduled
                            </Badge>
                            {eligible && (
                              <Badge className="bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-none text-xs font-black uppercase px-2.5 h-6">
                                Ready
                              </Badge>
                            )}
                          </div>
                          {isOwner && (
                            <Button
                              onClick={(e) => handleDeleteMatch(match.id, e)}
                              disabled={deleting === match.id}
                              size="icon"
                              variant="outline"
                              aria-label="Delete scheduled match"
                              className="h-9 w-9 rounded-xl border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                            >
                              {deleting === match.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-xs font-black text-sky-600 dark:text-sky-400 uppercase tracking-widest truncate">
                            {match.name}
                          </p>
                          <p className="text-lg font-black text-foreground uppercase italic leading-tight">
                            {p1} <span className="text-muted-foreground font-semibold not-italic text-sm mx-1">vs</span> {p2}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-bold text-muted-foreground pt-1">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-sky-500" />
                            {formatScheduled(match)}
                          </span>
                          {match.court && (
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-sky-500" />
                              Court {match.court}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-3 border-t border-border">
                        <Button
                          onClick={() => navigate(`/scoring/${match.id}`)}
                          variant="outline"
                          className="flex-1 h-10 rounded-xl text-xs font-black uppercase tracking-wider"
                        >
                          View
                        </Button>
                        {isOwner && (
                          <Button
                            onClick={() => handleStartMatch(match.id)}
                            disabled={starting === match.id}
                            className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white text-xs font-black uppercase tracking-wider gap-1.5"
                          >
                            {starting === match.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                            {eligible ? 'Start Now' : 'Start Early'}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="app-card py-20 text-center">
                <Calendar className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">No scheduled matches</p>
              </div>
            )}
          </div>
          </>
        )}
      </main>
    </div>
  );
};

export default LiveMatch;
