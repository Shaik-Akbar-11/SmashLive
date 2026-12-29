import React, { useState, useEffect, useMemo, useRef } from 'react';
import Navbar from '@/components/layout/Navbar';
import PremiumScoreboard from '@/components/broadcast/PremiumScoreboard';
import CommentaryFeed from '@/components/broadcast/CommentaryFeed';
import MatchStatGrid from '@/components/broadcast/MatchStatGrid';
import ScoreProgressionChart from '@/components/broadcast/ScoreProgressionChart';
import { Button } from '@/components/ui/button';
import { Trophy, Activity, Zap, Bell, Check, Loader2, ChevronLeft, MessageCircle, Sparkles, WifiOff } from 'lucide-react';
import { MatchResultCardModal } from '@/components/share/MatchResultCardModal';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useParams, useNavigate } from 'react-router-dom';
import { MatchAPI } from '@/services/api';
import { getSocket } from '@/hooks/use-socket';
import { analyzeMatch, formatMatchSideName } from '@/utils/commentaryEngine';
import { useSmartBack } from '@/hooks/use-smart-back';
import { getBroadcastUrl } from '@/utils/publicUrl';

// ── Component ──────────────────────────────────────────────────────────────
const LiveBroadcast = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack = useSmartBack('/live-match/active');
  const [isFollowing, setIsFollowing]   = useState(false);
  const [matchData, setMatchData]       = useState<any>(null);
  const [loading, setLoading]           = useState(true);
  const [connected, setConnected]       = useState(false);
  const [showCardModal, setShowCardModal] = useState(false);
  const socketRef = useRef<ReturnType<typeof getSocket> | null>(null);

  const { user: authUser, status: authStatus } = useAuth();
  const authUserId = authUser?._id || null;
  const mergeWithCapabilities = (next: any, prev: any) =>
    next && !next.capabilities && prev?.capabilities
      ? { ...next, capabilities: prev.capabilities }
      : next;

  useEffect(() => {
    if (!id) return;
    if (authStatus === 'initializing') return;

    // ── 1. Initial fetch (re-runs when auth settles so capabilities reflect the signed-in user) ──
    MatchAPI.getById(id)
      .then(data => setMatchData(data))
      .catch(() => {})
      .finally(() => setLoading(false));

    // ── 2. Socket.IO — join match room ─────────────────────────────────────
    const socket = getSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
      socket.emit('match:join', id);
      MatchAPI.getById(id)
        .then(data => setMatchData((prev: any) => mergeWithCapabilities(data, prev)))
        .catch(() => {});
    };
    const handleDisconnect = () => setConnected(false);
    const handleState = (data: any) => {
      setMatchData((prev: any) => mergeWithCapabilities(data, prev));
      setLoading(false);
    };
    const handleScoreUpdate = (payload: any) => {
      if ((payload.matchId || payload._id) !== id) return;
      setMatchData((prev: any) => {
        if (!prev) return payload;
        if (
          typeof payload.scoreVersion === 'number' &&
          typeof prev.scoreVersion === 'number' &&
          payload.scoreVersion < prev.scoreVersion
        ) {
          return prev;
        }
        const update: any = {};
        if (payload.current_score !== undefined) update.current_score = payload.current_score;
        if (payload.sets_won !== undefined && Array.isArray(payload.sets_won) &&
            payload.sets_won[0] <= 5 && payload.sets_won[1] <= 5) {
          update.sets_won = payload.sets_won;
        }
        if (payload.current_game !== undefined) update.current_game = payload.current_game;
        if (payload.game_scores !== undefined) update.game_scores = payload.game_scores;
        if (payload.serving !== undefined) update.serving = payload.serving;
        if (payload.status !== undefined) update.status = payload.status;
        if (payload.winner !== undefined) update.winner = payload.winner;
        if (typeof payload.scoreVersion === 'number') update.scoreVersion = payload.scoreVersion;
        return { ...prev, ...update };
      });
    };
    const handleStarted = (data: any) => {
      if (String(data?._id) === id) setMatchData((prev: any) => mergeWithCapabilities(data, prev));
    };
    const handleCompleted = (data: any) => {
      if (String(data?._id) === id) setMatchData((prev: any) => mergeWithCapabilities(data, prev));
    };

    socket.emit('match:join', id);
    setConnected(socket.connected);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('match:state', handleState);
    socket.on('score:update', handleScoreUpdate);
    socket.on('match:started', handleStarted);
    socket.on('match:completed', handleCompleted);

    return () => {
      socket.emit('match:leave', id);
      socket.off('match:state', handleState);
      socket.off('score:update', handleScoreUpdate);
      socket.off('match:started', handleStarted);
      socket.off('match:completed', handleCompleted);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, [id, authStatus, authUserId]);

  // ── Derived values ─────────────────────────────────────────────────────
  const p1Name = formatMatchSideName(matchData?.players, 1);
  const p2Name = formatMatchSideName(matchData?.players, 2);
  const rawSetsWon = matchData?.sets_won;
  const setsWon: [number, number] = (
    Array.isArray(rawSetsWon) && rawSetsWon.length >= 2 &&
    Number.isInteger(rawSetsWon[0]) && Number.isInteger(rawSetsWon[1]) &&
    rawSetsWon[0] >= 0 && rawSetsWon[0] <= 5 &&
    rawSetsWon[1] >= 0 && rawSetsWon[1] <= 5
  ) ? [rawSetsWon[0], rawSetsWon[1]] : [0, 0];
  const serving = (matchData?.serving as 1 | 2) || 1;
  const gameScores: any[] = matchData?.game_scores || [];
  const isDone  = matchData?.status === 'completed';

  // Strictly trust server-computed scoring capability (fails closed for spectators/unrelated users)
  const canScore = Boolean(matchData?.capabilities?.canScore) && !isDone;

  // For completed matches show last game score, not the reset 0-0
  const rawScore = (matchData?.current_score as [number, number]) || [0, 0];
  const lastGame = gameScores[gameScores.length - 1];
  const score: [number, number] = isDone && lastGame
    ? [lastGame.scoreA, lastGame.scoreB]
    : rawScore;

  const intel = useMemo(() => analyzeMatch(matchData), [matchData]);

  // Keep loading guard strictly AFTER all hooks
  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 className="animate-spin text-sky-500 h-10 w-10" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />

      {/* Header */}
      <div className="bg-card border-b border-border py-5 px-4 sm:px-6 lg:px-8 xl:px-10">
        <div className="w-full space-y-4">
        <div className="flex items-center justify-between">
          <Button onClick={goBack} variant="outline" className="h-9 px-3 font-semibold text-xs rounded-lg md:hidden">
            <ChevronLeft className="mr-1 h-3.5 w-3.5" /> Back
          </Button>
          <div className="flex items-center gap-2">
            <div className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/40')} />
            <span className="text-xs font-medium text-muted-foreground">
              {connected ? 'Live' : 'Connecting...'}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2.5 text-foreground">
            <Trophy className="h-5 w-5 text-sky-500 shrink-0" />
            <span className="truncate">{matchData?.name || 'Live Match'}</span>
          </h1>
          <div className="flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
            <span>Court {matchData?.court || '--'}</span>
            <span className="h-1 w-1 bg-border rounded-full" />
            <span className={cn('font-semibold', isDone ? 'text-foreground' : 'text-red-500')}>
              {isDone ? 'Match ended' : 'Live broadcast'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {canScore && (
            <Button
              onClick={() => navigate(`/scoring/${id}`)}
              className="flex-1 min-w-[130px] h-10 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-2 hover:bg-[#132d52] dark:hover:bg-sky-600 transition-colors"
            >
              <Zap className="h-4 w-4" /> Score Match
            </Button>
          )}
          <Button
            onClick={() => setIsFollowing(f => !f)}
            variant="outline"
            className={cn(
              'flex-1 min-w-[110px] h-10 rounded-lg text-xs font-semibold gap-2',
              isFollowing ? 'bg-sky-500 hover:bg-sky-600 text-white border-sky-500' : 'border-border'
            )}
          >
            {isFollowing ? <Check className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            {isFollowing ? 'Following' : 'Notify'}
          </Button>
          <Button
            onClick={() => setShowCardModal(true)}
            variant={canScore ? 'outline' : 'default'}
            className={cn(
              'flex-1 min-w-[130px] h-10 rounded-lg font-semibold text-xs gap-2',
              canScore
                ? 'border-border'
                : 'bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white'
            )}
          >
            <Sparkles className="h-4 w-4" /> Result Card
          </Button>
          <Button
            onClick={() => {
              const p1 = matchData?.players?.p1?.name || matchData?.players?.sideA?.[0]?.name || 'Side A';
              const p2 = matchData?.players?.p2?.name || matchData?.players?.sideB?.[0]?.name || 'Side B';
              const sc = score || [0, 0];
              const url = getBroadcastUrl(id || '');
              const text = `🏸 LIVE: ${matchData?.name || 'SmashLive Match'}\n${p1} ${sc[0]}-${sc[1]} ${p2}\nWatch live: ${url}`;
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
            }}
            className="flex-1 min-w-[110px] h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-2"
          >
            <MessageCircle className="h-4 w-4" /> Share
          </Button>
        </div>
        </div>
      </div>

      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-8">

        {/* Scoreboard */}
        <section>
          <PremiumScoreboard
            p1={{ name: p1Name, country: matchData?.players?.p1?.state || '', flag: '🏸', sets: [Number(Array.isArray(setsWon) ? setsWon[0] : 0) || 0] }}
            p2={{ name: p2Name, country: matchData?.players?.p2?.state || '', flag: '🏸', sets: [Number(Array.isArray(setsWon) ? setsWon[1] : 0) || 0] }}
            currentScore={score}
            serving={serving}
          />
        </section>

        {/* Game score history */}
        {gameScores.length > 0 && (
          <section className="space-y-2.5">
            <p className="text-xs font-semibold text-muted-foreground px-0.5">
              {isDone ? 'Final Scores' : 'Game Scores'}
            </p>
            <div className="flex gap-2.5 flex-wrap">
              {gameScores.map((g: any, i: number) => {
                const diff = Math.abs(g.scoreA - g.scoreB);
                const aWon = g.scoreA > g.scoreB;
                return (
                  <div key={i} className="bg-card border border-border rounded-xl px-4 py-2.5 space-y-0.5">
                    <p className="text-xs font-medium text-muted-foreground">Game {i + 1}</p>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <span className={cn('text-sm font-bold', aWon ? 'text-sky-600 dark:text-sky-400' : 'text-muted-foreground')}>{g.scoreA}</span>
                      <span className="text-xs text-muted-foreground/60">–</span>
                      <span className={cn('text-sm font-bold', !aWon ? 'text-sky-600 dark:text-sky-400' : 'text-muted-foreground')}>{g.scoreB}</span>
                      {isDone && <span className="text-xs font-medium text-muted-foreground ml-1">(+{diff})</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Winner banner */}
        {isDone && matchData?.winner && (
          <section className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 text-center space-y-1.5">
            <Trophy className="h-7 w-7 text-amber-500 mx-auto" />
            <p className="font-bold text-foreground text-lg">
              {matchData.winner === 1 ? p1Name : p2Name} Wins
            </p>
            <p className="text-xs font-medium text-muted-foreground tabular-nums">
              {setsWon[0]}–{setsWon[1]} in games
            </p>
          </section>
        )}

        {/* Disconnected / stale-score warning */}
        {!connected && !isDone && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Disconnected — displayed score may be outdated until connection resumes.</span>
          </div>
        )}

        {/* Commentary & Score Progression (responsive desktop 2-col layout) */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 px-0.5">
              <Zap className="h-4 w-4 text-sky-500" /> Match Commentary
            </h2>
            <CommentaryFeed
              events={intel.commentary}
              summary={intel.summary}
              latestKeyMoment={intel.latestKeyMoment}
              connected={connected}
            />
          </div>

          <div className="xl:col-span-5 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 px-0.5">
              <Activity className="h-4 w-4 text-sky-500" /> Flow &amp; Momentum
            </h2>
            <ScoreProgressionChart
              progressionByGame={intel.progressionByGame}
              sideAName={p1Name}
              sideBName={p2Name}
              momentum={intel.momentum}
            />
          </div>
        </section>

        {/* Stats */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 px-0.5">
            <Activity className="h-4 w-4 text-sky-500" /> Match Intelligence
          </h2>
          <MatchStatGrid stats={intel.stats} />
        </section>

      </main>

      <MatchResultCardModal
        open={showCardModal}
        onClose={() => setShowCardModal(false)}
        match={matchData}
        shareUrl={getBroadcastUrl(id || '')}
      />
    </div>
  );
};

export default LiveBroadcast;
