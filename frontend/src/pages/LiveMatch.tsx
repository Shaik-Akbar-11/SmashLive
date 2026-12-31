import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import {
  Activity,
  Plus,
  Search,
  Zap,
  Radio,
  Loader2,
  Calendar,
  AlertCircle,
  RefreshCw,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { canDeleteMatchUi, getMatchUrl } from '@/utils/publicUrl';
import { MatchAPI, TournamentAPI } from '@/services/api';
import { useSocketEvent, useSocketStatus } from '@/hooks/use-socket';
import { showError } from '@/utils/toast';
import { MatchCard } from '@/components/cards/MatchCard';
import { TournamentCard } from '@/components/cards/TournamentCard';
import { MatchResultCardModal } from '@/components/share/MatchResultCardModal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const LiveMatch = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'live' | 'scheduled' | 'completed'>('live');
  const [liveMatches, setLiveMatches] = useState<any[]>([]);
  const [scheduledMatches, setScheduledMatches] = useState<any[]>([]);
  const [completedMatches, setCompletedMatches] = useState<any[]>([]);
  const [liveTournaments, setLiveTournaments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shareMatch, setShareMatch] = useState<any | null>(null);
  const { connected, connectionState, isDelayed, lastSyncedAt } = useSocketStatus();
  const { user: authUser, status: authStatus } = useAuth();
  const currentUserId = authUser?._id || null;
  const prevConnectedRef = useRef(connected);
  const lastAuthUserIdRef = useRef<string | null | undefined>(undefined);

  const fetchData = useCallback(async () => {
    setLoadError(null);
    try {
      const [live, scheduled, completed, tourneys] = await Promise.all([
        MatchAPI.getAll('live'),
        MatchAPI.getAll('scheduled'),
        MatchAPI.getAll('completed'),
        TournamentAPI.getAll(),
      ]);
      const liveList = live.map((m: any) => ({ ...m, id: m._id || m.id }));
      const scheduledList = scheduled.map((m: any) => ({ ...m, id: m._id || m.id }));
      const completedList = completed.slice(0, 24).map((m: any) => ({ ...m, id: m._id || m.id }));
      setLiveMatches(liveList);
      setScheduledMatches(scheduledList);
      setCompletedMatches(completedList);
      setLiveTournaments(
        tourneys
          .filter((t: any) => t.status === 'in_progress')
          .map((t: any) => ({ ...t, id: t._id || t.id }))
      );
      if (liveList.length === 0 && scheduledList.length > 0 && tourneys.every((t: any) => t.status !== 'in_progress')) {
        setActiveTab('scheduled');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load matches right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Wait until auth restoration settles once so capabilities reflect the signed-in user
    if (authStatus === 'initializing') return;
    if (lastAuthUserIdRef.current === currentUserId) return;
    lastAuthUserIdRef.current = currentUserId;
    fetchData();
  }, [authStatus, currentUserId, fetchData]);

  // Recover authoritative state automatically after reconnect (false -> true)
  useEffect(() => {
    const wasConnected = prevConnectedRef.current;
    prevConnectedRef.current = connected;
    if (!wasConnected && connected && !isLoading) {
      fetchData();
    }
  }, [connected, isLoading, fetchData]);

  // Lightweight HTTP polling fallback while real-time socket is disconnected (stops on connect or hidden tab)
  useEffect(() => {
    if (connected || isLoading) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchData();
    }, 15_000);
    return () => clearInterval(interval);
  }, [connected, isLoading, fetchData]);

  useSocketEvent('feed:score_update', (payload) => {
    setLiveMatches((prev) =>
      prev.map((m) => {
        if ((m._id || m.id) !== payload.matchId) return m;
        // Reject stale score updates when version is tracked
        const curV = Number(m.scoreVersion) || 0;
        const incomingV = typeof payload.scoreVersion === 'number' ? payload.scoreVersion : curV;
        if (incomingV < curV) return m;
        return {
          ...m,
          current_score: payload.current_score,
          sets_won: payload.sets_won ?? m.sets_won,
          current_game: payload.current_game ?? m.current_game,
          game_scores: payload.game_scores ?? m.game_scores,
          serving: payload.serving,
          status: payload.status,
          scoreVersion: incomingV,
        };
      })
    );
  });

  useSocketEvent('feed:match_created', (match) => {
    const normalized = { ...match, id: match._id || match.id };
    if (normalized.status === 'scheduled') {
      setScheduledMatches((prev) =>
        prev.find((m) => (m._id || m.id) === normalized.id) ? prev : [normalized, ...prev]
      );
    } else if (normalized.status === 'live') {
      setLiveMatches((prev) =>
        prev.find((m) => (m._id || m.id) === normalized.id) ? prev : [normalized, ...prev]
      );
    }
  });

  useSocketEvent('feed:match_started', (match) => {
    const id = match._id || match.id;
    setScheduledMatches((prev) => prev.filter((m) => (m._id || m.id) !== id));
    setLiveMatches((prev) => {
      if (prev.find((m) => (m._id || m.id) === id)) {
        return prev.map((m) => ((m._id || m.id) === id ? { ...m, ...match, id, status: 'live' } : m));
      }
      return [{ ...match, id }, ...prev];
    });
  });

  useSocketEvent('feed:match_completed', (match) => {
    const id = String(match._id || match.id);
    setLiveMatches((prev) => prev.filter((m) => String(m._id || m.id) !== id));
    setCompletedMatches((prev) =>
      prev.find((m) => String(m._id || m.id) === id) ? prev : [{ ...match, id }, ...prev].slice(0, 24)
    );
  });

  useSocketEvent('feed:match_abandoned', (match) => {
    const id = String(match._id || match.id);
    setLiveMatches((prev) => prev.filter((m) => String(m._id || m.id) !== id));
  });

  const [starting, setStarting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [now, setNow] = useState(new Date());

  // Strictly trust backend-computed match capabilities (fail closed while loading or unauthenticated)
  const canScoreMatch = (m: any) => Boolean(m?.capabilities?.canScore);
  const canStartMatch = (m: any) => Boolean(m?.capabilities?.canStartMatch);

  const handleDeleteMatch = (matchId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteTargetId(matchId);
  };

  const confirmDeleteMatch = async (matchId: string) => {
    setDeleting(matchId);
    try {
      await MatchAPI.delete(matchId);
      setLiveMatches((prev) => prev.filter((m) => (m._id || m.id) !== matchId));
      setScheduledMatches((prev) => prev.filter((m) => (m._id || m.id) !== matchId));
      setCompletedMatches((prev) => prev.filter((m) => (m._id || m.id) !== matchId));
    } catch (err: unknown) {
      showError(
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Failed to delete match'
      );
      // Refresh authoritative server state in case the match lifecycle changed concurrently
      fetchData().catch(() => {});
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
      setScheduledMatches((prev) => prev.filter((m) => (m._id || m.id) !== matchId));
      navigate(`/scoring/${matchId}`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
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

  const matchesQuery = useCallback(
    (m: any) => {
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        m.name?.toLowerCase().includes(q) ||
        (m.players?.p1?.name || '').toLowerCase().includes(q) ||
        (m.players?.p2?.name || '').toLowerCase().includes(q) ||
        (m.players?.sideA || []).some((p: any) => p?.name?.toLowerCase().includes(q)) ||
        (m.players?.sideB || []).some((p: any) => p?.name?.toLowerCase().includes(q))
      );
    },
    [query]
  );

  const filteredLive = useMemo(() => liveMatches.filter(matchesQuery), [liveMatches, matchesQuery]);
  const filteredLiveTourneys = useMemo(
    () =>
      !query.trim()
        ? liveTournaments
        : liveTournaments.filter((t) => (t.name || '').toLowerCase().includes(query.trim().toLowerCase())),
    [liveTournaments, query]
  );
  const filteredScheduled = useMemo(() => scheduledMatches.filter(matchesQuery), [scheduledMatches, matchesQuery]);
  const filteredCompleted = useMemo(() => completedMatches.filter(matchesQuery), [completedMatches, matchesQuery]);

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-sky-500 fill-current" />
                <span className="text-xs font-black text-sky-600 uppercase tracking-[0.2em]">Match Hub</span>
              </div>
              {!isLoading && connectionState === 'offline' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">
                  <WifiOff className="h-3 w-3" /> Offline — showing last synced scores
                </span>
              )}
              {!isLoading && connectionState !== 'offline' && isDelayed && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                  <RefreshCw className="h-3 w-3 animate-spin" /> Live updates delayed — syncing automatically
                </span>
              )}
            </div>
            <h1 className="text-3xl md:text-5xl font-black text-[#0B1F3A] uppercase italic leading-none">
              Matches
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative w-full md:w-[360px] lg:w-[400px]">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 pointer-events-none" />
              <Input
                placeholder="Search Player or Match..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-12 pl-12 bg-white border-[1.5px] border-slate-300 dark:border-slate-600 rounded-xl font-semibold text-sm md:text-base placeholder:text-slate-500 focus:border-sky-500 focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0 shadow-sm transition-all"
              />
            </div>
            <Button
              onClick={() => navigate('/live-match/create')}
              className="h-12 w-full sm:w-auto px-6 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs md:text-sm uppercase tracking-wider gap-2 shadow-lg hover:bg-sky-500 dark:hover:bg-sky-400 transition-all active:scale-95 shrink-0"
            >
              <Plus className="h-4 w-4" /> Create Match
            </Button>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide md:max-w-xl">
          <button
            onClick={() => setActiveTab('live')}
            className={cn(
              'flex-1 min-w-[120px] py-3 px-4 rounded-xl text-xs md:text-sm font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2',
              activeTab === 'live'
                ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-lg'
                : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500'
            )}
          >
            <Radio className={cn('h-4 w-4', activeTab === 'live' ? 'text-red-400 animate-pulse' : 'text-slate-400')} />
            Live
            {liveMatches.length > 0 && (
              <span className="bg-red-500 text-white rounded-full px-2 py-0.5 text-xs font-black leading-none">
                {liveMatches.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('scheduled')}
            className={cn(
              'flex-1 min-w-[130px] py-3 px-4 rounded-xl text-xs md:text-sm font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2',
              activeTab === 'scheduled'
                ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-lg'
                : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500'
            )}
          >
            <Calendar className="h-4 w-4" />
            Scheduled
            {scheduledMatches.length > 0 && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-black leading-none',
                  activeTab === 'scheduled' ? 'bg-sky-400 text-[#0B1F3A]' : 'bg-slate-200 text-slate-700'
                )}
              >
                {scheduledMatches.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('completed')}
            className={cn(
              'flex-1 min-w-[130px] py-3 px-4 rounded-xl text-xs md:text-sm font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2',
              activeTab === 'completed'
                ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-lg'
                : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500'
            )}
          >
            <CheckCircle2 className="h-4 w-4" />
            Completed
            {completedMatches.length > 0 && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-black leading-none',
                  activeTab === 'completed' ? 'bg-emerald-400 text-[#0B1F3A]' : 'bg-slate-200 text-slate-700'
                )}
              >
                {completedMatches.length}
              </span>
            )}
          </button>
        </div>

        {isLoading ? (
          <div className="py-28 flex flex-col items-center justify-center gap-4">
            <Loader2 className="h-10 w-10 text-sky-500 animate-spin" />
            <p className="text-xs font-black text-muted-foreground uppercase tracking-widest">
              Checking the court...
            </p>
          </div>
        ) : loadError ? (
          <div className="app-card py-20 px-6 text-center space-y-4">
            <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-black text-foreground uppercase italic">Could Not Load Matches</p>
              <p className="text-xs font-medium text-muted-foreground">{loadError}</p>
            </div>
            <Button
              onClick={() => { setIsLoading(true); fetchData(); }}
              className="h-10 px-5 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-black uppercase tracking-wider gap-2"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        ) : activeTab === 'live' ? (
          <div className="space-y-6">
            {filteredLive.length > 0 || filteredLiveTourneys.length > 0 ? (
              <>
                {filteredLive.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
                    {filteredLive.map((m) => (
                      <MatchCard
                        key={m.id}
                        match={m}
                        variant="live"
                        canScore={canScoreMatch(m)}
                        canDelete={canDeleteMatchUi(m, currentUserId)}
                        isDeleting={deleting === m.id}
                        disconnected={connectionState === 'offline' && isDelayed}
                        lastSyncedAt={lastSyncedAt}
                        onPrimaryAction={() => navigate(`/broadcast/${m.id}`)}
                        onSecondaryAction={() => navigate(`/scoring/${m.id}`)}
                        onDelete={(e) => handleDeleteMatch(m.id, e)}
                      />
                    ))}
                  </div>
                )}

                {filteredLiveTourneys.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-xs font-black text-muted-foreground uppercase tracking-widest px-1">
                      Ongoing Tournaments
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
                      {filteredLiveTourneys.map((t) => (
                        <TournamentCard
                          key={t.id}
                          tournament={t}
                          onView={() => navigate(`/tournament/${t.id}`)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="app-card py-20 text-center space-y-4 border-2 border-dashed">
                <Activity className="h-10 w-10 text-muted-foreground/30 mx-auto" />
                <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">
                  No live matches right now
                </p>
                <Button
                  onClick={() => navigate('/live-match/create')}
                  className="h-11 px-6 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs uppercase tracking-wider gap-2 hover:bg-sky-500"
                >
                  <Plus className="h-4 w-4" /> Create Match
                </Button>
              </div>
            )}
          </div>
        ) : activeTab === 'scheduled' ? (
          filteredScheduled.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
              {filteredScheduled.map((m) => (
                <MatchCard
                  key={m.id}
                  match={m}
                  variant="scheduled"
                  canScore={canStartMatch(m)}
                  canDelete={canDeleteMatchUi(m, currentUserId)}
                  isDeleting={deleting === m.id}
                  isStarting={starting === m.id}
                  isEligible={isEligible(m)}
                  onPrimaryAction={() => navigate(`/match/${m.id}`)}
                  onSecondaryAction={() => handleStartMatch(m.id)}
                  onDelete={(e) => handleDeleteMatch(m.id, e)}
                />
              ))}
            </div>
          ) : (
            <div className="app-card py-20 text-center border-2 border-dashed space-y-3">
              <Calendar className="h-10 w-10 text-muted-foreground/30 mx-auto" />
              <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">
                No scheduled matches
              </p>
            </div>
          )
        ) : filteredCompleted.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
            {filteredCompleted.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                variant="completed"
                canDelete={canDeleteMatchUi(m, currentUserId)}
                isDeleting={deleting === m.id}
                onPrimaryAction={() => navigate(`/match/${m.id}`)}
                onShare={() => setShareMatch(m)}
                onDelete={(e) => handleDeleteMatch(m.id, e)}
              />
            ))}
          </div>
        ) : (
          <div className="app-card py-20 text-center border-2 border-dashed space-y-3">
            <CheckCircle2 className="h-10 w-10 text-muted-foreground/30 mx-auto" />
            <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">
              No completed matches yet
            </p>
          </div>
        )}
      </main>

      {shareMatch && (
        <MatchResultCardModal
          open={Boolean(shareMatch)}
          onClose={() => setShareMatch(null)}
          match={shareMatch}
          shareUrl={getMatchUrl(shareMatch.id || shareMatch._id)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => { if (!open) setDeleteTargetId(null); }}
        title="Delete uncommitted match?"
        description={(() => {
          const t = [...liveMatches, ...scheduledMatches, ...completedMatches].find(
            (m) => (m._id || m.id) === deleteTargetId
          );
          if (!t) {
            return 'Only eligible draft or uncommitted scheduled matches may be deleted. This action cannot be undone.';
          }
          const p1 = t.players?.p1?.name || t.players?.sideA?.[0]?.name || 'Side A';
          const p2 = t.players?.p2?.name || t.players?.sideB?.[0]?.name || 'Side B';
          const when = t.scheduledAt ? ` · Scheduled ${new Date(t.scheduledAt).toLocaleString()}` : '';
          return `This permanently removes "${t.name || 'Untitled Match'}" (${p1} vs ${p2}${when}) and any pending invitations. Live, completed, and tournament matches cannot be deleted.`;
        })()}
        confirmLabel="Delete Match"
        destructive
        onConfirm={() => {
          if (deleteTargetId) return confirmDeleteMatch(deleteTargetId);
        }}
      />
    </div>
  );
};

export default LiveMatch;
