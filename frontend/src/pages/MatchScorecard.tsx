import React, { useEffect, useState } from 'react';
import Navbar from '@/components/layout/Navbar';
import { useParams, useNavigate } from 'react-router-dom';
import { MatchAPI, MatchLifecycleAPI } from '@/services/api';
import {
  ChevronLeft, Trophy, Zap, Target, AlertCircle,
  Share2, Loader2, Radio, MessageCircle, Sparkles, Shield, Rocket,
  CheckCircle2, AlertTriangle, ShieldCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn, safeJsonParse } from '@/lib/utils';
import { showSuccess, showError } from '@/utils/toast';
import { MatchResultCardModal } from '@/components/share/MatchResultCardModal';
import { useSmartBack } from '@/hooks/use-smart-back';

const actionIcon = (action: string) => {
  const a = (action || '').toLowerCase();
  if (a === 'smash')   return <Zap className="h-3.5 w-3.5 text-sky-500" />;
  if (a === 'net')     return <Target className="h-3.5 w-3.5 text-emerald-500" />;
  if (a === 'defense') return <Shield className="h-3.5 w-3.5 text-indigo-500" />;
  if (a === 'ace')     return <Rocket className="h-3.5 w-3.5 text-amber-500" />;
  if (a === 'error')   return <AlertCircle className="h-3.5 w-3.5 text-red-400" />;
  return <Zap className="h-3.5 w-3.5 text-slate-400" />;
};

const actionLabel = (action: string) => {
  const a = (action || '').toLowerCase();
  if (a === 'smash')   return 'Smash';
  if (a === 'net')     return 'Net Kill';
  if (a === 'defense') return 'Defense Win';
  if (a === 'ace')     return 'Service Ace';
  if (a === 'error')   return 'Error';
  return 'Point';
};

const MatchScorecard = () => {
  const { id }   = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack   = useSmartBack('/live-match/active');
  const [match, setMatch]     = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeGame, setActiveGame] = useState(0);
  const [showCardModal, setShowCardModal] = useState(false);
  const [verification, setVerification] = useState<{ confirmations: any[]; disputes: any[] }>({ confirmations: [], disputes: [] });
  const [verifying, setVerifying] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('incorrect_score');
  const [disputeNote, setDisputeNote] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const currentUserId = safeJsonParse<any>(localStorage.getItem('userProfile'), {})?._id || '';
  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' && !!currentUserId;

  const refreshVerification = (matchId: string) => {
    if (!matchId || matchId.startsWith('local_')) return;
    MatchLifecycleAPI.getVerification(matchId)
      .then((res) => setVerification({ confirmations: res.confirmations || [], disputes: res.disputes || [] }))
      .catch(() => {});
  };

  useEffect(() => {
    if (!id) return;
    MatchAPI.getById(id)
      .then(data => {
        setMatch(data);
        setActiveGame(0);
        if (['completed', 'result_pending', 'verified', 'disputed'].includes(data?.status)) {
          refreshVerification(id);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const handleConfirmResult = async () => {
    if (!id) return;
    setVerifying(true);
    try {
      const res = await MatchLifecycleAPI.confirmResult(id);
      setMatch((prev: any) => ({ ...prev, ...(res.match || {}) }));
      refreshVerification(id);
      showSuccess(res.verified ? 'Result verified! Rankings updated.' : 'Result confirmed. Waiting for remaining participant.');
    } catch (e: unknown) {
      showError(e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Could not confirm result');
    } finally {
      setVerifying(false);
    }
  };

  const handleDisputeSubmit = async () => {
    if (!id) return;
    setSubmittingDispute(true);
    try {
      await MatchLifecycleAPI.disputeResult(id, {
        reason: disputeReason,
        explanation: disputeNote.trim() || undefined,
      });
      setMatch((prev: any) => ({ ...prev, status: 'disputed', verificationStatus: 'disputed' }));
      setDisputeOpen(false);
      setDisputeNote('');
      refreshVerification(id);
      showSuccess('Dispute submitted for organizer review.');
    } catch (e: unknown) {
      showError(e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Could not submit dispute');
    } finally {
      setSubmittingDispute(false);
    }
  };

  if (loading) return (
    <div className="h-screen flex items-center justify-center bg-slate-50">
      <Loader2 className="animate-spin text-sky-500 h-10 w-10" />
    </div>
  );

  if (!match) return (
    <div className="h-screen flex flex-col items-center justify-center gap-4 bg-slate-50">
      <p className="font-black text-slate-400 uppercase text-[10px] tracking-widest">Match not found</p>
      <Button onClick={goBack} className="bg-[#0B1F3A] text-white rounded-xl font-black uppercase text-[10px]">Go Back</Button>
    </div>
  );

  const p1Name = match.players?.p1?.name || match.players?.sideA?.[0]?.name || 'Side A';
  const p2Name = match.players?.p2?.name || match.players?.sideB?.[0]?.name || 'Side B';
  const gameScores: any[] = match.game_scores || [];
  const events: any[] = match.events || [];
  const setsWon: [number, number] = match.sets_won || [0, 0];
  const isDone = ['completed', 'result_pending', 'verified', 'disputed'].includes(match.status);
  const isLive = match.status === 'live';
  const isCompetitive = match.category === 'competitive';
  const verificationStatus = match.verificationStatus || (match.status === 'verified' ? 'verified' : match.status === 'disputed' ? 'disputed' : isDone ? 'pending' : 'unverified');
  const participantIds = new Set<string>([
    ...(Array.isArray(match.playerIds) ? match.playerIds.map(String) : []),
    match.players?.p1?._id, match.players?.p1?.id,
    match.players?.p2?._id, match.players?.p2?.id,
    ...(Array.isArray(match.players?.sideA) ? match.players.sideA.map((p: any) => p?._id || p?.id) : []),
    ...(Array.isArray(match.players?.sideB) ? match.players.sideB.map((p: any) => p?._id || p?.id) : []),
  ].filter(Boolean).map(String));
  const isParticipant = isLoggedIn && participantIds.has(String(currentUserId));
  const alreadyConfirmed = verification.confirmations.some((c: any) => String(c.userId) === String(currentUserId));
  const openDisputes = verification.disputes.filter((d: any) => d.status === 'open');

  // Group events by game number
  const eventsByGame: Record<number, any[]> = {};
  events.forEach(e => {
    const g = e.game || 1;
    if (!eventsByGame[g]) eventsByGame[g] = [];
    eventsByGame[g].push(e);
  });

  const totalGames = Math.max(gameScores.length, Object.keys(eventsByGame).length, 1);
  const gameNumbers = Array.from({ length: totalGames }, (_, i) => i + 1);

  const shareScorecard = () => {
    const url = `${window.location.origin}/match/${id}`;
    const p1 = match?.players?.p1?.name || match?.players?.sideA?.[0]?.name || 'Side A';
    const p2 = match?.players?.p2?.name || match?.players?.sideB?.[0]?.name || 'Side B';
    const setsWon = match?.sets_won || [0, 0];
    const games = (match?.game_scores || []).map((g: any, i: number) => `Game ${i+1}: ${g.scoreA}-${g.scoreB}`).join(' | ');
    const text = `🏸 Match Result: ${match?.name || 'SmashLive Match'}\n${p1} ${setsWon[0]}-${setsWon[1]} ${p2}\n${games}\nFull scorecard: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const copyLink = async () => {
    if (id?.startsWith('local_')) {
      showSuccess('Note: This match is stored locally — link only works on this device');
    }
    await navigator.clipboard.writeText(`${window.location.origin}/match/${id}`);
    showSuccess('Scorecard link copied!');
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">

        {/* Back + share */}
        <div className="flex items-center justify-between">
          <Button onClick={goBack} variant="ghost"
            className="h-9 px-3 font-black text-[9px] uppercase tracking-widest border bg-white rounded-xl md:hidden">
            <ChevronLeft className="mr-1 h-3 w-3" /> Back
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setShowCardModal(true)}
              className="h-9 px-3 font-black text-[10px] uppercase tracking-wider rounded-xl gap-1.5 bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white border-none">
              <Sparkles className="h-3.5 w-3.5" /> Result Card
            </Button>
            <Button onClick={copyLink} variant="outline"
              className="h-9 px-3 font-black text-[10px] uppercase tracking-wider rounded-xl gap-1.5 border-slate-200">
              <Share2 className="h-3.5 w-3.5" /> Copy
            </Button>
            <Button onClick={shareScorecard}
              className="h-9 px-3 font-black text-[10px] uppercase tracking-wider rounded-xl gap-1.5 bg-green-500 hover:bg-green-600 text-white border-none">
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </Button>
          </div>
        </div>

        {/* Match header */}
        <div className="app-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-black text-[#0B1F3A] uppercase italic leading-tight">
              {match.name || 'Match Scorecard'}
            </h1>
            {isLive ? (
              <Badge className="bg-red-500 text-white border-none text-[8px] font-black uppercase animate-pulse flex items-center gap-1">
                <Radio className="h-2.5 w-2.5" /> Live
              </Badge>
            ) : isDone ? (
              <Badge className="bg-slate-100 text-slate-500 border-none text-[8px] font-black uppercase">
                Completed
              </Badge>
            ) : null}
          </div>

          {/* Score summary */}
          <div className="grid grid-cols-3 items-center gap-2">
            <div className="text-center">
              <p className="font-black text-[#0B1F3A] uppercase italic text-sm leading-tight truncate">{p1Name}</p>
              <p className="text-3xl font-black text-sky-600 mt-1">{setsWon[0]}</p>
            </div>
            <div className="text-center">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Games</p>
              {isDone && match.winner && (
                <p className="text-[8px] font-black text-amber-500 uppercase mt-1">
                  {match.winner === 1 ? p1Name : p2Name} wins
                </p>
              )}
            </div>
            <div className="text-center">
              <p className="font-black text-[#0B1F3A] uppercase italic text-sm leading-tight truncate">{p2Name}</p>
              <p className="text-3xl font-black text-[#0B1F3A] mt-1">{setsWon[1]}</p>
            </div>
          </div>

          {/* Game-by-game scores */}
          {gameScores.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-50">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Game Scores</p>
              <div className="space-y-1.5">
                {gameScores.map((g: any, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Game {i + 1}</span>
                    <div className="flex items-center gap-3">
                      <span className={cn(
                        'text-sm font-black',
                        g.winner === 1 ? 'text-sky-600' : 'text-slate-400'
                      )}>{g.scoreA}</span>
                      <span className="text-[9px] text-slate-300">–</span>
                      <span className={cn(
                        'text-sm font-black',
                        g.winner === 2 ? 'text-[#0B1F3A]' : 'text-slate-400'
                      )}>{g.scoreB}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Competitive Result Verification & Dispute Panel */}
        {isDone && isCompetitive && !id?.startsWith('local_') && (
          <section className="app-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {verificationStatus === 'verified' ? (
                  <ShieldCheck className="h-5 w-5 text-emerald-500" />
                ) : verificationStatus === 'disputed' ? (
                  <AlertTriangle className="h-5 w-5 text-rose-500" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-amber-500" />
                )}
                <div>
                  <h2 className="text-sm font-semibold text-foreground">Result Verification</h2>
                  <p className="text-xs text-muted-foreground">
                    {verificationStatus === 'verified'
                      ? 'Verified by players / organizer — eligible for rankings.'
                      : verificationStatus === 'disputed'
                      ? 'Under dispute — ranking points are paused until resolved.'
                      : 'Both sides can confirm this competitive result or raise a dispute.'}
                  </p>
                </div>
              </div>
              <Badge className={cn(
                'border-none text-[11px] font-semibold capitalize px-3 h-6',
                verificationStatus === 'verified' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                verificationStatus === 'disputed' && 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                verificationStatus !== 'verified' && verificationStatus !== 'disputed' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
              )}>
                {verificationStatus === 'verified' ? 'Verified' : verificationStatus === 'disputed' ? 'Disputed' : 'Pending Confirmation'}
              </Badge>
            </div>

            {verification.confirmations.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Confirmed by {verification.confirmations.length} participant{verification.confirmations.length > 1 ? 's' : ''}.
              </p>
            )}

            {openDisputes.length > 0 && (
              <div className="space-y-2 rounded-xl bg-rose-500/10 border border-rose-500/20 p-3">
                {openDisputes.map((d: any, i: number) => (
                  <div key={d._id || i} className="text-xs">
                    <p className="font-semibold text-rose-700 dark:text-rose-300 capitalize">
                      Dispute: {String(d.reason || 'score issue').replace(/_/g, ' ')}
                    </p>
                    {d.explanation && <p className="text-muted-foreground mt-0.5">{d.explanation}</p>}
                  </div>
                ))}
              </div>
            )}

            {isParticipant && verificationStatus !== 'verified' && (
              <div className="flex flex-wrap gap-2.5 pt-1">
                {!alreadyConfirmed && verificationStatus !== 'disputed' && (
                  <Button onClick={handleConfirmResult} disabled={verifying}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5">
                    {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Confirm Result
                  </Button>
                )}
                {alreadyConfirmed && (
                  <span className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> You confirmed this result
                  </span>
                )}
                {verificationStatus !== 'disputed' && (
                  <Button variant="outline" onClick={() => setDisputeOpen(true)}
                    className="h-10 px-4 rounded-xl border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Raise Dispute
                  </Button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Game selector tabs */}
        {totalGames > 1 && (
          <div className="flex gap-2">
            {gameNumbers.map(g => (
              <button key={g} onClick={() => setActiveGame(g - 1)}
                className={cn(
                  'flex-1 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all',
                  activeGame === g - 1 ? 'bg-[#0B1F3A] text-white' : 'bg-white text-slate-400 border border-slate-100'
                )}>
                Game {g}
              </button>
            ))}
          </div>
        )}

        {/* Point-by-point timeline */}
        <div className="space-y-3">
          <h2 className="text-[11px] font-black text-slate-400 uppercase tracking-widest px-1">
            Point by Point — Game {activeGame + 1}
          </h2>

          {(eventsByGame[activeGame + 1] || []).length === 0 ? (
            <div className="py-12 text-center bg-white border-2 border-dashed border-slate-100 rounded-3xl">
              <p className="text-[10px] font-black text-slate-400 uppercase italic">
                {isLive ? 'Waiting for first point...' : 'No events recorded for this game'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {[...(eventsByGame[activeGame + 1] || [])].reverse().map((e: any, idx: number) => {
                const scorerSide = e.side === 1 ? p1Name : p2Name;
                const isSideA = e.side === 1;
                const pointScore = e.score as [number, number] | undefined;

                return (
                  <div key={idx} className={cn(
                    'app-card p-3 flex items-center gap-3',
                    e.action?.toLowerCase() === 'error' && 'border-red-100'
                  )}>
                    {/* Score pill */}
                    {pointScore && (
                      <div className="bg-slate-50 rounded-lg px-2.5 py-1 text-center shrink-0 min-w-[48px]">
                        <p className="text-sm font-black font-mono text-[#0B1F3A]">
                          {pointScore[0]}–{pointScore[1]}
                        </p>
                      </div>
                    )}

                    {/* Action icon */}
                    <div className="shrink-0">
                      {actionIcon(e.action)}
                    </div>

                    {/* Description */}
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-black text-[#0B1F3A] uppercase leading-tight">
                        {actionLabel(e.action)}
                        {e.action?.toLowerCase() === 'error' ? ' (opponent gains)' : ''}
                      </p>
                      <p className={cn(
                        'text-[9px] font-bold uppercase tracking-widest truncate',
                        isSideA ? 'text-sky-500' : 'text-slate-500'
                      )}>
                        {scorerSide}
                      </p>
                    </div>

                    {/* Time */}
                    {e.timestamp && (
                      <p className="text-[8px] font-black text-slate-300 uppercase shrink-0">
                        {new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* View live broadcast if still active */}
        {(isLive || isDone) && (
          <Button
            onClick={() => navigate(`/broadcast/${id}`)}
            className="w-full h-14 bg-[#0B1F3A] text-white rounded-2xl font-black text-[11px] uppercase tracking-widest border-none shadow-xl"
          >
            {isLive ? <><Radio className="h-4 w-4 mr-2 animate-pulse" /> Watch Live</> : <><Trophy className="h-4 w-4 mr-2" /> Full Broadcast</>}
          </Button>
        )}

      </main>

      <MatchResultCardModal
        open={showCardModal}
        onClose={() => setShowCardModal(false)}
        match={match}
        shareUrl={`${window.location.origin}/match/${id}`}
      />

      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">Raise Result Dispute</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Describe what looks wrong with the recorded score. Ranking updates are paused while an organizer reviews it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Reason</Label>
              <Select value={disputeReason} onValueChange={setDisputeReason}>
                <SelectTrigger className="h-10 rounded-xl bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="incorrect_score">Incorrect score</SelectItem>
                  <SelectItem value="wrong_winner">Wrong winner recorded</SelectItem>
                  <SelectItem value="unauthorized_scorer">Unauthorized scorer</SelectItem>
                  <SelectItem value="match_not_played">Match not played / walkover</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Explanation</Label>
              <Textarea rows={3} value={disputeNote} onChange={e => setDisputeNote(e.target.value)}
                className="rounded-xl bg-background border-border" placeholder="Provide game scores or details..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDisputeOpen(false)} className="h-10 rounded-xl text-xs">Cancel</Button>
              <Button onClick={handleDisputeSubmit} disabled={submittingDispute}
                className="h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">
                {submittingDispute ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Submit Dispute'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MatchScorecard;
