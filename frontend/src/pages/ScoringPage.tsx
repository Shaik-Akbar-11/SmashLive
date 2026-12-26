import React, { useState, useEffect, useRef } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Zap, Target, X, ChevronLeft, Loader2, AlertCircle,
  Trophy, StopCircle, Flag, Settings2, PauseCircle, PlayCircle,
  Award, Heart, Shield, Rocket, Lock, Radio,
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { showSuccess, showError } from '@/utils/toast';
import { MatchAPI } from '@/services/api';
import { getSocket } from '@/hooks/use-socket';
import { MatchControlPanel } from '@/components/scoring/MatchControlPanel';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useSmartBack } from '@/hooks/use-smart-back';

// ── Local badminton scoring (offline fallback) ────────────────────────────────
function localScorePoint(match: any, side: 1 | 2) {
  const score      = [...(match.current_score || [0, 0])] as [number, number];
  const setsWon    = [...(match.sets_won    || [0, 0])]   as [number, number];
  const gameScores = [...(match.game_scores || [])];
  let currentGame  = match.current_game || 1;
  let status       = match.status || 'live';
  let winner       = match.winner || null;

  score[side - 1]++;

  const gp     = match.game_points || (match.short_game ? 15 : 21);
  const [a, b] = score;
  const gameOver =
    (a >= gp && a - b >= 2) ||
    (b >= gp && b - a >= 2) ||
    a === 30 || b === 30;

  let gameCompleted  = false;
  let matchCompleted = false;

  if (gameOver) {
    gameCompleted = true;
    const gw: 1 | 2 = a > b ? 1 : 2;
    setsWon[gw - 1]++;
    gameScores.push({ scoreA: a, scoreB: b, winner: gw });

    const needed = Math.ceil((match.total_sets || 3) / 2);
    if (setsWon[gw - 1] >= needed) {
      matchCompleted = true;
      status = 'completed';
      winner = gw;
    } else {
      score[0] = 0;
      score[1] = 0;
      currentGame++;
    }
  }

  return {
    ...match,
    current_score: gameCompleted && !matchCompleted ? [0, 0] : score,
    sets_won:      setsWon,
    game_scores:   gameScores,
    current_game:  currentGame,
    serving:       side,
    status,
    winner,
    gameCompleted,
    matchCompleted,
  };
}

// ── Component ─────────────────────────────────────────────────────────────────
const ScoringPage = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate    = useNavigate();
  const goBack      = useSmartBack('/live-match/active');

  const [matchData,     setMatchData]     = useState<any>(null);
  const [loading,       setLoading]       = useState(true);
  const [scoring,       setScoring]       = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<1 | 2 | null>(null);
  const [showControls,  setShowControls]  = useState(false);
  const [confirmAction, setConfirmAction] = useState<'end' | 'abandon' | null>(null);
  const socketRef = useRef<any>(null);

  // ── Identity (from AuthContext, never stale localStorage) ──────────────────
  const { user: authUser, status: authStatus } = useAuth();
  const myId      = authUser?._id || '';
  const myName    = authUser?.name || '';
  const isLocalMatch = matchId?.startsWith('local_') ?? false;

  const mergeWithCapabilities = (next: any, prev: any) =>
    next && !next.capabilities && prev?.capabilities
      ? { ...next, capabilities: prev.capabilities }
      : next;

  // Strictly trust backend-computed match capabilities for server matches
  const getCanControl = (match: any) =>
    isLocalMatch ? true : Boolean(match?.capabilities?.canScore);

  const getCanStart = (match: any) =>
    isLocalMatch ? true : Boolean(match?.capabilities?.canStartMatch);

  // isAdmin — may do administrative actions (end/abandon/walkover/etc.)
  const getIsAdmin = (match: any) =>
    isLocalMatch ? true : Boolean(match?.capabilities?.canManage);

  // ── Load match ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!matchId) return;
    if (!isLocalMatch && authStatus === 'initializing') return;

    const load = async () => {
      try {
        const data = await MatchAPI.getById(matchId);
        setMatchData(data);
      } catch {
        if (isLocalMatch) {
          const local = localStorage.getItem(matchId);
          if (local) {
            const parsed = JSON.parse(local);
            if (parsed.status === 'scheduled') parsed.status = 'live';
            setMatchData(parsed);
          } else {
            navigate('/broadcast/center');
          }
        } else {
          navigate('/broadcast/center');
        }
      } finally {
        setLoading(false);
      }
    };
    load();

    const socket = getSocket();
    socketRef.current = socket;

    const joinMatchRoom = () => socket.emit('match:join', matchId);
    const onConnect = () => {
      joinMatchRoom();
      if (!isLocalMatch) {
        MatchAPI.getById(matchId).then((d) => setMatchData((prev: any) => mergeWithCapabilities(d, prev))).catch(() => {});
      }
    };
    const onFullState = (d: any) => setMatchData((prev: any) => mergeWithCapabilities(d, prev));
    const onPenalty = (d: any) => d?.match && setMatchData((prev: any) => mergeWithCapabilities(d.match, prev));
    const onScoreUpdate = (d: any) => {
      if (d?.matchId && String(d.matchId) !== matchId) return;
      setMatchData((prev: any) => {
        if (!prev) return d;
        const u: any = {};
        if (d.current_score !== undefined) u.current_score = d.current_score;
        if (d.sets_won !== undefined && Array.isArray(d.sets_won) &&
            d.sets_won.length >= 2 && d.sets_won[0] <= 5 && d.sets_won[1] <= 5) {
          u.sets_won = d.sets_won;
        }
        if (d.current_game !== undefined) u.current_game = d.current_game;
        if (d.game_scores  !== undefined) u.game_scores  = d.game_scores;
        if (d.serving      !== undefined) u.serving      = d.serving;
        if (d.status       !== undefined) u.status       = d.status;
        if (d.winner       !== undefined) u.winner       = d.winner;
        if (typeof d.scoreVersion === 'number') {
          if (typeof prev.scoreVersion === 'number' && d.scoreVersion < prev.scoreVersion) {
            return prev;
          }
          u.scoreVersion = d.scoreVersion;
        }
        return { ...prev, ...u };
      });
      if (d.matchCompleted)     showSuccess('Match Complete!');
      else if (d.gameCompleted) showSuccess('Game Complete!');
    };

    const fullEvents = [
      'match:state', 'match:completed', 'match:abandoned', 'match:walkover',
      'match:retired', 'match:disqualified', 'match:paused', 'match:resumed',
      'match:scorer_changed', 'match:court_changed', 'match:ends_changed',
      'match:score_corrected', 'match:settings_changed',
    ];

    joinMatchRoom();
    socket.on('connect', onConnect);
    fullEvents.forEach(ev => socket.on(ev, onFullState));
    socket.on('match:penalty', onPenalty);
    socket.on('score:update', onScoreUpdate);

    return () => {
      socket.emit('match:leave', matchId);
      socket.off('connect', onConnect);
      fullEvents.forEach(ev => socket.off(ev, onFullState));
      socket.off('match:penalty', onPenalty);
      socket.off('score:update', onScoreUpdate);
      socketRef.current = null;
    };
  }, [matchId, navigate, isLocalMatch, authStatus, myId]);

  // ── Scoring handlers ──────────────────────────────────────────────────────

  const handlePoint = async (side: 1 | 2, action: string) => {
    if (!matchId || scoring) return;
    const st = matchData?.status;
    if (st === 'completed' || st === 'abandoned' || st === 'walkover' || st === 'retired' || st === 'disqualified') {
      showError('Match is already finished'); return;
    }
    if (st === 'paused') { showError('Match is paused — resume before scoring'); return; }
    setActiveOverlay(null);
    setScoring(true);

    if (!isLocalMatch) {
      const idempotencyKey = `${matchId}-${side}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const expectedVersion =
        typeof matchData?.scoreVersion === 'number' ? matchData.scoreVersion : undefined;
      try {
        const res = await MatchAPI.scorePoint(matchId, side, action.toLowerCase(), {
          idempotencyKey,
          expectedVersion,
        });
        setMatchData((prev: any) => mergeWithCapabilities(res.match, prev));
        localStorage.setItem(matchId, JSON.stringify(res.match));
        if (res.matchCompleted)     showSuccess('Match Complete!');
        else if (res.gameCompleted) showSuccess('Game Complete!');
        setScoring(false);
        return;
      } catch (err: unknown) {
        const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Scoring failed';
        showError(msg);
        // Re-sync authoritative match state on conflict or error instead of silently diverging
        try {
          const fresh = await MatchAPI.getById(matchId);
          if (fresh) {
            setMatchData(fresh);
            localStorage.setItem(matchId, JSON.stringify(fresh));
          }
        } catch {
          // keep current view if offline
        }
        setScoring(false);
        return;
      }
    }

    // Offline fallback
    try {
      const before  = [...(matchData.current_score || [0, 0])];
      const updated = localScorePoint(matchData, side);
      const pts: [number, number] = [
        before[0] + (side === 1 ? 1 : 0),
        before[1] + (side === 2 ? 1 : 0),
      ];
      updated.events = [
        ...(matchData.events || []),
        { type: 'point', side, action, score: pts, game: matchData.current_game || 1, timestamp: Date.now() },
      ];
      setMatchData(updated);
      localStorage.setItem(matchId, JSON.stringify(updated));
      if (updated.matchCompleted)     showSuccess('Match Complete!');
      else if (updated.gameCompleted) showSuccess('Game Complete!');
    } finally {
      setScoring(false);
    }
  };

  const handleUndo = async () => {
    if (!matchId || scoring) return;
    setScoring(true);
    if (!isLocalMatch) {
      try {
        const res = await MatchAPI.undo(matchId);
        setMatchData((prev: any) => mergeWithCapabilities(res, prev));
        localStorage.setItem(matchId, JSON.stringify(res));
        showSuccess('Point undone');
        setScoring(false);
        return;
      } catch (err: unknown) {
        showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Undo failed' : 'Undo failed');
        try {
          const fresh = await MatchAPI.getById(matchId);
          if (fresh) {
            setMatchData(fresh);
            localStorage.setItem(matchId, JSON.stringify(fresh));
          }
        } catch {
          // keep current view if offline
        }
        setScoring(false);
        return;
      }
    }

    try {
      const events     = matchData?.events || [];
      const score      = [...(matchData?.current_score || [0, 0])] as [number, number];
      const setsWon    = [...(matchData?.sets_won    || [0, 0])]   as [number, number];
      const lastPoint  = [...events].reverse().find((e: any) => e.type === 'point');
      if (!lastPoint && score[0] === 0 && score[1] === 0) {
        showError('No points to undo'); setScoring(false); return;
      }
      let updated: any;
      if (!lastPoint) {
        const s = matchData.serving as 1 | 2 || 1;
        const ns = [...score] as [number, number];
        if (ns[s - 1] > 0) ns[s - 1]--;
        updated = { ...matchData, current_score: ns };
      } else {
        const ne  = [...events];
        const idx = ne.map((e: any) => e.timestamp).lastIndexOf(lastPoint.timestamp);
        if (idx !== -1) ne.splice(idx, 1);
        const prev  = [...ne].reverse().find((e: any) => e.type === 'point');
        const gs    = [...(matchData.game_scores || [])];
        let cg      = matchData.current_game || 1;
        let ns      = [...setsWon] as [number, number];
        if (prev && lastPoint.game > prev.game) {
          gs.pop();
          ns = [gs.filter((g: any) => g.winner === 1).length, gs.filter((g: any) => g.winner === 2).length];
          cg = prev.game;
        }
        updated = {
          ...matchData, events: ne,
          current_score: prev ? [...prev.score] : [0, 0],
          sets_won:      prev ? ns : [0, 0],
          game_scores:   prev ? gs : [],
          current_game:  prev ? cg : 1,
          serving:       prev ? prev.side : 1,
          status:        'live', winner: null,
        };
      }
      setMatchData(updated);
      localStorage.setItem(matchId, JSON.stringify(updated));
      showSuccess('Point undone');
    } finally {
      setScoring(false);
    }
  };

  const handleStart = async () => {
    if (!matchId) return;
    if (!isLocalMatch) {
      try {
        const res = await MatchAPI.start(matchId);
        setMatchData((prev: any) => mergeWithCapabilities(res, prev));
        localStorage.setItem(matchId, JSON.stringify(res));
        return;
      } catch (err: unknown) {
        const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Could not start match';
        showError(msg);
        return;
      }
    }
    const updated = { ...matchData, status: 'live' };
    setMatchData(updated);
    localStorage.setItem(matchId, JSON.stringify(updated));
  };

  const handleEnd = async () => {
    if (!matchId) return;
    if (!isLocalMatch) {
      try {
        const res = await MatchAPI.end(matchId);
        setMatchData((prev: any) => mergeWithCapabilities(res, prev));
        localStorage.setItem(matchId, JSON.stringify(res));
        showSuccess('Match ended!');
        return;
      } catch (err: unknown) {
        showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Could not end match' : 'Could not end match');
        return;
      }
    }
    const sw = matchData?.sets_won || [0, 0];
    const w  = sw[0] > sw[1] ? 1 : sw[1] > sw[0] ? 2 : null;
    const updated = { ...matchData, status: 'completed', winner: w };
    setMatchData(updated);
    localStorage.setItem(matchId, JSON.stringify(updated));
    showSuccess('Match ended!');
  };

  const handleAbandon = async () => {
    if (!matchId) return;
    if (!isLocalMatch) {
      try {
        const res = await MatchAPI.abandon(matchId);
        setMatchData((prev: any) => mergeWithCapabilities(res, prev));
        localStorage.setItem(matchId, JSON.stringify(res));
        showSuccess('Match abandoned');
        return;
      } catch (err: unknown) {
        showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Could not abandon match' : 'Could not abandon match');
        return;
      }
    }
    const updated = { ...matchData, status: 'abandoned', winner: null };
    setMatchData(updated);
    localStorage.setItem(matchId, JSON.stringify(updated));
    showSuccess('Match abandoned');
  };

  const getSideName = (side: 1 | 2): string => {
    if (!matchData?.players) return side === 1 ? 'Side A' : 'Side B';
    if ((matchData.match_type || 'singles') === 'singles') {
      const p = side === 1 ? matchData.players.p1 : matchData.players.p2;
      return p?.name || (side === 1 ? 'Athlete A' : 'Athlete B');
    }
    const team = side === 1 ? matchData.players.sideA : matchData.players.sideB;
    if (!Array.isArray(team)) return side === 1 ? 'Team A' : 'Team B';
    return team.map((p: any) => p?.name || 'Athlete').join(' / ');
  };

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading || (!isLocalMatch && authStatus === 'initializing')) return (
    <div className="h-screen flex items-center justify-center">
      <Loader2 className="animate-spin text-sky-500 h-10 w-10" />
    </div>
  );

  const score   = (matchData?.current_score as [number, number]) || [0, 0];
  const rawSets = matchData?.sets_won;
  const setsWon: [number, number] = (
    Array.isArray(rawSets) && rawSets.length >= 2 &&
    Number.isInteger(rawSets[0]) && Number.isInteger(rawSets[1]) &&
    rawSets[0] >= 0 && rawSets[0] <= 5 && rawSets[1] >= 0 && rawSets[1] <= 5
  ) ? [rawSets[0], rawSets[1]] : [0, 0];

  const serving     = (matchData?.serving as 1 | 2) || 1;
  const isLive      = matchData?.status === 'live';
  const isPaused    = matchData?.status === 'paused';
  const isDone      = ['completed', 'abandoned', 'walkover', 'retired', 'disqualified'].includes(matchData?.status);
  const isAbandoned = matchData?.status === 'abandoned';
  const isWalkover  = matchData?.status === 'walkover';
  const isRetired   = matchData?.status === 'retired';
  const isDQ        = matchData?.status === 'disqualified';
  const isCompleted = matchData?.status === 'completed';

  const gameScores: any[] = matchData?.game_scores || [];

  const canControl = getCanControl(matchData);
  const canStart   = getCanStart(matchData);
  const isAdmin    = getIsAdmin(matchData);

  // Strict authorization guard for direct /scoring/:matchId access on non-local matches
  if (!isLocalMatch && matchData && !isDone && !canControl && !canStart && !isAdmin) {
    return (
      <div className="min-h-screen w-full bg-background pb-28 flex flex-col">
        <Navbar />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-12 flex items-center justify-center">
          <div className="app-card max-w-md w-full p-6 sm:p-8 text-center space-y-5">
            <div className="h-12 w-12 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black text-foreground uppercase italic">
                Scoring Restricted
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Only the match creator, assigned scorer, or an authorized official can score{' '}
                <span className="font-semibold text-foreground">
                  {matchData?.name || 'this match'}
                </span>
                . You can follow the live scoreboard in read-only mode instead.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Button
                onClick={() => navigate(`/broadcast/${matchId}`)}
                className="flex-1 h-11 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider gap-2"
              >
                <Radio className="h-4 w-4" /> View Live Scoreboard
              </Button>
              <Button
                variant="outline"
                onClick={goBack}
                className="h-11 px-4 rounded-xl text-xs font-black uppercase tracking-wider"
              >
                Go Back
              </Button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const statusBadge = () => {
    if (isCompleted) return <Badge className="bg-emerald-100 text-emerald-700 border-none text-[8px] font-black uppercase">Completed</Badge>;
    if (isAbandoned) return <Badge className="bg-orange-100 text-orange-700 border-none text-[8px] font-black uppercase">Abandoned</Badge>;
    if (isWalkover)  return <Badge className="bg-purple-100 text-purple-700 border-none text-[8px] font-black uppercase">Walkover</Badge>;
    if (isRetired)   return <Badge className="bg-amber-100 text-amber-700 border-none text-[8px] font-black uppercase">Retired</Badge>;
    if (isDQ)        return <Badge className="bg-red-100 text-red-700 border-none text-[8px] font-black uppercase">Disqualified</Badge>;
    if (isPaused)    return <Badge className="bg-amber-100 text-amber-700 border-none text-[8px] font-black uppercase animate-pulse">Paused</Badge>;
    if (isLive)      return <Badge className="bg-red-500 text-white border-none text-[8px] font-black uppercase animate-pulse">Live</Badge>;
    return null;
  };

  const outcomeIcon = () => {
    if (isCompleted) return <Trophy className="h-4 w-4 text-yellow-500" />;
    if (isAbandoned) return <Flag className="h-4 w-4 text-orange-500" />;
    if (isWalkover)  return <Award className="h-4 w-4 text-purple-500" />;
    if (isRetired)   return <Heart className="h-4 w-4 text-amber-500" />;
    if (isDQ)        return <Flag className="h-4 w-4 text-red-500" />;
    if (isPaused)    return <PauseCircle className="h-4 w-4 text-amber-500 animate-pulse" />;
    return <div className={cn('h-2 w-2 rounded-full', isLive ? 'bg-red-500 animate-pulse' : 'bg-slate-300')} />;
  };

  // suppress unused import warning
  void Award; void Heart;

  return (
    <div className="min-h-screen w-full bg-background pb-28 flex flex-col">
      <Navbar />
      <main className="flex-1 px-4 sm:px-6 lg:px-8 xl:px-10 py-5 space-y-5 max-w-lg md:max-w-4xl mx-auto w-full">

        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <Button onClick={goBack} variant="ghost"
            className="h-10 px-3 font-semibold text-xs border border-border bg-card rounded-xl md:hidden">
            <ChevronLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <div className="flex items-center gap-2 min-w-0">
            {outcomeIcon()}
            <span className="text-xs font-semibold text-muted-foreground max-w-[200px] truncate">
              {matchData?.name}
            </span>
            {statusBadge()}
          </div>
          {/* Controls button — always visible for authorized users */}
          {(canControl || isAdmin) && (
            <Button onClick={() => setShowControls(true)} variant="outline"
              className="h-10 px-3.5 rounded-xl border-border bg-card font-semibold text-xs gap-1.5 shrink-0">
              <Settings2 className="h-4 w-4" /> Controls
            </Button>
          )}
        </div>

        {/* Paused banner */}
        {isPaused && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PauseCircle className="h-4 w-4 text-amber-500 animate-pulse" />
              <div>
                <p className="text-[9px] font-black text-amber-700 uppercase">Match Paused</p>
                {matchData?.activeBreak?.type && (
                  <p className="text-[8px] text-amber-500 uppercase">{matchData.activeBreak.type.replace('_', ' ')}</p>
                )}
              </div>
            </div>
            {isAdmin && (
              <button
                onClick={async () => {
                  try {
                    const res = await MatchAPI.endBreak(matchId!);
                    setMatchData((prev: any) => mergeWithCapabilities(res, prev));
                    showSuccess('Match resumed');
                  } catch (err: unknown) { showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message : 'Could not resume match'); }
                }}
                className="h-8 px-3 rounded-xl bg-amber-500 text-white text-[9px] font-black uppercase flex items-center gap-1.5">
                <PlayCircle className="h-3.5 w-3.5" /> Resume
              </button>
            )}
          </div>
        )}

        {/* Game history pills */}
        {gameScores.length > 0 && (
          <div className="flex gap-2 flex-wrap">
            {gameScores.map((g: any, i: number) => (
              <div key={i} className="bg-white border border-slate-100 rounded-xl px-3 py-1.5 text-[9px] font-black text-slate-500 uppercase">
                G{i + 1}: {g.scoreA}–{g.scoreB}
              </div>
            ))}
          </div>
        )}

        {/* Score panels */}
        <div className="flex flex-col gap-4">
          {([1, 2] as (1 | 2)[]).map(side => {
            const isServing = serving === side;
            const isWinner  = (isCompleted || isWalkover || isRetired || isDQ) && matchData?.winner === side;
            return (
              <div key={side} className={cn(
                'p-5 sm:p-6 rounded-2xl border transition-colors flex items-center justify-between shadow-sm relative overflow-hidden',
                isWinner             ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-400 dark:border-amber-500/50' :
                isServing && isLive  ? 'bg-card border-sky-500' :
                isPaused             ? 'bg-card border-amber-300 dark:border-amber-500/40' :
                'bg-card border-border',
              )}>
                {isWinner && <Trophy className="absolute right-4 top-4 h-12 w-12 text-yellow-400 opacity-10" />}
                <div className="space-y-2 flex-1 mr-4">
                  <div className={cn('h-10 w-10 rounded-full flex items-center justify-center font-black text-white text-sm',
                    side === 1 ? 'bg-sky-500' : 'bg-[#0B1F3A]')}>
                    {side === 1 ? 'A' : 'B'}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[15px] font-black uppercase italic tracking-tighter leading-tight">{getSideName(side)}</h2>
                    {isServing && isLive && <span className="text-lg" title="Serving">🏸</span>}
                    {/* Ends indicator */}
                    {matchData?.endsFlipped && (
                      <span className="text-[7px] font-black text-slate-300 uppercase">{side === 1 ? '← Right' : 'Left →'}</span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    {Array.from({ length: Math.ceil((matchData?.total_sets || 3) / 2) }).map((_, i) => (
                      <div key={i} className={cn('h-2 w-2 rounded-full border',
                        i < setsWon[side - 1] ? 'bg-sky-500 border-sky-500' : 'bg-slate-100 border-slate-200')} />
                    ))}
                  </div>
                </div>
                <motion.span key={score[side - 1]} initial={{ scale: 0.5 }} animate={{ scale: 1 }}
                  className={cn('text-7xl font-black font-mono tabular-nums leading-none',
                    side === 1 ? 'text-sky-600' : 'text-[#0B1F3A]')}>
                  {score[side - 1]}
                </motion.span>
              </div>
            );
          })}
        </div>

        {/* Court / game info strip */}
        <div className="flex gap-2 flex-wrap">
          {matchData?.court && (
            <div className="bg-white border border-slate-100 rounded-xl px-3 py-1.5 text-[9px] font-black text-slate-500 uppercase flex items-center gap-1">
              🏟 Court {matchData.court}
            </div>
          )}
          <div className="bg-white border border-slate-100 rounded-xl px-3 py-1.5 text-[9px] font-black text-slate-500 uppercase">
            Game {matchData?.current_game || 1} of {matchData?.total_sets || 3}
          </div>
          {matchData?.round && (
            <div className="bg-white border border-slate-100 rounded-xl px-3 py-1.5 text-[9px] font-black text-slate-500 uppercase">
              {matchData.round}
            </div>
          )}
        </div>

        {/* Start button */}
        {!isLive && !isPaused && !isDone && canStart && (
          <div className="space-y-3">
            {matchData?.scheduledAt && new Date(matchData.scheduledAt) > new Date() && (
              <div className="bg-sky-50 border border-sky-100 rounded-2xl p-4 text-center space-y-1">
                <p className="text-[9px] font-black text-sky-600 uppercase tracking-widest">Scheduled For</p>
                <p className="font-black text-[#0B1F3A] text-sm">
                  {new Date(matchData.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </div>
            )}
            {(!matchData?.scheduledAt || new Date(matchData.scheduledAt) <= new Date()) && (
              <Button onClick={handleStart} className="w-full h-16 rounded-2xl bg-sky-500 text-white font-black text-lg uppercase">
                Start Match
              </Button>
            )}
          </div>
        )}

        {/* View-only for non-scorers */}
        {isLive && !canControl && (
          <div className="py-4 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
            <p className="text-[10px] font-black text-slate-400 uppercase italic">👁 Watching live — only the assigned scorer can score</p>
          </div>
        )}

        {/* Scoring buttons */}
        {isLive && canControl && (
          <div className="relative">
            <div className="grid grid-cols-2 gap-4">
              {([1, 2] as (1 | 2)[]).map(side => (
                <div key={side} className="h-24 sm:h-28">
                  <Button onClick={() => setActiveOverlay(side)} disabled={scoring}
                    className={cn('w-full h-full rounded-2xl text-white font-bold text-3xl shadow-sm transition-transform active:scale-[0.98]',
                      side === 1 ? 'bg-sky-500 hover:bg-sky-600' : 'bg-[#0B1F3A] dark:bg-indigo-600 hover:bg-slate-800')}>
                    {scoring ? <Loader2 className="animate-spin h-7 w-7" /> : '+1'}
                  </Button>
                </div>
              ))}
            </div>
            <AnimatePresence>
              {activeOverlay !== null && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute inset-0 z-50 bg-[#0B1F3A] rounded-2xl p-3.5 flex flex-col gap-2 border border-sky-500/60 shadow-lg"
                >
                  <div className="flex justify-between items-center px-2">
                    <span className="text-[10px] font-black text-sky-400 uppercase tracking-widest">
                      {getSideName(activeOverlay)} · Point Type
                    </span>
                    <button type="button" onClick={() => setActiveOverlay(null)} aria-label="Cancel point" className="p-1 text-white/60 hover:text-white">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-2 flex-1">
                    {[
                      { label: 'Smash',   action: 'smash',   icon: Zap },
                      { label: 'Net',     action: 'net',     icon: Target },
                      { label: 'Defense', action: 'defense', icon: Shield },
                      { label: 'Ace',     action: 'ace',     icon: Rocket },
                      { label: 'Error',   action: 'error',   icon: AlertCircle, red: true },
                    ].map(({ label, action, icon: Icon, red }) => (
                      <button
                        key={action}
                        type="button"
                        onClick={() => handlePoint(activeOverlay, action)}
                        className={cn(
                          'rounded-2xl flex flex-col items-center justify-center gap-1 min-h-[48px] px-1 transition-colors active:scale-95',
                          red ? 'bg-red-500/15 hover:bg-red-500/25' : 'bg-white/10 hover:bg-sky-500/25'
                        )}
                      >
                        <Icon className={cn('h-4 w-4 sm:h-5 sm:w-5', red ? 'text-red-400' : 'text-sky-400')} />
                        <span className="text-[9px] sm:text-[10px] font-black text-white uppercase tracking-wide">{label}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Completed outcome banner */}
        {isDone && (
          <div className={cn('border-2 rounded-3xl p-6 text-center space-y-3',
            isAbandoned ? 'bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30' :
            isWalkover  ? 'bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/30' :
            isRetired   ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30' :
            isDQ        ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30' :
            'bg-yellow-50 dark:bg-yellow-500/10 border-yellow-300 dark:border-yellow-500/30')}>
            <div className={cn('inline-flex items-center gap-2 text-white px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest mb-2',
              isAbandoned ? 'bg-orange-500' : isWalkover ? 'bg-purple-600' : isRetired ? 'bg-amber-500' : isDQ ? 'bg-red-600' : 'bg-slate-700')}>
              {isAbandoned ? <><Flag className="h-3 w-3" /> Abandoned</> :
               isWalkover  ? <>W/O Walkover</> :
               isRetired   ? <>Retired</> :
               isDQ        ? <>Disqualified</> :
               <>✓ Match Ended</>}
            </div>

            {!isAbandoned && matchData?.winner && (
              <>
                <Trophy className="h-10 w-10 text-yellow-500 mx-auto" />
                <p className="font-black text-[#0B1F3A] text-lg uppercase italic">
                  {getSideName(matchData.winner as 1 | 2)} Wins!
                </p>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {setsWon[0]}–{setsWon[1]} in games
                </p>
              </>
            )}

            {isAbandoned && (
              <p className="font-black text-orange-700 text-base uppercase italic">Match ended without a winner</p>
            )}

            <Button onClick={() => navigate('/smashed')}
              className="w-full h-11 rounded-2xl bg-[#0B1F3A] text-white font-black text-[10px] uppercase mt-2">
              View in Archive
            </Button>
          </div>
        )}

        {/* Bottom controls */}
        <div className="flex gap-3 flex-wrap">
          <Button onClick={() => navigate('/smashed')} variant="outline"
            className="flex-1 h-14 rounded-2xl border-slate-200 font-black text-[10px] uppercase gap-2 bg-white min-w-[80px]">
            <ChevronLeft className="h-4 w-4" /> Archive
          </Button>

          {isLive && canControl && (
            <Button onClick={handleUndo} disabled={scoring} variant="outline"
              className="flex-1 h-14 rounded-2xl border-amber-100 text-amber-600 font-black text-[10px] uppercase gap-2 bg-white hover:bg-amber-50 min-w-[80px]">
              ↩ Undo
            </Button>
          )}

          {(isLive || isPaused) && isAdmin && (
            <Button onClick={() => setConfirmAction('end')} variant="outline"
              className="flex-1 h-12 rounded-xl border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 font-semibold text-xs gap-2 bg-card hover:bg-red-50 dark:hover:bg-red-500/10 min-w-[90px]">
              <StopCircle className="h-4 w-4" /> End
            </Button>
          )}

          {isLive && isAdmin && (
            <Button onClick={() => setConfirmAction('abandon')} variant="outline"
              className="flex-1 h-12 rounded-xl border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 font-semibold text-xs gap-2 bg-card hover:bg-amber-50 dark:hover:bg-amber-500/10 min-w-[90px]">
              <Flag className="h-4 w-4" /> Abandon
            </Button>
          )}
        </div>
      </main>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => { if (!open) setConfirmAction(null); }}
        title={confirmAction === 'end' ? 'End this match?' : 'Abandon this match?'}
        description={
          confirmAction === 'end'
            ? 'The current leader will be declared the winner and rankings will update automatically.'
            : 'No winner will be declared and no ranking points will be awarded.'
        }
        confirmLabel={confirmAction === 'end' ? 'End Match' : 'Abandon Match'}
        destructive
        onConfirm={() => {
          if (confirmAction === 'end') return handleEnd();
          if (confirmAction === 'abandon') return handleAbandon();
        }}
      />

      {/* Match Control Panel */}
      {showControls && matchData && (
        <MatchControlPanel
          matchData={matchData}
          matchId={matchId!}
          canControl={canControl}
          isAdmin={isAdmin}
          myId={myId}
          myName={myName}
          onClose={() => setShowControls(false)}
          onMatchUpdate={(m) => { setMatchData((prev: any) => mergeWithCapabilities(m, prev)); localStorage.setItem(matchId!, JSON.stringify(m)); }}
          getSideName={getSideName}
        />
      )}
    </div>
  );
};

export default ScoringPage;
