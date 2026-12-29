import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Trophy, Calendar, Users, MapPin,
  ChevronLeft, Activity, Globe, Loader2,
  Copy, Check, Download, Lock, Shuffle, Star,
  CheckCircle2, XCircle, Clock, RefreshCw,
  Zap, User, Phone, ShieldCheck, Mail, MessageSquare, Megaphone, AlertTriangle,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { useParams, useNavigate } from 'react-router-dom';
import { TournamentAPI, MatchAPI, TournamentExtrasAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { cn, safeJsonParse } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { INDIAN_STATES, STATE_DISTRICTS } from '@/data/locations';
import { useSmartBack } from '@/hooks/use-smart-back';
import { getTournamentRegUrl, getTournamentUrl, getQrCodeUrl } from '@/utils/publicUrl';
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
  <div className="space-y-1.5">
    <div className="grid grid-cols-6 gap-2 px-4 py-2">
      {['#', 'Player', 'P', 'W', 'L', 'Pts'].map(h => (
        <span key={h} className="text-xs font-medium text-muted-foreground text-center">{h}</span>
      ))}
    </div>
    {standings.map((row: any, idx: number) => (
      <div key={idx} className={cn('grid grid-cols-6 gap-2 px-4 py-3 rounded-xl items-center tabular-nums',
        idx === 0 ? 'bg-sky-500/10 border border-sky-500/20' : 'bg-muted/30 border border-border')}>
        <span className={cn('text-sm font-bold text-center', idx === 0 ? 'text-amber-500' : 'text-muted-foreground')}>
          {idx === 0 ? '1' : `#${idx + 1}`}
        </span>
        <span className="text-xs font-semibold text-foreground col-span-1 truncate">{row.participant?.name || '—'}</span>
        <span className="text-xs font-medium text-muted-foreground text-center">{row.played}</span>
        <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 text-center">{row.wins}</span>
        <span className="text-xs font-semibold text-red-500 text-center">{row.losses}</span>
        <span className="text-sm font-bold text-sky-600 dark:text-sky-400 text-center">{row.points}</span>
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
  const [activeTab,     setActiveTab]     = useState<'overview'|'bracket'|'standings'|'announcements'|'manage'>('overview');
  const [manageQuery,   setManageQuery]   = useState('');
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [announcementForm, setAnnouncementForm] = useState({ title: '', message: '', type: 'general' });
  const [postingAnnouncement, setPostingAnnouncement] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryMsg, setInquiryMsg] = useState('');
  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [rejectModal, setRejectModal] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [infoModal, setInfoModal] = useState<{ id: string; name: string } | null>(null);
  const [infoNote, setInfoNote] = useState('');
  const [scheduleModal, setScheduleModal] = useState<{ matchId: string } | null>(null);
  const [scheduleForm, setScheduleForm]   = useState({ date: '', time: '', court: '' });
  const [scheduling, setScheduling]       = useState(false);
  const [copied,        setCopied]        = useState(false);

  // ── Inline registration state ──────────────────────────────────────────
  const [showRegPanel,  setShowRegPanel]  = useState(false);
  const [regLoading,    setRegLoading]    = useState(false);
  const [regSuccess,    setRegSuccess]    = useState(false);
  const [guestForm,     setGuestForm]     = useState({
    name: '', phone: '', email: '', gender: '', state: '', district: '', club: '',
    playingLevel: 'intermediate', contactConsent: true, eligibilityDeclared: false,
    isMinor: false, guardianContact: '',
    partner_name: '', partner_phone: '',
  });

  // Current logged-in user
  const currentUserId = safeJsonParse<any>(localStorage.getItem('userProfile'), {})?._id || '';

  const load = useCallback(async (attempt = 0) => {
    if (!id) return;
    if (attempt === 0) { setLoading(true); setNotFound(false); }
    try {
      const t = await TournamentAPI.getById(id);
      setTournament({ ...t, id: t._id || t.id });
      setLoading(false);

      TournamentAPI.getParticipants(id).then(setParticipants).catch(() => {});
      TournamentExtrasAPI.getAnnouncements(t._id || t.id)
        .then((res) => setAnnouncements(res.announcements || []))
        .catch(() => {});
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
    } catch (e: unknown) {
      showError(getErrorMessage(e) || 'Only the tournament organizer can start or score this match.');
    }
  };

  const handleScheduleMatch = async () => {
    if (!scheduleModal || !scheduleForm.date || !scheduleForm.time) {
      showError('Please set date and time'); return;
    }
    setScheduling(true);
    try {
      const scheduledAt = new Date(`${scheduleForm.date}T${scheduleForm.time}:00`).toISOString();
      const res: any = await TournamentAPI.scheduleMatch(id!, scheduleModal.matchId, {
        scheduledAt,
        court: scheduleForm.court || undefined,
      });
      if (Array.isArray(res?.conflicts) && res.conflicts.length > 0) {
        showSuccess(`Match scheduled with ${res.conflicts.length} warning(s): ${res.conflicts[0].message}`);
      } else {
        showSuccess('Match scheduled!');
      }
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
  const savedProfile: any = safeJsonParse<any>(localStorage.getItem('userProfile'), null);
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
          email:      savedProfile.email,
          gender:     savedProfile.gender,
          state:      savedProfile.state,
          district:   savedProfile.district,
          club:       guestForm.club || savedProfile.club,
          playingLevel: guestForm.playingLevel,
          contactConsent: guestForm.contactConsent,
          eligibilityDeclared: guestForm.eligibilityDeclared,
          isMinor:    guestForm.isMinor,
          guardianContact: guestForm.isMinor ? guestForm.guardianContact : undefined,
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
          email:      guestForm.email || undefined,
          gender:     guestForm.gender,
          state:      guestForm.state,
          district:   guestForm.district,
          club:       guestForm.club || undefined,
          playingLevel: guestForm.playingLevel,
          contactConsent: guestForm.contactConsent,
          eligibilityDeclared: guestForm.eligibilityDeclared,
          isMinor:    guestForm.isMinor,
          guardianContact: guestForm.isMinor ? guestForm.guardianContact : undefined,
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

  const handleReject = async (participantId: string, reason?: string) => {
    try {
      await TournamentAPI.rejectParticipant(tournament.id, participantId, reason);
      showSuccess('Participant rejected');
      setRejectModal(null);
      setRejectReason('');
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleWaitlist = async (participantId: string) => {
    try {
      await TournamentExtrasAPI.waitlistParticipant(tournament.id, participantId);
      showSuccess('Participant moved to waitlist');
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handleRequestInfo = async () => {
    if (!infoModal || !infoNote.trim()) { showError('Enter a note for the player'); return; }
    try {
      await TournamentExtrasAPI.requestInfo(tournament.id, infoModal.id, infoNote.trim());
      showSuccess('Info request sent to player');
      setInfoModal(null);
      setInfoNote('');
      TournamentAPI.getParticipants(tournament.id).then(setParticipants).catch(() => {});
    } catch (e: unknown) { showError(getErrorMessage(e)); }
  };

  const handlePostAnnouncement = async () => {
    if (!announcementForm.title.trim() || !announcementForm.message.trim()) {
      showError('Title and message are required'); return;
    }
    setPostingAnnouncement(true);
    try {
      const res = await TournamentExtrasAPI.postAnnouncement(tournament.id, announcementForm);
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setAnnouncementForm({ title: '', message: '', type: 'general' });
      showSuccess('Announcement published & participants notified!');
    } catch (e: unknown) { showError(getErrorMessage(e)); }
    finally { setPostingAnnouncement(false); }
  };

  const handleSendInquiry = async () => {
    if (!isLoggedIn) { navigate('/login', { state: { from: window.location.pathname + window.location.search } }); return; }
    if (inquiryMsg.trim().length < 5) { showError('Enter at least 5 characters'); return; }
    setSendingInquiry(true);
    try {
      await TournamentExtrasAPI.inquireOrganizer(tournament.id, inquiryMsg.trim());
      showSuccess('Inquiry sent directly to the organizer!');
      setInquiryOpen(false);
      setInquiryMsg('');
    } catch (e: unknown) { showError(getErrorMessage(e)); }
    finally { setSendingInquiry(false); }
  };

  const regLink = tournament ? getTournamentRegUrl(tournament.slug) : '';
  const tourneyUrl = tournament ? getTournamentUrl(tournament.id || tournament._id || tournament.slug) : '';
  const qrUrl   = regLink ? getQrCodeUrl(regLink, 320) : '';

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
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
      <Loader2 className="h-9 w-9 text-sky-500 animate-spin" />
      <p className="text-xs font-medium text-muted-foreground">Loading tournament...</p>
    </div>
  );

  if (loadError) return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4 text-center">
      <Trophy className="h-12 w-12 text-muted-foreground/30" />
      <div className="space-y-1">
        <p className="font-semibold text-foreground text-base">Unable to load tournament</p>
        <p className="text-sm text-muted-foreground">The server may be temporarily unreachable. Please try again.</p>
      </div>
      <div className="flex gap-3">
        <Button onClick={() => { setLoadError(false); load(0); }} className="bg-[#0B1F3A] dark:bg-sky-500 text-white px-5 h-10 rounded-xl font-semibold text-xs gap-2">
          <RefreshCw className="h-4 w-4" /> Retry
        </Button>
        <Button variant="outline" onClick={() => navigate('/tournaments')} className="px-5 h-10 rounded-xl font-semibold text-xs">
          Back
        </Button>
      </div>
    </div>
  );

  if (notFound || !tournament) return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-4 text-center">
      <Trophy className="h-12 w-12 text-muted-foreground/30" />
      <p className="font-semibold text-muted-foreground text-sm">Tournament not found</p>
      <Button onClick={() => navigate('/tournaments')} className="bg-[#0B1F3A] dark:bg-sky-500 text-white px-6 h-11 rounded-xl font-semibold text-xs">
        Back to Tournaments
      </Button>
    </div>
  );

  const isKnockout = tournament.format === 'knockout';
  const isRR       = tournament.format === 'round_robin';
  // Creator / delegated organizer check
  const delegatedList: string[] = Array.isArray(tournament.delegatedOrganizers)
    ? tournament.delegatedOrganizers.map(String)
    : [];
  const isCreator  = !!currentUserId && (
    (!!tournament.creatorId && String(tournament.creatorId) === String(currentUserId)) ||
    (!!tournament.createdBy && String(tournament.createdBy) === String(currentUserId)) ||
    delegatedList.includes(String(currentUserId))
  );
  const canClose   = isCreator && tournament.status === 'registration_open';
  const canDraw    = isCreator && ['registration_open', 'registration_closed'].includes(tournament.status);
  const hasBracket = bracket.length > 0;
  const winnerP    = participants.find(p => String(p._id) === String(tournament.winner));

  const pendingPs    = participants.filter(p => p.status === 'pending');
  const acceptedPs   = participants.filter(p => ['accepted', 'registered', 'confirmed'].includes(p.status));
  const waitlistedPs = participants.filter(p => p.status === 'waitlisted');
  const rejectedPs   = participants.filter(p => p.status === 'rejected');

  // Deadline & capacity helpers (active excludes rejected & withdrawn)
  const activeCount = pendingPs.length + acceptedPs.length;
  const spotsRemaining = tournament.max_participants ? Math.max(0, tournament.max_participants - activeCount) : null;
  const isFull = !!tournament.max_participants && activeCount >= tournament.max_participants;
  const deadlinePassed = tournament.reg_deadline &&
    new Date() > new Date(tournament.reg_deadline + 'T23:59:59');
  const deadlineLabel = tournament.reg_deadline
    ? new Date(tournament.reg_deadline + 'T12:00:00').toLocaleDateString('en-IN', { dateStyle: 'medium' })
    : null;

  const regPct = tournament.max_participants > 0
    ? Math.min(100, Math.round((activeCount / tournament.max_participants) * 100))
    : 0;

  const handleShareTournament = async () => {
    const shareUrl = tournament.status === 'registration_open' ? regLink : tourneyUrl;
    const shareData = {
      title: tournament.name,
      text: tournament.status === 'registration_open'
        ? `Register for ${tournament.name} on SmashLive!`
        : `Check out ${tournament.name} on SmashLive!`,
      url: shareUrl,
    };
    if (navigator.share) {
      try { await navigator.share(shareData); return; } catch { /* fall through to clipboard */ }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showSuccess(tournament.status === 'registration_open' ? 'Registration link copied!' : 'Tournament link copied!');
    } catch {
      showError('Could not copy link');
    }
  };

  const tabs = [
    { id: 'overview',      label: 'Overview', show: true },
    { id: 'bracket',       label: isRR ? 'Fixtures' : 'Bracket', show: hasBracket },
    { id: 'standings',     label: 'Standings', show: isRR && standings.length > 0 },
    { id: 'announcements', label: `Updates${announcements.length > 0 ? ` (${announcements.length})` : ''}`, show: true },
    { id: 'manage',        label: `Manage${pendingPs.length > 0 ? ` (${pendingPs.length})` : ''}`, show: isCreator },
  ].filter(t => t.show);

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">

        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button onClick={goBack} aria-label="Back" className="p-2 -ml-2 text-muted-foreground hover:text-foreground md:hidden">
              <ChevronLeft className="h-6 w-6" />
            </button>
            <div className="flex items-center gap-2">
              <Globe className="h-3.5 w-3.5 text-sky-500" />
              <span className="text-xs font-medium text-muted-foreground">Tournament Detail</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <Badge className={cn('text-white border-none font-semibold px-3 h-6 text-xs rounded-full', STATUS_COLORS[tournament.status] || 'bg-slate-500')}>
                {STATUS_LABELS[tournament.status] || tournament.status}
              </Badge>
              <Badge variant="outline" className="font-medium text-xs px-3 h-6 capitalize">
                {tournament.format === 'round_robin' ? 'Round Robin' : 'Knockout'} · {tournament.category}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-foreground">{tournament.name}</h1>
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground font-medium">
              {(tournament.venue || tournament.city) && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-sky-500" />
                  {[tournament.venue, tournament.city].filter(Boolean).join(', ')}
                </span>
              )}
              {tournament.start_date && <span className="flex items-center gap-1.5"><Calendar   className="h-3.5 w-3.5 text-sky-500" /> {tournament.start_date}{tournament.end_date && tournament.end_date !== tournament.start_date ? ` – ${tournament.end_date}` : ''}</span>}
              <span className="flex items-center gap-1.5 tabular-nums">
                <Users className="h-3.5 w-3.5 text-sky-500" />
                {activeCount}{tournament.max_participants ? ` / ${tournament.max_participants}` : ''} registered
                {spotsRemaining !== null && spotsRemaining > 0 && ` · ${spotsRemaining} spots remaining`}
              </span>
              {deadlineLabel && (
                <span className={cn('flex items-center gap-1.5', deadlinePassed ? 'text-red-500' : 'text-amber-600 dark:text-amber-400')}>
                  <Calendar className="h-3.5 w-3.5" />
                  Reg. deadline: {deadlineLabel}{deadlinePassed ? ' (Closed)' : ''}
                </span>
              )}
            </div>
          </div>

          {/* Winner banner */}
          {tournament.status === 'completed' && winnerP && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 flex items-center gap-4">
              <Trophy className="h-7 w-7 text-amber-500 shrink-0" />
              <div>
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Tournament Winner</p>
                <p className="text-xl font-bold text-foreground">{winnerP.name}</p>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2.5">
            {canClose && (
              <Button onClick={handleCloseReg} variant="outline" className="h-10 rounded-xl font-semibold text-xs gap-2 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10">
                <Lock className="h-4 w-4" /> Close Registration
              </Button>
            )}
            {canDraw && participants.length >= 2 && (
              <Button onClick={handleGenerateDraw} className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-2 hover:bg-[#132d52] dark:hover:bg-sky-600 transition-colors">
                <Shuffle className="h-4 w-4" /> Generate Draw
              </Button>
            )}
            {/* Primary Register Now CTA — visible to any non-creator when reg is open */}
            {!isCreator && (
              myParticipant ? (
                <div className={cn('h-10 px-4 rounded-xl font-semibold text-xs flex items-center gap-2',
                  myParticipant.status === 'pending'   && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                  ['accepted','registered','confirmed'].includes(myParticipant.status) && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                  myParticipant.status === 'waitlisted' && 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                  myParticipant.status === 'rejected'  && 'bg-red-500/15 text-red-600 dark:text-red-400',
                  myParticipant.status === 'withdrawn' && 'bg-muted text-muted-foreground',
                )}>
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {myParticipant.status === 'pending'   && 'Application Pending'}
                  {['accepted','registered','confirmed'].includes(myParticipant.status) && 'Registered'}
                  {myParticipant.status === 'waitlisted' && 'Waitlisted'}
                  {myParticipant.status === 'rejected'  && 'Application Rejected'}
                  {myParticipant.status === 'withdrawn' && 'Withdrawn'}
                </div>
              ) : tournament.status !== 'registration_open' ? (
                <div className="h-10 px-4 rounded-xl font-semibold text-xs flex items-center gap-2 bg-muted text-muted-foreground">
                  <Lock className="h-4 w-4" /> Registration Closed
                </div>
              ) : deadlinePassed ? (
                <div className="h-10 px-4 rounded-xl font-semibold text-xs flex items-center gap-2 bg-red-500/15 text-red-600 dark:text-red-400">
                  <Clock className="h-4 w-4" /> Deadline Passed
                </div>
              ) : isFull ? (
                <div className="h-10 px-4 rounded-xl font-semibold text-xs flex items-center gap-2 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Users className="h-4 w-4" /> Tournament Full
                </div>
              ) : (
                <Button onClick={() => setShowRegPanel(true)}
                  className="h-10 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs gap-2">
                  <Zap className="h-4 w-4" /> Register Now
                </Button>
              )
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Tabs */}
          {tabs.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {tabs.map(tab => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id as any)}
                  className={cn('px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap',
                    activeTab === tab.id ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white' : 'bg-card text-muted-foreground border border-border hover:text-foreground')}>
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Public Overview — balanced 2-column layout, NO private Entry Roster shown publicly */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Tournament Info, Description/Rules, Organizer Contact */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
                    <h3 className="text-sm font-semibold text-foreground">Tournament Overview</h3>
                    <span className="text-[11px] font-medium text-muted-foreground">Key Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                    {[
                      { label: 'Format',        val: tournament.format === 'round_robin' ? 'Round Robin' : 'Knockout' },
                      { label: 'Category',      val: tournament.category },
                      { label: 'Organizer',     val: tournament.organizer || '—' },
                      { label: 'Venue',         val: [tournament.venue, tournament.city].filter(Boolean).join(', ') || '—' },
                      { label: 'Date',          val: tournament.start_date ? `${tournament.start_date}${tournament.end_date && tournament.end_date !== tournament.start_date ? ` – ${tournament.end_date}` : ''}` : '—' },
                      { label: 'Reg. Deadline', val: deadlineLabel || '—' },
                      { label: 'Timezone',      val: tournament.timezone || 'Asia/Kolkata' },
                      { label: 'Capacity',      val: tournament.max_participants ? `${activeCount} / ${tournament.max_participants}` : `${activeCount} registered` },
                      ...(spotsRemaining !== null ? [{ label: 'Remaining Spots', val: String(spotsRemaining) }] : []),
                      ...(tournament.courtsCount ? [{ label: 'Courts', val: String(tournament.courtsCount) }] : []),
                    ].map(({ label, val }) => (
                      <div key={label} className="flex justify-between items-center py-2.5 border-b border-border/70 gap-3">
                        <span className="text-xs font-medium text-muted-foreground shrink-0">{label}</span>
                        <span className="text-xs font-semibold text-foreground capitalize tabular-nums text-right truncate">{val}</span>
                      </div>
                    ))}
                  </div>

                  {tournament.description && (
                    <div className="space-y-1.5 pt-2">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">About</h4>
                      <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{tournament.description}</p>
                    </div>
                  )}

                  {tournament.rules && (
                    <div className="space-y-1.5 pt-1">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Rules &amp; Format</h4>
                      <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{tournament.rules}</p>
                    </div>
                  )}

                  {tournament.eligibility && (
                    <div className="space-y-1.5 pt-1">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Eligibility</h4>
                      <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">{tournament.eligibility}</p>
                    </div>
                  )}

                  {!tournament.description && !tournament.rules && !tournament.eligibility && (
                    <p className="text-xs text-muted-foreground pt-1">
                      Participant details remain private to the tournament organizer. Competition brackets and results appear publicly once the draw is published.
                    </p>
                  )}
                </div>

                {/* Organizer Contact Card (strictly honors public consent) */}
                <div className="bg-card border border-border rounded-2xl p-6 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                    <h4 className="text-sm font-semibold text-foreground">Organizer Contact</h4>
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        {tournament.organizerContact?.displayName || tournament.organizer || 'Tournament Organizer'}
                      </p>
                      {tournament.organizerContact?.organizationName && (
                        <p className="text-xs text-muted-foreground">{tournament.organizerContact.organizationName}</p>
                      )}
                      {tournament.organizerContact?.availabilityHours && (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {tournament.organizerContact.availabilityHours}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {tournament.organizerContact?.officialPhone && (
                        <a href={`tel:${tournament.organizerContact.officialPhone}`}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground">
                          <Phone className="h-3.5 w-3.5 text-sky-500" /> Call
                        </a>
                      )}
                      {tournament.organizerContact?.officialEmail && (
                        <a href={`mailto:${tournament.organizerContact.officialEmail}`}
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground">
                          <Mail className="h-3.5 w-3.5 text-sky-500" /> Email
                        </a>
                      )}
                      {tournament.organizerContact?.whatsappNumber && (
                        <a href={`https://wa.me/${String(tournament.organizerContact.whatsappNumber).replace(/\D/g, '')}`}
                          target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white">
                          <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                      {!isCreator && (
                        <Button variant="outline" onClick={() => setInquiryOpen(true)}
                          className="h-9 px-3.5 rounded-xl text-xs font-semibold gap-1.5 border-border">
                          <MessageSquare className="h-3.5 w-3.5 text-sky-500" /> Message Organizer
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Private contact details are only shown when the organizer explicitly enables public visibility.
                  </p>
                </div>
              </div>

              {/* Right Column: Registration Progress + QR Code + Shareable Entry Link */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">Registration Status</h3>
                    <span className="font-mono tabular-nums text-sm font-bold text-sky-600 dark:text-sky-400">
                      {activeCount}{tournament.max_participants ? ` / ${tournament.max_participants}` : ''}
                    </span>
                  </div>
                  {tournament.max_participants > 0 && (
                    <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${regPct}%` }} />
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {spotsRemaining === null
                      ? `${activeCount} active registration${activeCount === 1 ? '' : 's'} submitted.`
                      : spotsRemaining > 0
                        ? `${spotsRemaining} spot${spotsRemaining === 1 ? '' : 's'} remaining · Rejected and withdrawn entries are excluded.`
                        : 'Tournament capacity reached.'}
                  </p>
                  {myParticipant && (
                    <div className={cn('rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2',
                      myParticipant.status === 'pending' && 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                      ['accepted', 'registered', 'confirmed'].includes(myParticipant.status) && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                      myParticipant.status === 'rejected' && 'bg-red-500/15 text-red-600 dark:text-red-400',
                      myParticipant.status === 'waitlisted' && 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                    )}>
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {myParticipant.status === 'pending' && 'Your status: Application Pending'}
                        {['accepted', 'registered', 'confirmed'].includes(myParticipant.status) && 'Your status: Registered'}
                        {myParticipant.status === 'rejected' && 'Your status: Application Rejected'}
                        {myParticipant.status === 'waitlisted' && 'Your status: Waitlisted'}
                      </span>
                    </div>
                  )}
                </div>

                {tournament.status === 'registration_open' ? (
                  <div className="bg-[#0B1F3A] p-6 rounded-2xl text-white space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">Athlete Entry &amp; QR</h3>
                        <p className="text-xs text-white/70">Scan or share the official registration link.</p>
                      </div>
                      <Trophy className="h-6 w-6 text-sky-400 shrink-0" />
                    </div>

                    <div className="flex justify-center">
                      <div className="bg-white p-3.5 rounded-xl relative w-full max-w-[200px] shadow-sm">
                        <img
                          src={qrUrl}
                          alt="Tournament registration QR code"
                          className="w-full aspect-square rounded-lg block"
                        />
                        <Button onClick={downloadQR} aria-label="Download QR code" className="absolute -bottom-2.5 -right-2.5 h-9 w-9 bg-sky-500 hover:bg-sky-600 text-white rounded-lg p-0 shadow-md">
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs text-white/75 font-medium">Athlete Entry Link</p>
                      <div className="flex gap-2">
                        <div className="flex-1 h-10 bg-white/10 rounded-lg px-3 flex items-center overflow-hidden border border-white/10">
                          <span className="text-xs font-mono text-white/90 truncate">{regLink}</span>
                        </div>
                        <Button
                          aria-label="Copy registration link"
                          onClick={() => {
                            navigator.clipboard.writeText(regLink);
                            setCopied(true);
                            showSuccess('Registration link copied!');
                            setTimeout(() => setCopied(false), 2000);
                          }}
                          className="h-10 w-10 bg-sky-500 hover:bg-sky-600 text-white rounded-lg shrink-0 p-0"
                        >
                          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>

                    <div className="flex gap-2.5">
                      <Button onClick={handleShareTournament} className="flex-1 h-10 rounded-xl bg-white text-[#0B1F3A] hover:bg-white/90 text-xs font-semibold gap-1.5">
                        <Globe className="h-3.5 w-3.5" /> Share Tournament
                      </Button>
                      <Button onClick={downloadQR} variant="outline" className="h-10 px-4 rounded-xl border-white/25 bg-white/5 hover:bg-white/15 text-white text-xs font-semibold gap-1.5">
                        <Download className="h-3.5 w-3.5" /> Save QR
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-card rounded-2xl border border-border p-6 space-y-3">
                    <h3 className="text-sm font-semibold text-foreground">Share Tournament</h3>
                    <div className="flex gap-2">
                      <div className="flex-1 h-10 bg-muted rounded-lg px-3 flex items-center overflow-hidden">
                        <span className="text-xs font-mono text-muted-foreground truncate">{tourneyUrl}</span>
                      </div>
                      <Button
                        aria-label="Copy tournament link"
                        onClick={() => {
                          navigator.clipboard.writeText(tourneyUrl);
                          setCopied(true);
                          showSuccess('Tournament link copied!');
                          setTimeout(() => setCopied(false), 2000);
                        }}
                        className="h-10 w-10 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-lg shrink-0 p-0"
                      >
                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    </div>
                    <Button onClick={handleShareTournament} variant="outline" className="w-full h-10 rounded-xl text-xs font-semibold gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-sky-500" /> Share Tournament
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

            {/* Bracket */}
            {activeTab === 'bracket' && hasBracket && (
              <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-3.5">
                  <h3 className="text-sm font-semibold text-foreground">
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
              <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-3.5">
                  <h3 className="text-sm font-semibold text-foreground">Standings</h3>
                  <Activity className="h-4 w-4 text-sky-500" />
                </div>
                <StandingsView standings={standings} />
              </div>
            )}

            {/* Announcements */}
            {activeTab === 'announcements' && (
              <div className="bg-card rounded-2xl border border-border p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-border pb-3.5">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-sky-500" /> Tournament Announcements
                  </h3>
                </div>

                {isCreator && (
                  <div className="rounded-xl bg-muted/40 border border-border p-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">Post Update to Registered Participants</p>
                    <Input
                      placeholder="Announcement title (e.g. Court change for Round 2)"
                      value={announcementForm.title}
                      onChange={e => setAnnouncementForm(f => ({ ...f, title: e.target.value }))}
                      className="h-10 rounded-xl bg-background border-border"
                    />
                    <Textarea
                      rows={2}
                      placeholder="Details, reporting time, shuttle info..."
                      value={announcementForm.message}
                      onChange={e => setAnnouncementForm(f => ({ ...f, message: e.target.value }))}
                      className="rounded-xl bg-background border-border"
                    />
                    <div className="flex justify-end">
                      <Button onClick={handlePostAnnouncement} disabled={postingAnnouncement}
                        className="h-9 px-4 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold">
                        {postingAnnouncement ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Publish Update'}
                      </Button>
                    </div>
                  </div>
                )}

                {announcements.length > 0 ? (
                  <div className="space-y-3">
                    {announcements.map((a: any) => (
                      <div key={a._id} className="rounded-xl border border-border bg-background p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-foreground">{a.title}</h4>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {new Date(a.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground whitespace-pre-line">{a.message}</p>
                        <p className="text-[11px] text-sky-600 dark:text-sky-400">Posted by {a.authorName || 'Organizer'}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-8 text-center">No announcements posted yet.</p>
                )}
              </div>
            )}

            {/* Manage — creator only (private organizer roster & stats) */}
            {activeTab === 'manage' && isCreator && (() => {
              const q = manageQuery.trim().toLowerCase();
              const matchQ = (p: any) =>
                !q ||
                p.name?.toLowerCase().includes(q) ||
                p.smash_id?.toLowerCase().includes(q) ||
                p.club?.toLowerCase().includes(q) ||
                p.partner_name?.toLowerCase().includes(q);
              const withdrawnPs = participants.filter((p) => p.status === 'withdrawn');
              return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { label: 'Total', val: participants.length, cls: 'text-foreground' },
                    { label: 'Pending', val: pendingPs.length, cls: 'text-amber-600 dark:text-amber-400' },
                    { label: 'Approved', val: acceptedPs.length, cls: 'text-emerald-600 dark:text-emerald-400' },
                    { label: 'Waitlisted', val: waitlistedPs.length, cls: 'text-sky-600 dark:text-sky-400' },
                    { label: 'Rejected', val: rejectedPs.length, cls: 'text-rose-600 dark:text-rose-400' },
                    { label: 'Withdrawn', val: withdrawnPs.length, cls: 'text-muted-foreground' },
                  ].map((c) => (
                    <div key={c.label} className="app-card p-3 text-center">
                      <p className={cn('text-xl font-bold font-mono tabular-nums', c.cls)}>{c.val}</p>
                      <p className="text-[11px] text-muted-foreground">{c.label}</p>
                    </div>
                  ))}
                </div>
                <Input
                  placeholder="Search private roster by name, Smash ID, club or partner..."
                  value={manageQuery}
                  onChange={(e) => setManageQuery(e.target.value)}
                  className="h-10 rounded-xl bg-card border-border text-sm"
                />
                {/* Pending */}
                <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-border pb-3.5">
                    <Clock className="h-4 w-4 text-amber-500" />
                    <h3 className="text-sm font-semibold text-foreground">Pending Applications</h3>
                    {pendingPs.length > 0 && (
                      <span className="ml-auto bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums">{pendingPs.length}</span>
                    )}
                  </div>
                  {pendingPs.filter(matchQ).length > 0 ? pendingPs.filter(matchQ).map(p => (
                    <div key={String(p._id)} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-bold text-xs uppercase shrink-0">{p.name[0]}</div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-foreground text-sm truncate">{p.name}</p>
                            {p.contactConsent === false && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">No contact shared</span>
                            )}
                          </div>
                          {p.partner_name && <p className="text-xs text-sky-600 dark:text-sky-400 truncate">+ {p.partner_name}</p>}
                          <p className="text-xs text-muted-foreground">{p.smash_id || '—'} · {p.state || '—'}{p.club ? ` · ${p.club}` : ''}</p>
                          {p.infoRequestNote && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">Info requested: {p.infoRequestNote}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        <button onClick={() => handleApprove(String(p._id))}
                          className="h-8 px-2.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                        </button>
                        <button onClick={() => handleWaitlist(String(p._id))}
                          className="h-8 px-2.5 bg-sky-600 text-white rounded-lg text-xs font-semibold hover:bg-sky-700 transition">
                          Waitlist
                        </button>
                        <button onClick={() => { setInfoModal({ id: String(p._id), name: p.name }); setInfoNote(''); }}
                          className="h-8 px-2.5 border border-border bg-background text-foreground rounded-lg text-xs font-semibold hover:bg-muted transition">
                          Ask Info
                        </button>
                        <button onClick={() => { setRejectModal({ id: String(p._id), name: p.name }); setRejectReason(''); }}
                          className="h-8 px-2.5 bg-red-500 text-white rounded-lg text-xs font-semibold hover:bg-red-600 transition flex items-center gap-1">
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  )) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">No pending applications</p>
                  )}
                </div>

                {/* Waitlisted */}
                {waitlistedPs.length > 0 && (
                  <div className="bg-card rounded-2xl border border-border p-6 space-y-3">
                    <div className="flex items-center gap-2 border-b border-border pb-3.5">
                      <Clock className="h-4 w-4 text-sky-500" />
                      <h3 className="text-sm font-semibold text-foreground">Waitlisted ({waitlistedPs.length})</h3>
                    </div>
                    {waitlistedPs.map(p => (
                      <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-xl bg-sky-500/10 border border-sky-500/20">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-foreground text-sm truncate">{p.name}</p>
                          <p className="text-xs text-muted-foreground">{p.smash_id || '—'}{p.waitlistPosition ? ` · #${p.waitlistPosition}` : ''}</p>
                        </div>
                        <button onClick={() => handleApprove(String(p._id))}
                          className="h-8 px-3 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition">
                          Promote
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Accepted */}
                <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                  <div className="flex items-center gap-2 border-b border-border pb-3.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <h3 className="text-sm font-semibold text-foreground">Accepted Participants</h3>
                    <span className="ml-auto bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums">{acceptedPs.length}</span>
                  </div>
                  {acceptedPs.length > 0 ? acceptedPs.map(p => (
                    <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-xl bg-muted/40 border border-border">
                      <div className="h-9 w-9 rounded-full bg-emerald-600 flex items-center justify-center text-white font-bold text-xs uppercase shrink-0">{p.name[0]}</div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground text-sm truncate">{p.name}</p>
                        {p.partner_name && <p className="text-xs text-sky-600 dark:text-sky-400 truncate">+ {p.partner_name}</p>}
                        <p className="text-xs font-mono text-muted-foreground">{p.smash_id || '—'}</p>
                      </div>
                      <Star className="h-4 w-4 text-emerald-500 shrink-0" />
                    </div>
                  )) : (
                    <p className="text-xs text-muted-foreground py-4 text-center">No accepted participants yet</p>
                  )}
                </div>

                {/* Rejected */}
                {rejectedPs.length > 0 && (
                  <div className="bg-card rounded-2xl border border-border p-6 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border pb-3.5">
                      <XCircle className="h-4 w-4 text-red-500" />
                      <h3 className="text-sm font-semibold text-foreground">Rejected Applications</h3>
                    </div>
                    {rejectedPs.map(p => (
                      <div key={String(p._id)} className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 opacity-80">
                        <div className="h-9 w-9 rounded-full bg-red-500/20 flex items-center justify-center text-red-600 dark:text-red-400 font-bold text-xs uppercase shrink-0">{p.name[0]}</div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-foreground text-sm truncate">{p.name}</p>
                          <p className="text-xs font-mono text-muted-foreground">{p.smash_id || '—'}</p>
                        </div>
                        <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              );
            })()}
        </div>
      </main>

      {/* ── Inline Registration Modal (Accessible Radix Dialog) ───── */}
      <Dialog
        open={showRegPanel}
        onOpenChange={(open) => {
          setShowRegPanel(open);
          if (!open) setRegSuccess(false);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl p-0 gap-0 max-h-[90dvh] overflow-y-auto border-border bg-card">
          <DialogHeader className="p-6 border-b border-border text-left space-y-1 pr-12">
            <p className="text-xs font-medium text-sky-600 dark:text-sky-400">Tournament Entry</p>
            <DialogTitle className="font-bold text-foreground text-lg leading-tight">
              {tournament.name}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Submit your registration entry for {tournament.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="p-6">
            <AnimatePresence mode="wait">
              {/* Success state */}
              {regSuccess ? (
                <motion.div key="success" initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  className="text-center space-y-5 py-4">
                  <div className="h-16 w-16 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
                    <Check className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-foreground">Entry Submitted</h4>
                    <p className="text-xs text-muted-foreground">
                      Pending organizer approval
                    </p>
                  </div>
                  <Button onClick={() => { setShowRegPanel(false); setRegSuccess(false); }}
                    className="w-full h-11 bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white font-semibold rounded-xl text-sm">
                    Done
                  </Button>
                </motion.div>

              ) : isLoggedIn ? (
                /* ── Logged-in: one-tap confirm ── */
                <motion.div key="loggedin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
                  <div className="flex items-center gap-3 p-3.5 bg-sky-500/10 rounded-xl border border-sky-500/20">
                    <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0" />
                    <p className="text-xs font-medium text-sky-800 dark:text-sky-200">
                      Registering with your SmashLive profile
                    </p>
                  </div>

                  {/* Profile preview */}
                  <div className="p-4 rounded-xl bg-[#0B1F3A] flex items-center gap-3.5">
                    <div className="h-11 w-11 rounded-full bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-300 font-bold text-base uppercase shrink-0">
                      {savedProfile?.name?.[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{savedProfile?.name}</p>
                      <p className="text-xs font-mono text-sky-300 truncate">
                        {savedProfile?.smashId || savedProfile?.smash_id || 'SmashLive Athlete'}
                      </p>
                      <p className="text-xs text-white/60 truncate">
                        {savedProfile?.state}{savedProfile?.district ? ` · ${savedProfile.district}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Doubles partner */}
                  {isDoubles && (
                    <div className="space-y-3 p-4 bg-muted/50 rounded-xl border border-border">
                      <Label className="text-xs font-semibold text-foreground">Partner Details</Label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input value={guestForm.partner_name}
                          onChange={e => setGuestForm(f => ({ ...f, partner_name: e.target.value }))}
                          className="h-11 rounded-xl bg-background border-border pl-10" placeholder="Partner full name" />
                      </div>
                      <div className="relative">
                        <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input value={guestForm.partner_phone}
                          onChange={e => setGuestForm(f => ({ ...f, partner_phone: e.target.value.replace(/\D/g, '') }))}
                          className="h-11 rounded-xl bg-background border-border pl-10" placeholder="Partner mobile (optional)" maxLength={10} />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5 rounded-xl bg-muted/40 border border-border p-3.5">
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <Checkbox checked={guestForm.contactConsent}
                        onCheckedChange={v => setGuestForm(f => ({ ...f, contactConsent: v === true }))} className="mt-0.5" />
                      <span className="text-foreground">Share my phone/email privately with the tournament organizer for match coordination.</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs cursor-pointer">
                      <Checkbox checked={guestForm.isMinor}
                        onCheckedChange={v => setGuestForm(f => ({ ...f, isMinor: v === true }))} className="mt-0.5" />
                      <span className="text-foreground">Participant is under 18 (add guardian contact)</span>
                    </label>
                    {guestForm.isMinor && (
                      <Input value={guestForm.guardianContact}
                        onChange={e => setGuestForm(f => ({ ...f, guardianContact: e.target.value }))}
                        className="h-10 rounded-xl bg-background border-border text-xs"
                        placeholder="Parent / Guardian name & phone" />
                    )}
                  </div>

                  <Button onClick={handleDirectRegister} disabled={regLoading}
                    className="w-full h-12 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-sm rounded-xl gap-2">
                    {regLoading ? <Loader2 className="animate-spin h-4 w-4" /> : <><Zap className="h-4 w-4" /> Confirm Entry</>}
                  </Button>
                </motion.div>

              ) : (
                /* ── Guest: full form ── */
                <motion.div key="guest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
                  <div className="flex items-center gap-3 p-3.5 bg-amber-500/10 rounded-xl border border-amber-500/25">
                    <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-amber-900 dark:text-amber-200">No SmashLive account?</p>
                      <button onClick={() => navigate('/login', { state: { from: window.location.pathname + window.location.search } })}
                        className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                        Sign in for instant entry →
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-muted-foreground">Full Name</Label>
                      <div className="relative">
                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input value={guestForm.name} onChange={e => setGuestForm(f => ({ ...f, name: e.target.value }))}
                          className="h-11 rounded-xl bg-background border-border pl-10" placeholder="Your full name" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Gender</Label>
                        <Select onValueChange={v => setGuestForm(f => ({ ...f, gender: v }))}>
                          <SelectTrigger className="h-11 rounded-xl bg-background border-border text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="male">Male</SelectItem>
                            <SelectItem value="female">Female</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">Mobile</Label>
                        <div className="relative">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input value={guestForm.phone} onChange={e => setGuestForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '') }))}
                            className="h-11 rounded-xl bg-background border-border pl-9" placeholder="10 digits" maxLength={10} />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">State</Label>
                        <Select value={guestForm.state} onValueChange={v => setGuestForm(f => ({ ...f, state: v, district: '' }))}>
                          <SelectTrigger className="h-11 rounded-xl bg-background border-border text-sm"><SelectValue placeholder="State" /></SelectTrigger>
                          <SelectContent className="rounded-xl max-h-60">
                            {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">District</Label>
                        <Select value={guestForm.district} onValueChange={v => setGuestForm(f => ({ ...f, district: v }))} disabled={!guestForm.state}>
                          <SelectTrigger className="h-11 rounded-xl bg-background border-border text-sm"><SelectValue placeholder="District" /></SelectTrigger>
                          <SelectContent className="rounded-xl max-h-60">
                            {guestForm.state && STATE_DISTRICTS[guestForm.state]?.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {isDoubles && (
                      <div className="space-y-3 p-4 bg-muted/50 rounded-xl border border-border">
                        <Label className="text-xs font-semibold text-foreground">Partner (Doubles)</Label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input value={guestForm.partner_name} onChange={e => setGuestForm(f => ({ ...f, partner_name: e.target.value }))}
                            className="h-11 rounded-xl bg-background border-border pl-10" placeholder="Partner full name" />
                        </div>
                        <div className="relative">
                          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input value={guestForm.partner_phone} onChange={e => setGuestForm(f => ({ ...f, partner_phone: e.target.value.replace(/\D/g, '') }))}
                            className="h-11 rounded-xl bg-background border-border pl-10" placeholder="Partner mobile (optional)" maxLength={10} />
                        </div>
                      </div>
                    )}
                  </div>

                  <Button onClick={handleDirectRegister} disabled={regLoading}
                    className="w-full h-12 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-sm rounded-xl">
                    {regLoading ? <Loader2 className="animate-spin h-4 w-4" /> : 'Submit Entry'}
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Match Modal (Accessible Radix Dialog) */}
      <Dialog open={Boolean(scheduleModal)} onOpenChange={(open) => { if (!open) setScheduleModal(null); }}>
        <DialogContent className="sm:max-w-md rounded-2xl p-6 gap-5 border-border bg-card max-h-[90dvh] overflow-y-auto">
          <DialogHeader className="text-left space-y-1">
            <DialogTitle className="text-lg font-bold text-foreground">Schedule Match</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Choose a date, start time, and optional court assignment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="schedule-date" className="text-xs font-medium text-muted-foreground">Date</Label>
                <Input id="schedule-date" type="date" value={scheduleForm.date}
                  onChange={e => setScheduleForm(f => ({ ...f, date: e.target.value }))}
                  className="h-11 rounded-xl bg-background border-border text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schedule-time" className="text-xs font-medium text-muted-foreground">Time</Label>
                <Input id="schedule-time" type="time" value={scheduleForm.time}
                  onChange={e => setScheduleForm(f => ({ ...f, time: e.target.value }))}
                  className="h-11 rounded-xl bg-background border-border text-sm" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-court" className="text-xs font-medium text-muted-foreground">Court (optional)</Label>
              <Input id="schedule-court" type="text" placeholder="e.g. Court 1" value={scheduleForm.court}
                onChange={e => setScheduleForm(f => ({ ...f, court: e.target.value }))}
                className="h-11 rounded-xl bg-background border-border text-sm" />
            </div>
          </div>
          <div className="flex gap-3 pt-1">
            <Button onClick={() => setScheduleModal(null)} variant="outline"
              className="flex-1 h-11 rounded-xl font-semibold text-xs border-border">
              Cancel
            </Button>
            <Button onClick={handleScheduleMatch} disabled={scheduling || !scheduleForm.date || !scheduleForm.time}
              className="flex-1 h-11 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs hover:bg-[#132d52] dark:hover:bg-sky-600 transition-colors">
              {scheduling ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Schedule'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* In-app Organizer Inquiry Dialog */}
      <Dialog open={inquiryOpen} onOpenChange={setInquiryOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">Message Organizer</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Your question is delivered privately in-app without exposing personal contact information.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea rows={4} value={inquiryMsg} onChange={e => setInquiryMsg(e.target.value)}
              placeholder="Ask about reporting time, doubles partner pairing, shuttle type..."
              className="rounded-xl bg-background border-border" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setInquiryOpen(false)} className="h-10 rounded-xl text-xs">Cancel</Button>
              <Button onClick={handleSendInquiry} disabled={sendingInquiry}
                className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold">
                {sendingInquiry ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Send Inquiry'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rejection Reason Dialog */}
      <Dialog open={Boolean(rejectModal)} onOpenChange={(o) => { if (!o) setRejectModal(null); }}>
        <DialogContent className="sm:max-w-md rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">Reject Application</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Optionally share a reason with {rejectModal?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea rows={3} value={rejectReason} onChange={e => setRejectReason(e.target.value)}
              placeholder="e.g. Category mismatch or incomplete details..."
              className="rounded-xl bg-background border-border" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectModal(null)} className="h-10 rounded-xl text-xs">Cancel</Button>
              <Button onClick={() => rejectModal && handleReject(rejectModal.id, rejectReason.trim() || undefined)}
                className="h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">
                Confirm Rejection
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Request Info Dialog */}
      <Dialog open={Boolean(infoModal)} onOpenChange={(o) => { if (!o) setInfoModal(null); }}>
        <DialogContent className="sm:max-w-md rounded-2xl border-border bg-card">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-foreground">Request More Information</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Send a private note to {infoModal?.name} asking for updated details.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea rows={3} value={infoNote} onChange={e => setInfoNote(e.target.value)}
              placeholder="e.g. Please confirm your doubles partner name or age proof..."
              className="rounded-xl bg-background border-border" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setInfoModal(null)} className="h-10 rounded-xl text-xs">Cancel</Button>
              <Button onClick={handleRequestInfo}
                className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold">
                Send Request
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TournamentDetail;
