import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Trophy, Calendar, Users, MapPin,
  ChevronLeft, Activity, Globe, Loader2,
  Copy, Check, Download, Lock, Shuffle, Star,
  CheckCircle2, XCircle, Clock, RefreshCw,
  Zap, User, Phone, ShieldCheck, X,
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { TournamentAPI, MatchAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { INDIAN_STATES, STATE_DISTRICTS } from '@/data/locations';
import { useSmartBack } from '@/hooks/use-smart-back';
const getErrorMessage = (error: unknown): string => typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' ? error.message : '';

// ── Status badge colours ───────────────────────────────────────────────────
const STATUS_COLORS: Record<string, string> = {
  registration_open:   'bg-green-500',
  registration_closed: 'bg-amber-500',
  draw_generated:      'bg-sky-500',
  in_progress:         'bg-red-500',
  completed:           'bg-slate-400',
  draft:               'bg-slate-300',
};

const STATUS_LABELS: Record<string, string> = {
  registration_open:   'Registration Open',
  registration_closed: 'Registration Closed',
  draw_generated:      'Draw Generated',
  in_progress:         'In Progress',
  completed:           'Completed',
  draft:               'Draft',
};

// ── Round labels (knockout) ────────────────────────────────────────────────
function roundLabel(round: number, totalRounds: number): string {
  const diff = totalRounds - round;
  if (diff === 0) return 'Final';
  if (diff === 1) return 'Semi Final';
  if (diff === 2) return 'Quarter Final';
  return `Round ${round}`;
}

// ── Bracket view ───────────────────────────────────────────────────────────
const BracketView = ({
  bracket, participants, onResult, isCreator
}: {
  bracket: any[];
  participants: any[];
  onResult: (matchId: string, winnerId: string) => void;
  isCreator: boolean;
}) => {
  const pMap: Record<string, any> = {};
  participants.forEach(p => { pMap[String(p._id)] = p; });

  const rounds = [...new Set(bracket.map(m => m.round))].sort((a, b) => a - b);
  const maxRound = Math.max(...rounds);

  return (
    <div className="overflow-x-auto pb-4">
      <div className="flex gap-6 min-w-max">
        {rounds.map(round => (
          <div key={round} className="flex flex-col gap-4 w-56">
            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 text-center">
              {roundLabel(round, maxRound)}
            </p>
            {bracket.filter(m => m.round === round).map((match: any) => {
              const pA = pMap[String(match.participantA)];
              const pB = pMap[String(match.participantB)];
              const winner = match.winner ? String(match.winner) : null;
              const isBye = match.status === 'bye';
              const isDone = match.status === 'completed' || isBye;

              return (
                <div key={String(match._id)} className={cn(
                  'bg-white border rounded-2xl overflow-hidden shadow-sm',
                  isDone ? 'border-slate-100 opacity-80' : 'border-sky-200'
                )}>
                  {/* Participant A */}
                  <div className={cn('px-4 py-2.5 flex items-center justify-between border-b border-slate-50',
                    winner === String(match.participantA) ? 'bg-sky-50' : '')}>
                    <span className={cn('text-xs font-black uppercase truncate max-w-[120px]',
                      winner === String(match.participantA) ? 'text-sky-600' : 'text-[#0B1F3A]')}>
                      {pA?.name || (isBye ? 'BYE' : 'TBD')}
                    </span>
                    {!isDone && pA && pB && isCreator && (
                      <button onClick={() => onResult(String(match._id), String(match.participantA))}
                        className="text-[8px] font-black bg-sky-500 text-white px-2 py-1 rounded-lg ml-2 hover:bg-sky-600 transition">
                        WIN
                      </button>
                    )}
                  </div>
                  {/* Participant B */}
                  <div className={cn('px-4 py-2.5 flex items-center justify-between',
                    winner === String(match.participantB) ? 'bg-sky-50' : '')}>
                    <span className={cn('text-xs font-black uppercase truncate max-w-[120px]',
                      winner === String(match.participantB) ? 'text-sky-600' : 'text-[#0B1F3A]')}>
                      {pB?.name || (isBye ? 'BYE' : 'TBD')}
                    </span>
                    {!isDone && pA && pB && isCreator && (
                      <button onClick={() => onResult(String(match._id), String(match.participantB))}
                        className="text-[8px] font-black bg-sky-500 text-white px-2 py-1 rounded-lg ml-2 hover:bg-sky-600 transition">
                        WIN
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

import BracketTree from '@/components/tournament/BracketTree';

// ── Standings view (Round Robin) ───────────────────────────────────────────
const StandingsView = ({ standings }: { standings: any[] }) => (
  <div className="space-y-2">
    <div className="grid grid-cols-6 gap-2 px-4 py-2">
      {['#', 'Player', 'P', 'W', 'L', 'Pts'].map(h => (
        <span key={h} className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-center">{h}</span>
      ))}
    </div>
    {standings.map((row: any, idx: number) => (
      <div key={idx} className={cn('grid grid-cols-6 gap-2 px-4 py-3 rounded-2xl items-center',
        idx === 0 ? 'bg-sky-50 border border-sky-100' : 'bg-white border border-slate-50')}>
        <span className={cn('text-sm font-black text-center', idx === 0 ? 'text-yellow-500' : 'text-slate-400')}>
          {idx === 0 ? '🥇' : `#${idx + 1}`}
        </span>
        <span className="text-xs font-black text-[#0B1F3A] uppercase col-span-1 truncate">{row.participant?.name || '—'}</span>
        <span className="text-xs font-black text-slate-500 text-center">{row.played}</span>
        <span className="text-xs font-black text-green-600 text-center">{row.wins}</span>
        <span className="text-xs font-black text-red-400 text-center">{row.losses}</span>
        <span className="text-sm font-black text-sky-600 text-center">{row.points}</span>
      </div>
    ))}
  </div>
);

// ── Main page ──────────────────────────────────────────────────────────────
const TournamentDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack   = useSmartBack('/tournaments');

  const [tournament,    setTournament]    = useState<any>(null);
  const [participants,  setParticipants]  = useState<any[]>([]);
  const [bracket,       setBracket]       = useState<any[]>([]);
  const [standings,     setStandings]     = useState<any[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [loadError,     setLoadError]     = useState(false);
  const [notFound,      setNotFound]      = useState(false);
  const [activeTab,     setActiveTab]     = useState<'roster'|'bracket'|'standings'|'manage'>('roster');
  const [scheduleModal, setScheduleModal] = useState<{ matchId: string } | null>(null);
  const [scheduleForm, setScheduleForm]   = useState({ date: '', time: '', court: '' });
  const [scheduling, setScheduling]       = useState(false);
  const [copied,        setCopied]        = useState(false);

  // ── Inline registration state ──────────────────────────────────────────
  const [showRegPanel,  setShowRegPanel]  = useState(false);
  const [regLoading,    setRegLoading]    = useState(false);
  const [regSuccess,    setRegSuccess]    = useState(false);
  const [guestForm,     setGuestForm]     = useState({
    name: '', phone: '', gender: '', state: '', district: '',
    partner_name: '', partner_phone: '',
  });

  // Current logged-in user
  const currentUserId = (() => {
    try { return JSON.parse(localStorage.getItem('userProfile') || '{}')._id || ''; } catch { return ''; }
  })();

  // Lock background scroll & support Escape close for portaled tournament modals
  const anyModalOpen = showRegPanel || Boolean(scheduleModal);
  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRegPanel(false);
        setRegSuccess(false);
        setScheduleModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [anyModalOpen]);

  const load = useCallback(async (attempt = 0) => {
    if (!id) return;
    if (attempt === 0) { setLoading(true); setNotFound(false); }
    try {
      const t = await TournamentAPI.getById(id);
      setTournament({ ...t, id: t._id || t.id });
      setLoading(false);

      TournamentAPI.getParticipants(id).then(setParticipants).catch(() => {});
      if (['draw_generated', 'in_progress', 'completed'].includes(t.status)) {
        TournamentAPI.getBracket(t._id || t.id).then(setBracket).catch(() => {});
      }
      if (t.format === 'round_robin' && ['in_progress', 'completed'].includes(t.status)) {
        TournamentAPI.getStandings(t._id || t.id).then(setStandings).catch(() => {});
      }
    } catch (e: unknown) {
      const msg = getErrorMessage(e)?.toLowerCase() || '';
      if (msg.includes('not found') || msg.includes('404')) {
        setNotFound(true);
        setLoading(false);
      } else if (attempt < 5) {
        setTimeout(() => load(attempt + 1), 2000);
      } else {
        setLoadError(true);
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const handleStartTournamentMatch = async (_bracketMatchId: string, linkedMatchId: string) => {
    try {
      await MatchAPI.start(linkedMatchId);
      navigate(`/scoring/${linkedMatchId}`);
    } catch {
      navigate(`/scoring/${linkedMatchId}`);
    }
  };

  const handleScheduleMatch = async () => {
    if (!scheduleModal || !scheduleForm.date || !scheduleForm.time) {
      showError('Please set date and time'); return;
    }
    setScheduling(true);
    try {
      const scheduledAt = new Date(`${scheduleForm.date}T${scheduleForm.time}:00`).toISOString();
      await TournamentAPI.scheduleMatch(id!, scheduleModal.matchId, {
        scheduledAt,
        court: scheduleForm.court || undefined,
      });
      showSuccess('Match scheduled!');
      setScheduleModal(null);
      setScheduleForm({ date: '', time: '', court: '' });
      load();
    } catch (e: unknown) {
      showError(getErrorMessage(e));
    } finally {
      setScheduling(false);
    }
  };

  const handleGenerateDraw = async () => {
    if (!tournament) return;
    try {
      await TournamentAPI.generateDraw(tournament.id);
      showSuccess('Draw generated!');
      load();
      setActiveTab('bracket');
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleCloseReg = async () => {
    if (!tournament) return;
    try {
      await TournamentAPI.closeRegistration(tournament.id);
      showSuccess('Registration closed');
      load();
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleResult = async (bracketMatchId: string, winnerId: string) => {
    if (!tournament) return;
    try {
      await TournamentAPI.recordResult(tournament.id, bracketMatchId, winnerId);
      showSuccess('Result recorded!');
      load();
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleBye = async (bracketMatchId: string) => {
    if (!tournament) return;
    try {
      await TournamentAPI.byeMatch(tournament.id, bracketMatchId);
      showSuccess('Bye given — opponent advances');
      load();
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  // ── Auth helpers ───────────────────────────────────────────────────────
  const savedProfile: any = JSON.parse(localStorage.getItem('userProfile') || 'null');
  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' && !!savedProfile;
  const isDoubles = tournament?.category === 'doubles';

  // ── Direct registration (inline — same logic as RegisterParticipant) ───
  const handleDirectRegister = async () => {
    if (!tournament) return;
    setRegLoading(true);
    try {
      if (isLoggedIn) {
        await TournamentAPI.addParticipant(tournament.id, {
          name:       savedProfile.name,
          phone:      savedProfile.mobile,
          gender:     savedProfile.gender,
          state:      savedProfile.state,
          district:   savedProfile.district,
          smash_id:   savedProfile.smashId || savedProfile.smash_id,
          user_id:    savedProfile._id,
          ...(isDoubles && guestForm.partner_name && {
            partner_name:  guestForm.partner_name,
            partner_phone: guestForm.partner_phone,
          }),
        });
      } else {
        if (!guestForm.name || !guestForm.phone || !guestForm.gender || !guestForm.state || !guestForm.district) {
          showError('Please complete all required fields.');
          setRegLoading(false);
          return;
        }
        if (isDoubles && !guestForm.partner_name) {
          showError("Please enter your partner's name.");
          setRegLoading(false);
          return;
        }
        await TournamentAPI.addParticipant(tournament.id, {
          name:       guestForm.name,
          phone:      guestForm.phone,
          gender:     guestForm.gender,
          state:      guestForm.state,
          district:   guestForm.district,
          smash_id:   `GUEST_${Date.now().toString().slice(-5)}`,
          ...(isDoubles && {
            partner_name:  guestForm.partner_name,
            partner_phone: guestForm.partner_phone,
          }),
        });
      }
      setRegSuccess(true);
      showSuccess('Registration submitted — pending organizer approval!');
      // Refresh participants list
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) {
      showError(getErrorMessage(e) || 'Registration failed');
    } finally {
      setRegLoading(false);
    }
  };

  // Find the current user's participant entry in this tournament (prefer authoritative IDs)
  const myParticipant = participants.find(p => {
    if (currentUserId && p.user_id && String(p.user_id) === currentUserId) return true;
    const mySmashId = savedProfile?.smashId || savedProfile?.smash_id;
    if (mySmashId && p.smash_id && String(p.smash_id).toLowerCase() === String(mySmashId).toLowerCase()) return true;
    if (savedProfile?.mobile && p.phone && String(p.phone).trim() === String(savedProfile.mobile).trim()) return true;
    return false;
  });

  const handleApprove = async (participantId: string) => {
    try {
      await TournamentAPI.approveParticipant(tournament.id, participantId);
      showSuccess('Participant accepted');
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleReject = async (participantId: string) => {
    try {
      await TournamentAPI.rejectParticipant(tournament.id, participantId);
      showSuccess('Participant rejected');
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const regLink = tournament ? `${window.location.origin}/register/${tournament.slug}` : '';
  const qrUrl   = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(regLink)}`;

  const downloadQR = async () => {
    try {
      const res  = await fetch(qrUrl);
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = `QR_${tournament.name.replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a); URL.revokeObjectURL(url);
      showSuccess('QR Downloaded!');
    } catch { showError('Download failed'); }
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
      <Loader2 className="h-10 w-10 text-sky-500 animate-spin" />
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Loading tournament...</p>
    </div>
  );

  if (loadError) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-4 text-center">
      <Trophy className="h-14 w-14 text-muted-foreground/30" />
      <div className="space-y-1">
        <p className="font-black text-foreground uppercase text-sm">Unable to load tournament</p>
        <p className="text-xs text-muted-foreground">The server may be temporarily unreachable. Please try again.</p>
      </div>
      <div className="flex gap-3">
        <Button onClick={() => { setLoadError(false); load(0); }} className="bg-[#0B1F3A] dark:bg-sky-500 text-white px-6 h-11 rounded-xl font-black uppercase text-[10px] gap-2">
          <RefreshCw className="h-4 w-4" /> Retry
        </Button>
        <Button variant="outline" onClick={() => navigate('/tournaments')} className="px-6 h-11 rounded-xl font-black uppercase text-[10px]">
          Back
        </Button>
      </div>
    </div>
  );

  if (notFound || !tournament) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
      <Trophy className="h-16 w-16 text-slate-200" />
      <p className="font-black text-slate-400 uppercase text-xs tracking-widest">Tournament not found</p>
      <Button onClick={() => navigate('/tournaments')} className="bg-[#0B1F3A] text-white px-10 h-14 rounded-2xl font-black uppercase text-[10px]">
        Back to Tournaments
      </Button>
    </div>
  );

  const isKnockout = tournament.format === 'knockout';
  const isRR       = tournament.format === 'round_robin';
  // Creator: must have matching creatorId AND be logged in
  const isCreator  = !!currentUserId && !!tournament.creatorId &&
    String(tournament.creatorId) === String(currentUserId);
  const canClose   = isCreator && tournament.status === 'registration_open';
  const canDraw    = isCreator && ['registration_open', 'registration_closed'].includes(tournament.status);
  const hasBracket = bracket.length > 0;
  const winnerP    = participants.find(p => String(p._id) === String(tournament.winner));

  const pendingPs  = participants.filter(p => p.status === 'pending');
  const acceptedPs = participants.filter(p => ['accepted', 'registered', 'confirmed'].includes(p.status));
  const rejectedPs = participants.filter(p => p.status === 'rejected');

  // Deadline & capacity helpers
  const activeCount = pendingPs.length + acceptedPs.length;
  const isFull = !!tournament.max_participants && activeCount >= tournament.max_participants;
  const deadlinePassed = tournament.reg_deadline &&
    new Date() > new Date(tournament.reg_deadline + 'T23:59:59');
  const deadlineLabel = tournament.reg_deadline
    ? new Date(tournament.reg_deadline + 'T12:00:00').toLocaleDateString('en-IN', { dateStyle: 'medium' })
    : null;

  const tabs = [
    { id: 'roster',    label: 'Roster',   show: true },
    { id: 'bracket',   label: isRR ? 'Fixtures' : 'Bracket', show: hasBracket },
    { id: 'standings', label: 'Standings', show: isRR && standings.length > 0 },
    { id: 'manage',    label: `Manage${pendingPs.length > 0 ? ` (${pendingPs.length})` : ''}`, show: isCreator },
  ].filter(t => t.show);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0B1F3A] pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">

        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button onClick={goBack} aria-label="Back" className="p-2 -ml-2 text-slate-400 hover:text-[#0B1F3A] md:hidden">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <div className="flex items-center gap-2">
              <Globe className="h-3.5 w-3.5 text-sky-500" />
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Tournament Detail</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Badge className={cn('text-white border-none font-black px-4 h-6 text-[8px] uppercase rounded-full', STATUS_COLORS[tournament.status] || 'bg-slate-400')}>
                {STATUS_LABELS[tournament.status] || tournament.status}
              </Badge>
              <Badge variant="outline" className="font-black text-[8px] uppercase px-3 h-6">
                {tournament.format === 'round_robin' ? 'Round Robin' : 'Knockout'} · {tournament.category}
              </Badge>
            </div>
            <h1 className="text-3xl font-black tracking-tight uppercase italic leading-none">{tournament.name}</h1>
            <div className="flex flex-wrap gap-4 text-[10px] text-slate-400 font-black uppercase tracking-widest">
              {tournament.city      && <span className="flex items-center gap-1.5"><MapPin     className="h-3.5 w-3.5 text-sky-500" /> {tournament.city}</span>}
              {tournament.start_date && <span className="flex items-center gap-1.5"><Calendar   className="h-3.5 w-3.5 text-sky-500" /> {tournament.start_date}</span>}
              <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-sky-500" /> {activeCount} / {tournament.max_participants}</span>
              {deadlineLabel && (
                <span className={cn('flex items-center gap-1.5', deadlinePassed ? 'text-red-400' : 'text-amber-500')}>
                  <Calendar className="h-3.5 w-3.5" />
                  Reg. Deadline: {deadlineLabel}{deadlinePassed ? ' (Closed)' : ''}
                </span>
              )}
            </div>
          </div>

          {/* Winner banner */}
          {tournament.status === 'completed' && winnerP && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-3xl p-5 flex items-center gap-4">
              <Trophy className="h-8 w-8 text-yellow-500 shrink-0" />
              <div>
                <p className="text-[9px] font-black text-yellow-600 uppercase tracking-widest">Tournament Winner</p>
                <p className="text-xl font-black text-[#0B1F3A] uppercase italic">{winnerP.name}</p>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-3">
            {canClose && (
              <Button onClick={handleCloseReg} variant="outline" className="h-11 rounded-xl font-black text-[10px] uppercase gap-2 border-amber-200 text-amber-600 hover:bg-amber-50">
                <Lock className="h-4 w-4" /> Close Registration
              </Button>
            )}
            {canDraw && participants.length >= 2 && (
              <Button onClick={handleGenerateDraw} className="h-11 rounded-xl bg-[#0B1F3A] text-white font-black text-[10px] uppercase gap-2 shadow-lg hover:bg-sky-500 transition">
                <Shuffle className="h-4 w-4" /> Generate Draw
              </Button>
            )}
            {/* Primary Register Now CTA — visible to any non-creator when reg is open */}
            {!isCreator && (
              myParticipant ? (
                <div className={cn('h-11 px-5 rounded-xl font-black text-[10px] uppercase flex items-center gap-2',
                  myParticipant.status === 'pending'   && 'bg-amber-100 text-amber-700',
                  ['accepted','registered','confirmed'].includes(myParticipant.status) && 'bg-green-100 text-green-700',
                  myParticipant.status === 'rejected'  && 'bg-red-100 text-red-500',
                )}>
                  <CheckCircle2 className="h-4 w-4" />
                  {myParticipant.status === 'pending'   && 'Application Pending'}
                  {['accepted','registered','confirmed'].includes(myParticipant.status) && 'Registered'}
                  {myParticipant.status === 'rejected'  && 'Application Rejected'}
                </div>
              ) : tournament.status !== 'registration_open' ? (
                <div className="h-11 px-5 rounded-xl font-black text-[10px] uppercase flex items-center gap-2 bg-muted text-muted-foreground">
                  <Lock className="h-4 w-4" /> Registration Closed
                </div>
              ) : deadlinePassed ? (
                <div className="h-11 px-5 rounded-xl font-black text-[10px] uppercase flex items-center gap-2 bg-red-100 text-red-600">
                  <Clock className="h-4 w-4" /> Deadline Passed
                </div>
              ) : isFull ? (
                <div className="h-11 px-5 rounded-xl font-black text-[10px] uppercase flex items-center gap-2 bg-amber-100 text-amber-700">
                  <Users className="h-4 w-4" /> Tournament Full
                </div>
              ) : (
                <Button onClick={() => setShowRegPanel(true)}
                  className="h-11 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-black text-[10px] uppercase gap-2 shadow-lg">
                  <Zap className="h-4 w-4 fill-current" /> Register Now
                </Button>
              )
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">

            {/* Tabs */}
            {tabs.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {tabs.map(tab => (
                  <button key={tab.id} onClick={() => setActiveTab(tab.id as any)}
                    className={cn('px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                      activeTab === tab.id ? 'bg-[#0B1F3A] text-white' : 'bg-white text-slate-400 border border-slate-100')}>
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Roster */}
            {activeTab === 'roster' && (
              <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                  <h3 className="text-sm font-black uppercase italic">Entry Roster</h3>
                  <Activity className="h-4 w-4 text-sky-500" />
                </div>
                {acceptedPs.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {acceptedPs.map((p: any) => (
                      <div key={String(p._id)} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-black text-[10px] uppercase shrink-0">
                          {p.name[0]}
                        </div>
                        <div className="overflow-hidden flex-1">
                          <p className="font-black text-[#0B1F3A] uppercase text-xs truncate">{p.name}</p>
                          {p.partner_name && <p className="text-[9px] font-bold text-sky-500 truncate">+ {p.partner_name}</p>}
                          <p className="text-[8px] font-bold text-slate-400 uppercase truncate">{p.smash_id || 'Registered'}</p>
                        </div>
                        {p.status === 'winner' && <Star className="h-4 w-4 text-yellow-500 shrink-0" />}
                        {p.status === 'eliminated' && <span className="text-[8px] font-black text-red-400 uppercase">Out</span>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-20 text-center opacity-40">
                    <Users className="h-10 w-10 mx-auto text-slate-200 mb-3" />
                    <p className="font-black text-slate-400 uppercase text-[9px]">No confirmed entries yet</p>
                  </div>
                )}
              </div>
            )}

            {/* Bracket */}
            {activeTab === 'bracket' && hasBracket && (
              <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                  <h3 className="text-sm font-black uppercase italic">
                    {isKnockout ? 'Knockout Bracket' : 'Round Robin Fixtures'}
                  </h3>
                  <Trophy className="h-4 w-4 text-sky-500" />
                </div>
                <BracketTree
                  bracket={bracket}
                  onResult={isCreator ? handleResult : undefined}
                  onBye={handleBye}
                  onSchedule={isCreator ? (matchId) => setScheduleModal({ matchId }) : undefined}
                  onStart={isCreator ? handleStartTournamentMatch : undefined}
                  currentParticipantId={myParticipant ? String(myParticipant._id) : undefined}
                />
              </div>
            )}

            {/* Standings */}
            {activeTab === 'standings' && standings.length > 0 && (
              <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                  <h3 className="text-sm font-black uppercase italic">Standings</h3>
                  <Activity className="h-4 w-4 text-sky-500" />
                </div>
                <StandingsView standings={standings} />
              </div>
            )}

            {/* Manage — creator only */}
            {activeTab === 'manage' && isCreator && (
              <div className="space-y-6">
                {/* Pending */}
                <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-50 pb-4">
                    <Clock className="h-4 w-4 text-amber-500" />
                    <h3 className="text-sm font-black uppercase italic">Pending Applications</h3>
                    {pendingPs.length > 0 && (
                      <span className="ml-auto bg-amber-100 text-amber-700 text-[9px] font-black px-2 py-0.5 rounded-full uppercase">{pendingPs.length}</span>
                    )}
                  </div>
                  {pendingPs.length > 0 ? pendingPs.map(p => (
                    <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-2xl bg-amber-50 border border-amber-100">
                      <div className="h-9 w-9 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-black text-[10px] uppercase shrink-0">{p.name[0]}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-[#0B1F3A] uppercase text-xs truncate">{p.name}</p>
                        {p.partner_name && <p className="text-[9px] text-sky-500 truncate">+ {p.partner_name}</p>}
                        <p className="text-[8px] text-slate-400 uppercase">{p.smash_id || '—'} · {p.state || '—'}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button onClick={() => handleApprove(String(p._id))}
                          className="h-8 px-3 bg-green-500 text-white rounded-xl text-[8px] font-black uppercase hover:bg-green-600 transition flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Accept
                        </button>
                        <button onClick={() => handleReject(String(p._id))}
                          className="h-8 px-3 bg-red-400 text-white rounded-xl text-[8px] font-black uppercase hover:bg-red-500 transition flex items-center gap-1">
                          <XCircle className="h-3 w-3" /> Reject
                        </button>
                      </div>
                    </div>
                  )) : (
                    <p className="text-[9px] font-black text-slate-400 uppercase italic py-4 text-center">No pending applications</p>
                  )}
                </div>

                {/* Accepted */}
                <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-50 pb-4">
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                    <h3 className="text-sm font-black uppercase italic">Accepted Participants</h3>
                    <span className="ml-auto bg-green-100 text-green-700 text-[9px] font-black px-2 py-0.5 rounded-full uppercase">{acceptedPs.length}</span>
                  </div>
                  {acceptedPs.length > 0 ? acceptedPs.map(p => (
                    <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="h-9 w-9 rounded-full bg-green-500 flex items-center justify-center text-white font-black text-[10px] uppercase shrink-0">{p.name[0]}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-[#0B1F3A] uppercase text-xs truncate">{p.name}</p>
                        {p.partner_name && <p className="text-[9px] text-sky-500 truncate">+ {p.partner_name}</p>}
                        <p className="text-[8px] text-slate-400 uppercase">{p.smash_id || '—'}</p>
                      </div>
                      <Star className="h-4 w-4 text-green-400 shrink-0" />
                    </div>
                  )) : (
                    <p className="text-[9px] font-black text-slate-400 uppercase italic py-4 text-center">No accepted participants yet</p>
                  )}
                </div>

                {/* Rejected */}
                {rejectedPs.length > 0 && (
                  <div className="bg-white rounded-[2.5rem] border border-slate-100 p-6 shadow-sm space-y-4">
                    <div className="flex items-center gap-2 border-b border-slate-50 pb-4">
                      <XCircle className="h-4 w-4 text-red-400" />
                      <h3 className="text-sm font-black uppercase italic">Rejected Applications</h3>
                    </div>
                    {rejectedPs.map(p => (
                      <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-2xl bg-red-50 border border-red-100 opacity-70">
                        <div className="h-9 w-9 rounded-full bg-red-200 flex items-center justify-center text-red-500 font-black text-[10px] uppercase shrink-0">{p.name[0]}</div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-slate-500 uppercase text-xs truncate">{p.name}</p>
                          <p className="text-[8px] text-slate-400 uppercase">{p.smash_id || '—'}</p>
                        </div>
                        <XCircle className="h-4 w-4 text-red-300 shrink-0" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sidebar — QR / registration */}
          <div className="lg:col-span-4 space-y-6">
            {tournament.status === 'registration_open' && (
              <div className="bg-[#0B1F3A] p-8 rounded-[2.5rem] text-white space-y-5 shadow-xl">
                <Trophy className="h-8 w-8 text-sky-400" />
                <div className="bg-white p-3 rounded-2xl shadow-inner inline-block relative">
                  <img src={qrUrl} alt="QR" className="w-full aspect-square rounded-lg" />
                  <Button onClick={downloadQR} className="absolute -bottom-2 -right-2 h-10 w-10 bg-sky-500 text-white rounded-xl shadow-lg border-none p-0">
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
                <div className="space-y-2">
                  <p className="text-[9px] text-white/50 font-bold uppercase tracking-widest">Athlete Entry Link</p>
                  <div className="flex gap-2">
                    <div className="flex-1 h-10 bg-white/10 rounded-xl px-3 flex items-center overflow-hidden">
                      <span className="text-[9px] font-mono text-white/60 truncate">{regLink}</span>
                    </div>
                    <Button onClick={() => { navigator.clipboard.writeText(regLink); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                      className="h-10 w-10 bg-sky-500 text-white rounded-xl shrink-0 border-none p-0">
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Tournament info card */}
            <div className="bg-white border border-slate-100 rounded-[2rem] p-6 shadow-sm space-y-4">
              <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Tournament Info</h4>
              {[
                { label: 'Format',    val: tournament.format === 'round_robin' ? 'Round Robin' : 'Knockout' },
                { label: 'Category',  val: tournament.category },
                { label: 'Organizer', val: tournament.organizer || '—' },
                { label: 'Reg. Deadline', val: deadlineLabel || '—' },
                { label: 'Max Entry', val: tournament.max_participants },
                { label: 'Entries',   val: activeCount },
              ].map(({ label, val }) => (
                <div key={label} className="flex justify-between items-center py-2 border-b border-slate-50 last:border-0">
                  <span className="text-[10px] font-black text-slate-400 uppercase">{label}</span>
                  <span className="text-xs font-black text-[#0B1F3A] uppercase">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* ── Inline Registration Panel (Portaled above AppShell chrome) ───── */}
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {showRegPanel && (
          <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4 overscroll-contain">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Tournament registration"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }} transition={{ duration: 0.2 }}
              className="bg-white dark:bg-card w-full sm:max-w-md sm:rounded-[2.5rem] rounded-t-[2.5rem] shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain border border-border"
            >
              {/* Modal header */}
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <div>
                  <p className="text-[9px] font-black text-sky-500 uppercase tracking-widest">Tournament Entry</p>
                  <h3 className="font-black text-[#0B1F3A] uppercase italic text-lg leading-tight">{tournament.name}</h3>
                </div>
                <button onClick={() => { setShowRegPanel(false); setRegSuccess(false); }}
                  className="h-9 w-9 rounded-2xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">
                  <X className="h-4 w-4 text-slate-500" />
                </button>
              </div>

              <div className="p-6">
                <AnimatePresence mode="wait">
                  {/* Success state */}
                  {regSuccess ? (
                    <motion.div key="success" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                      className="text-center space-y-5 py-4">
                      <div className="h-20 w-20 bg-green-100 rounded-full flex items-center justify-center mx-auto border-2 border-green-200">
                        <Check className="h-10 w-10 text-green-500 stroke-[3px]" />
                      </div>
                      <div>
                        <h4 className="text-xl font-black text-[#0B1F3A] uppercase italic">Entry Submitted</h4>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">
                          Pending organizer approval
                        </p>
                      </div>
                      <Button onClick={() => { setShowRegPanel(false); setRegSuccess(false); }}
                        className="w-full h-12 bg-[#0B1F3A] text-white font-black rounded-xl uppercase tracking-widest text-[10px]">
                        Done
                      </Button>
                    </motion.div>

                  ) : isLoggedIn ? (
                    /* ── Logged-in: one-tap confirm ── */
                    <motion.div key="loggedin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
                      <div className="flex items-center gap-3 p-4 bg-sky-50 rounded-2xl border border-sky-100">
                        <ShieldCheck className="h-5 w-5 text-sky-500 shrink-0" />
                        <p className="text-[10px] font-black text-sky-700 uppercase tracking-widest">
                          Registering with your SmashLive profile
                        </p>
                      </div>

                      {/* Profile preview */}
                      <div className="p-4 rounded-2xl bg-[#0B1F3A] flex items-center gap-4">
                        <div className="h-12 w-12 rounded-full bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 font-black text-lg uppercase shrink-0">
                          {savedProfile?.name?.[0]}
                        </div>
                        <div>
                          <p className="font-black text-white uppercase italic leading-tight">{savedProfile?.name}</p>
                          <p className="text-[9px] font-black text-sky-400 uppercase tracking-widest">
                            {savedProfile?.smashId || savedProfile?.smash_id || 'SmashLive Athlete'}
                          </p>
                          <p className="text-[9px] text-white/40 uppercase font-bold">
                            {savedProfile?.state}{savedProfile?.district ? ` · ${savedProfile.district}` : ''}
                          </p>
                        </div>
                      </div>

                      {/* Doubles partner */}
                      {isDoubles && (
                        <div className="space-y-3 p-4 bg-sky-50 rounded-2xl border border-sky-100">
                          <Label className="text-[10px] font-black uppercase text-sky-600">Partner Name</Label>
                          <div className="relative">
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                            <Input value={guestForm.partner_name}
                              onChange={e => setGuestForm(f => ({ ...f, partner_name: e.target.value }))}
                              className="h-12 rounded-xl bg-white border-sky-100 font-bold pl-12" placeholder="Partner full name" />
                          </div>
                          <div className="relative">
                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                            <Input value={guestForm.partner_phone}
                              onChange={e => setGuestForm(f => ({ ...f, partner_phone: e.target.value.replace(/\D/g, '') }))}
                              className="h-12 rounded-xl bg-white border-sky-100 font-bold pl-12" placeholder="Partner mobile (optional)" maxLength={10} />
                          </div>
                        </div>
                      )}

                      <Button onClick={handleDirectRegister} disabled={regLoading}
                        className="w-full h-14 bg-sky-500 hover:bg-sky-600 text-white font-black uppercase tracking-widest text-[11px] rounded-xl shadow-xl gap-3">
                        {regLoading ? <Loader2 className="animate-spin h-5 w-5" /> : <><Zap className="h-5 w-5 fill-current" /> Confirm Entry</>}
                      </Button>
                    </motion.div>

                  ) : (
                    /* ── Guest: full form ── */
                    <motion.div key="guest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
                      <div className="flex items-center gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
                        <Zap className="h-5 w-5 text-amber-500 shrink-0" />
                        <div>
                          <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">No SmashLive account?</p>
                          <button onClick={() => navigate('/login')}
                            className="text-[9px] font-black text-sky-500 underline underline-offset-2">
                            Sign in for instant entry →
                          </button>
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Full Name</Label>
                          <div className="relative">
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                            <Input value={guestForm.name} onChange={e => setGuestForm(f => ({ ...f, name: e.target.value }))}
                              className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold pl-12" placeholder="Your full name" />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Gender</Label>
                            <Select onValueChange={v => setGuestForm(f => ({ ...f, gender: v }))}>
                              <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
                              <SelectContent className="rounded-xl">
                                <SelectItem value="male">Male</SelectItem>
                                <SelectItem value="female">Female</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Mobile</Label>
                            <div className="relative">
                              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                              <Input value={guestForm.phone} onChange={e => setGuestForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '') }))}
                                className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold pl-10" placeholder="10 digits" maxLength={10} />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">State</Label>
                            <Select value={guestForm.state} onValueChange={v => setGuestForm(f => ({ ...f, state: v, district: '' }))}>
                              <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold text-sm"><SelectValue placeholder="State" /></SelectTrigger>
                              <SelectContent className="rounded-xl max-h-60">
                                {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">District</Label>
                            <Select value={guestForm.district} onValueChange={v => setGuestForm(f => ({ ...f, district: v }))} disabled={!guestForm.state}>
                              <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold text-sm"><SelectValue placeholder="District" /></SelectTrigger>
                              <SelectContent className="rounded-xl max-h-60">
                                {guestForm.state && STATE_DISTRICTS[guestForm.state]?.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        {isDoubles && (
                          <div className="space-y-3 p-4 bg-sky-50 rounded-2xl border border-sky-100">
                            <Label className="text-[10px] font-black uppercase text-sky-600">Partner (Doubles)</Label>
                            <div className="relative">
                              <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                              <Input value={guestForm.partner_name} onChange={e => setGuestForm(f => ({ ...f, partner_name: e.target.value }))}
                                className="h-12 rounded-xl bg-white border-sky-100 font-bold pl-12" placeholder="Partner full name" />
                            </div>
                            <div className="relative">
                              <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
                              <Input value={guestForm.partner_phone} onChange={e => setGuestForm(f => ({ ...f, partner_phone: e.target.value.replace(/\D/g, '') }))}
                                className="h-12 rounded-xl bg-white border-sky-100 font-bold pl-12" placeholder="Partner mobile (optional)" maxLength={10} />
                            </div>
                          </div>
                        )}
                      </div>

                      <Button onClick={handleDirectRegister} disabled={regLoading}
                        className="w-full h-14 bg-sky-500 hover:bg-sky-600 text-white font-black uppercase tracking-widest text-[10px] rounded-xl shadow-xl">
                        {regLoading ? <Loader2 className="animate-spin" /> : 'Submit Entry'}
                      </Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
      )}

      {/* Schedule Match Modal (Portaled above AppShell chrome) */}
      {scheduleModal && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Schedule match"
          className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 pb-6 sm:pb-8 overscroll-contain"
        >
          <div className="bg-white dark:bg-card rounded-[2.5rem] p-6 sm:p-8 w-full max-w-md space-y-5 shadow-2xl border border-border max-h-[90dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#0B1F3A] uppercase italic">Schedule Match</h3>
              <button onClick={() => setScheduleModal(null)} className="text-slate-300 hover:text-slate-500">✕</button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400">Date</label>
                  <input type="date" value={scheduleForm.date}
                    onChange={e => setScheduleForm(f => ({ ...f, date: e.target.value }))}
                    className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-100 font-bold text-sm focus:border-sky-500 outline-none" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400">Time</label>
                  <input type="time" value={scheduleForm.time}
                    onChange={e => setScheduleForm(f => ({ ...f, time: e.target.value }))}
                    className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-100 font-bold text-sm focus:border-sky-500 outline-none" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-400">Court (optional)</label>
                <input type="text" placeholder="e.g. Court 1" value={scheduleForm.court}
                  onChange={e => setScheduleForm(f => ({ ...f, court: e.target.value }))}
                  className="w-full h-12 px-4 rounded-xl bg-slate-50 border border-slate-100 font-bold text-sm focus:border-sky-500 outline-none" />
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <Button onClick={() => setScheduleModal(null)} variant="outline"
                className="flex-1 h-12 rounded-2xl font-black text-[10px] uppercase border-slate-200">
                Cancel
              </Button>
              <Button onClick={handleScheduleMatch} disabled={scheduling || !scheduleForm.date || !scheduleForm.time}
                className="flex-1 h-12 rounded-2xl bg-[#0B1F3A] text-white font-black text-[10px] uppercase hover:bg-sky-500 transition-all">
                {scheduling ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Schedule'}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default TournamentDetail;
