/**
 * MatchControlPanel — full match control center for the ScoringPage.
 *
 * Opened via the "Controls" button on the scoring page.
 * Tabbed layout: Scoring | Penalties | Scorer | Match | Court | Break | Info
 *
 * Props:
 *   matchData     — current match state
 *   matchId       — Mongo _id string
 *   canControl    — user is creator/scorer/referee/admin
 *   isAdmin       — user is creator/referee/admin (can do administrative actions)
 *   myId          — current user's _id
 *   myName        — current user's name
 *   onClose       — close the panel
 *   onMatchUpdate — called with the updated match doc after any action
 *   getSideName   — returns display name for side 1 or 2
 */

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  X, Zap, Target, AlertCircle, RotateCcw, Edit3, List,
  UserCheck, UserX, Users, Shield, Award,
  Coffee, Clock, Heart, PauseCircle, PlayCircle,
  MapPin, ArrowLeftRight, ChevronDown, ChevronRight,
  Trophy, Flag, ArrowRight, Info, Loader2, CheckCircle,
  AlertTriangle, Settings, BookOpen, FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { showSuccess, showError } from '@/utils/toast';
import { MatchAPI } from '@/services/api';

type TabId = 'scoring' | 'penalties' | 'scorer' | 'match' | 'court' | 'break' | 'info';

interface Props {
  matchData:     any;
  matchId:       string;
  canControl:    boolean;
  isAdmin:       boolean;
  myId:          string;
  myName:        string;
  onClose:       () => void;
  onMatchUpdate: (m: any) => void;
  getSideName:   (side: 1 | 2) => string;
}

// ── Tiny helpers ──────────────────────────────────────────────────────────────

const tabs: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: 'scoring',   label: 'Scoring',   icon: Zap },
  { id: 'penalties', label: 'Penalties', icon: Shield },
  { id: 'scorer',    label: 'Scorer',    icon: UserCheck },
  { id: 'match',     label: 'Match',     icon: Trophy },
  { id: 'court',     label: 'Court',     icon: MapPin },
  { id: 'break',     label: 'Break',     icon: Coffee },
  { id: 'info',      label: 'Info',      icon: Info },
];

type ConfirmState = {
  title:   string;
  body:    string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
} | null;

function SectionHead({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Icon className="h-3.5 w-3.5 text-sky-500" />
      <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{label}</span>
    </div>
  );
}

function ActionBtn({ label, icon: Icon, onClick, danger, disabled, variant = 'outline' }: {
  label: string; icon?: React.ElementType; onClick: () => void;
  danger?: boolean; disabled?: boolean; variant?: 'solid' | 'outline';
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'h-10 px-4 rounded-xl text-[10px] font-black uppercase tracking-wide flex items-center gap-2 transition-all disabled:opacity-40',
        variant === 'solid'
          ? danger ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-[#0B1F3A] text-white hover:bg-sky-600'
          : danger
            ? 'border border-red-200 text-red-500 hover:bg-red-50 bg-white'
            : 'border border-slate-200 text-slate-700 hover:bg-slate-50 bg-white',
      )}>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
      {label}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function MatchControlPanel({
  matchData, matchId, canControl, isAdmin, myId, myName,
  onClose, onMatchUpdate, getSideName,
}: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('scoring');
  const [busy,      setBusy]      = useState(false);
  const [confirm,   setConfirm]   = useState<ConfirmState>(null);

  // ── Shared confirm dialog  ─────────────────────────────────────────────────
  const ask = (cfg: Omit<NonNullable<ConfirmState>, never>) => setConfirm(cfg);

  const runConfirmed = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await confirm.onConfirm();
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  // ── Generic action wrapper ─────────────────────────────────────────────────
  const run = async (fn: () => Promise<any>, successMsg?: string) => {
    setBusy(true);
    try {
      const result = await fn();
      onMatchUpdate(result.match || result);
      if (successMsg) showSuccess(successMsg);
    } catch (err: unknown) {
      showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Action failed' : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const isLive     = matchData?.status === 'live';
  const isPaused   = matchData?.status === 'paused';
  const isActive   = isLive || isPaused;
  const isDone     = ['completed','abandoned','walkover','retired','disqualified'].includes(matchData?.status);

  // ── Tab: Scoring ───────────────────────────────────────────────────────────
  const [correctionA, setCorrectionA] = useState('');
  const [correctionB, setCorrectionB] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const handleCorrectScore = () => {
    const a = parseInt(correctionA, 10);
    const b = parseInt(correctionB, 10);
    if (isNaN(a) || isNaN(b) || a < 0 || b < 0) { showError('Enter valid scores (0 or above)'); return; }
    ask({
      title: 'Correct Score?',
      body:  `Set score to ${a}–${b} for game ${matchData?.current_game}. Reason: ${correctionReason || 'none'}`,
      onConfirm: async () => run(
        () => MatchAPI.correctScore(matchId, a, b, correctionReason || 'Manual correction'),
        `Score corrected to ${a}–${b}`,
      ),
    });
  };

  const events: any[]     = matchData?.events || [];
  const gameEvents        = events.filter(e => e.game === (matchData?.current_game || 1) && e.type === 'point');

  const renderScoringTab = () => (
    <div className="space-y-5">
      {/* Quick +1 */}
      {isLive && canControl && (
        <div>
          <SectionHead icon={Zap} label="Quick Point" />
          <div className="grid grid-cols-2 gap-3">
            {([1, 2] as (1 | 2)[]).map(side => (
              <button key={side}
                className={cn('h-16 rounded-2xl text-white font-black text-xl shadow transition-transform active:scale-95',
                  side === 1 ? 'bg-sky-500' : 'bg-[#0B1F3A]')}
                onClick={() => run(
                  () => MatchAPI.scorePoint(matchId, side, 'point'),
                  undefined,
                )}>
                +1 {getSideName(side).split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Undo */}
      {isLive && canControl && (
        <div>
          <SectionHead icon={RotateCcw} label="Undo" />
          <ActionBtn label="Undo Last Point" icon={RotateCcw}
            onClick={() => ask({
              title: 'Undo Last Point?',
              body:  'The last scored point will be removed and the score restored.',
              onConfirm: async () => run(() => MatchAPI.undo(matchId), 'Point undone'),
            })}
          />
        </div>
      )}

      {/* Score correction */}
      {isActive && (isAdmin || canControl) && (
        <div>
          <SectionHead icon={Edit3} label="Correct Current Score" />
          <div className="flex gap-2 items-end flex-wrap">
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-black text-slate-400 uppercase">{getSideName(1)}</label>
              <input type="number" min="0" value={correctionA} onChange={e => setCorrectionA(e.target.value)}
                className="w-16 h-10 rounded-xl border border-slate-200 text-center font-black text-lg focus:border-sky-400 outline-none" />
            </div>
            <span className="text-slate-300 font-black pb-1">–</span>
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-black text-slate-400 uppercase">{getSideName(2)}</label>
              <input type="number" min="0" value={correctionB} onChange={e => setCorrectionB(e.target.value)}
                className="w-16 h-10 rounded-xl border border-slate-200 text-center font-black text-lg focus:border-sky-400 outline-none" />
            </div>
            <input type="text" placeholder="Reason (required)" value={correctionReason}
              onChange={e => setCorrectionReason(e.target.value)}
              className="flex-1 min-w-[120px] h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            <ActionBtn label="Apply" icon={CheckCircle} variant="solid" onClick={handleCorrectScore} />
          </div>
        </div>
      )}

      {/* Point history */}
      <div>
        <button className="flex items-center gap-2 w-full" onClick={() => setShowHistory(h => !h)}>
          <SectionHead icon={List} label={`Point History — Game ${matchData?.current_game || 1}`} />
          {showHistory ? <ChevronDown className="h-3 w-3 text-slate-400" /> : <ChevronRight className="h-3 w-3 text-slate-400" />}
        </button>
        {showHistory && (
          <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
            {gameEvents.length === 0
              ? <p className="text-[9px] text-slate-400 uppercase italic text-center py-4">No points yet</p>
              : [...gameEvents].reverse().map((e: any, i: number) => (
                <div key={i} className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
                  <span className={cn('text-[9px] font-black uppercase', e.side === 1 ? 'text-sky-600' : 'text-[#0B1F3A]')}>
                    {getSideName(e.side)}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400">{e.action || 'point'}</span>
                  <span className="text-[9px] font-mono font-black text-slate-700">
                    {e.score?.[0]}–{e.score?.[1]}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );

  // ── Tab: Penalties ────────────────────────────────────────────────────────
  const [penSide,    setPenSide]    = useState<1 | 2>(1);
  const [penType,    setPenType]    = useState('fault');
  const [penPlayer,  setPenPlayer]  = useState('');
  const [penReason,  setPenReason]  = useState('');
  const [penOfficial, setPenOfficial] = useState('');
  const [penPoint,   setPenPoint]   = useState(false);

  const penaltyTypes = [
    { value: 'fault',           label: 'Service Fault',    icon: AlertCircle, note: 'Technical fault (no auto point)' },
    { value: 'warning',         label: 'Warning',          icon: AlertTriangle, note: 'First warning — no point unless rule mandates' },
    { value: 'point_penalty',   label: 'Penalty Point',    icon: Award, note: 'Penalty point awarded to opponent' },
    { value: 'misconduct',      label: 'Misconduct',       icon: UserX, note: 'Misconduct noted in record' },
    { value: 'disqualification', label: 'DQ (Penalty)',    icon: Flag, note: 'Extreme misconduct' },
  ];

  const handleAddPenalty = () => {
    if (!penReason.trim()) { showError('Reason is required for all penalties'); return; }
    ask({
      title:  `Record ${penaltyTypes.find(p => p.value === penType)?.label}?`,
      body:   `Against: ${getSideName(penSide)}${penPlayer ? ` (${penPlayer})` : ''}. Reason: ${penReason}.${penPoint ? ' A penalty point will be awarded to the opponent.' : ''}`,
      danger: penPoint,
      onConfirm: async () => run(
        () => MatchAPI.addPenalty(matchId, {
          type: penType as any, side: penSide, player: penPlayer, reason: penReason,
          official: penOfficial, pointAwarded: penPoint,
        }),
        'Penalty recorded',
      ),
    });
  };

  const penalties: any[] = matchData?.penalties || [];

  const renderPenaltiesTab = () => (
    <div className="space-y-5">
      {isActive && canControl && (
        <div>
          <SectionHead icon={Shield} label="Record Penalty / Fault" />
          <div className="space-y-3">
            {/* Type */}
            <div className="grid grid-cols-1 gap-1.5">
              {penaltyTypes.map(pt => (
                <button key={pt.value}
                  onClick={() => { setPenType(pt.value); setPenPoint(pt.value === 'point_penalty'); }}
                  className={cn('flex items-center gap-3 px-3 h-11 rounded-xl text-left transition-all',
                    penType === pt.value ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50')}>
                  <pt.icon className="h-3.5 w-3.5 shrink-0" />
                  <div>
                    <p className="text-[10px] font-black uppercase">{pt.label}</p>
                    <p className={cn('text-[8px]', penType === pt.value ? 'text-sky-300' : 'text-slate-400')}>{pt.note}</p>
                  </div>
                </button>
              ))}
            </div>
            {/* Side */}
            <div className="flex gap-2">
              {([1, 2] as (1 | 2)[]).map(s => (
                <button key={s}
                  onClick={() => setPenSide(s)}
                  className={cn('flex-1 h-10 rounded-xl font-black text-[10px] uppercase transition-all',
                    penSide === s ? (s === 1 ? 'bg-sky-500 text-white' : 'bg-[#0B1F3A] text-white') : 'bg-white border border-slate-200 text-slate-500')}>
                  {getSideName(s)}
                </button>
              ))}
            </div>
            <input type="text" placeholder="Player / Athlete (optional)" value={penPlayer}
              onChange={e => setPenPlayer(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            <input type="text" placeholder="Reason (required)" value={penReason}
              onChange={e => setPenReason(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            <input type="text" placeholder="Issuing official (optional)" value={penOfficial}
              onChange={e => setPenOfficial(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            {/* Point toggle — only relevant for warning+ */}
            {penType !== 'fault' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <div
                  onClick={() => setPenPoint(p => !p)}
                  className={cn('h-5 w-9 rounded-full transition-all relative cursor-pointer',
                    penPoint ? 'bg-red-500' : 'bg-slate-200')}>
                  <div className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all',
                    penPoint ? 'left-4' : 'left-0.5')} />
                </div>
                <span className="text-[10px] font-black uppercase text-slate-600">Award penalty point to opponent</span>
              </label>
            )}
            <ActionBtn label="Record" icon={Shield} variant="solid" onClick={handleAddPenalty} disabled={!penReason.trim()} />
          </div>
        </div>
      )}

      {/* Penalty history */}
      <div>
        <SectionHead icon={List} label={`Penalty History (${penalties.length})`} />
        {penalties.length === 0
          ? <p className="text-[9px] text-slate-400 uppercase italic text-center py-4">No penalties recorded</p>
          : <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {[...penalties].reverse().map((p: any, i: number) => (
                <div key={i} className="bg-slate-50 rounded-xl px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <Badge className={cn('text-[8px] font-black uppercase border-none',
                      p.type === 'disqualification' ? 'bg-red-100 text-red-700' :
                      p.type === 'point_penalty'    ? 'bg-orange-100 text-orange-700' :
                      'bg-slate-100 text-slate-700')}>
                      {p.type.replace('_', ' ')}
                    </Badge>
                    <span className={cn('text-[9px] font-black uppercase', p.side === 1 ? 'text-sky-600' : 'text-[#0B1F3A]')}>
                      {getSideName(p.side)}
                    </span>
                    {p.pointAwarded && <Badge className="bg-red-500 text-white text-[7px] font-black border-none">+1 Point</Badge>}
                  </div>
                  {p.reason && <p className="text-[9px] text-slate-500">{p.reason}</p>}
                  {p.player && <p className="text-[8px] text-slate-400 uppercase">{p.player}</p>}
                </div>
              ))}
            </div>
        }
      </div>
    </div>
  );

  // ── Tab: Scorer ────────────────────────────────────────────────────────────
  const [newScorerIdInput,   setNewScorerIdInput]   = useState('');
  const [newScorerNameInput, setNewScorerNameInput] = useState('');
  const scorerHistory: any[] = matchData?.scorer_history || [];

  const renderScorerTab = () => (
    <div className="space-y-5">
      <div className="bg-sky-50 border border-sky-100 rounded-2xl p-4 space-y-1">
        <p className="text-[9px] font-black uppercase tracking-widest text-sky-600">Current Scorer</p>
        <p className="font-black text-[#0B1F3A] text-sm uppercase italic">
          {matchData?.scorerName || 'Match Creator'}
        </p>
        {matchData?.scorerId && (
          <p className="text-[9px] text-slate-400 font-mono">{matchData.scorerId}</p>
        )}
      </div>

      {isAdmin && (
        <div>
          <SectionHead icon={UserCheck} label="Transfer Scorer Control" />
          <div className="space-y-2">
            <input type="text" placeholder="New Scorer User ID" value={newScorerIdInput}
              onChange={e => setNewScorerIdInput(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono focus:border-sky-400 outline-none" />
            <input type="text" placeholder="New Scorer Name" value={newScorerNameInput}
              onChange={e => setNewScorerNameInput(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            <ActionBtn label="Transfer" icon={ArrowRight} variant="solid"
              disabled={!newScorerIdInput.trim() || !newScorerNameInput.trim()}
              onClick={() => ask({
                title: 'Transfer Scorer Control?',
                body:  `Scorer will be changed to: ${newScorerNameInput} (${newScorerIdInput}). The new user will be able to score this match.`,
                onConfirm: async () => run(
                  () => MatchAPI.transferScorer(matchId, newScorerIdInput.trim(), newScorerNameInput.trim()),
                  `Scorer transferred to ${newScorerNameInput}`,
                ),
              })}
            />
          </div>
        </div>
      )}

      {scorerHistory.length > 0 && (
        <div>
          <SectionHead icon={List} label="Scorer History" />
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {[...scorerHistory].reverse().map((s: any, i: number) => (
              <div key={i} className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
                <div>
                  <p className="text-[10px] font-black text-[#0B1F3A] uppercase">{s.userName || 'Unknown'}</p>
                  <p className="text-[8px] text-slate-400 uppercase">by {s.assignedByName || '—'}</p>
                </div>
                <p className="text-[8px] text-slate-400 font-mono">
                  {s.assignedAt ? new Date(s.assignedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // ── Tab: Match management ─────────────────────────────────────────────────
  const [walkReason, setWalkReason]  = useState('');
  const [retReason,  setRetReason]   = useState('');
  const [dqReason,   setDqReason]    = useState('');
  const [retSide,    setRetSide]     = useState<1 | 2>(1);
  const [dqSide,     setDqSide]      = useState<1 | 2>(1);
  const [walkSide,   setWalkSide]    = useState<1 | 2>(1);

  const renderMatchTab = () => (
    <div className="space-y-5">
      {/* Normal end */}
      {isActive && isAdmin && (
        <div>
          <SectionHead icon={Trophy} label="End Match Normally" />
          <p className="text-[9px] text-slate-500 mb-2">
            Declare the current set leader as match winner. Requires at least one game won.
          </p>
          <ActionBtn label="End Match" icon={Trophy} variant="solid"
            onClick={() => ask({
              title: 'End Match?',
              body:  'The side leading in games won will be declared the winner.',
              onConfirm: async () => run(() => MatchAPI.end(matchId), 'Match ended'),
            })}
          />
        </div>
      )}

      {/* Walkover */}
      {!isDone && isAdmin && (
        <div>
          <SectionHead icon={Award} label="Walkover" />
          <p className="text-[9px] text-slate-500 mb-2">
            Opposing side wins by walkover (non-appearance or inability to play).
          </p>
          <div className="flex gap-2 mb-2">
            {([1, 2] as (1 | 2)[]).map(s => (
              <button key={s} onClick={() => setWalkSide(s)}
                className={cn('flex-1 h-9 rounded-xl text-[10px] font-black uppercase transition-all',
                  walkSide === s ? (s === 1 ? 'bg-sky-500 text-white' : 'bg-[#0B1F3A] text-white') : 'bg-white border border-slate-200 text-slate-500')}>
                {getSideName(s)} wins
              </button>
            ))}
          </div>
          <input type="text" placeholder="Reason" value={walkReason} onChange={e => setWalkReason(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold mb-2 focus:border-sky-400 outline-none" />
          <ActionBtn label="Declare Walkover" icon={Award} danger
            onClick={() => ask({
              title: 'Declare Walkover?',
              body:  `${getSideName(walkSide)} wins by walkover. ${walkReason ? 'Reason: ' + walkReason : ''}`,
              danger: true,
              onConfirm: async () => run(() => MatchAPI.walkover(matchId, walkSide, walkReason), 'Walkover recorded'),
            })}
          />
        </div>
      )}

      {/* Retirement */}
      {isActive && isAdmin && (
        <div>
          <SectionHead icon={UserX} label="Record Retirement" />
          <div className="flex gap-2 mb-2">
            {([1, 2] as (1 | 2)[]).map(s => (
              <button key={s} onClick={() => setRetSide(s)}
                className={cn('flex-1 h-9 rounded-xl text-[10px] font-black uppercase transition-all',
                  retSide === s ? (s === 1 ? 'bg-sky-500 text-white' : 'bg-[#0B1F3A] text-white') : 'bg-white border border-slate-200 text-slate-500')}>
                {getSideName(s)} retires
              </button>
            ))}
          </div>
          <input type="text" placeholder="Reason (e.g. injury)" value={retReason} onChange={e => setRetReason(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold mb-2 focus:border-sky-400 outline-none" />
          <ActionBtn label="Record Retirement" icon={Heart} danger
            onClick={() => ask({
              title: 'Record Retirement?',
              body:  `${getSideName(retSide)} retires. ${getSideName(retSide === 1 ? 2 : 1)} wins. ${retReason ? 'Reason: ' + retReason : ''}`,
              danger: true,
              onConfirm: async () => run(() => MatchAPI.retire(matchId, retSide, retReason), 'Retirement recorded'),
            })}
          />
        </div>
      )}

      {/* Disqualification */}
      {!isDone && isAdmin && (
        <div>
          <SectionHead icon={Flag} label="Disqualification" />
          <div className="flex gap-2 mb-2">
            {([1, 2] as (1 | 2)[]).map(s => (
              <button key={s} onClick={() => setDqSide(s)}
                className={cn('flex-1 h-9 rounded-xl text-[10px] font-black uppercase transition-all',
                  dqSide === s ? (s === 1 ? 'bg-sky-500 text-white' : 'bg-[#0B1F3A] text-white') : 'bg-white border border-slate-200 text-slate-500')}>
                DQ {getSideName(s)}
              </button>
            ))}
          </div>
          <input type="text" placeholder="Reason (required)" value={dqReason} onChange={e => setDqReason(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold mb-2 focus:border-sky-400 outline-none" />
          <ActionBtn label="Disqualify" icon={Flag} danger
            disabled={!dqReason.trim()}
            onClick={() => ask({
              title: 'Disqualify?',
              body:  `${getSideName(dqSide)} will be disqualified. ${getSideName(dqSide === 1 ? 2 : 1)} wins. Reason: ${dqReason}`,
              danger: true,
              onConfirm: async () => run(() => MatchAPI.disqualify(matchId, dqSide, dqReason), 'Disqualification recorded'),
            })}
          />
        </div>
      )}

      {/* Abandon */}
      {isActive && isAdmin && (
        <div>
          <SectionHead icon={Flag} label="Abandon Match" />
          <p className="text-[9px] text-slate-500 mb-2">
            No winner declared. No ranking points awarded. Scores preserved.
          </p>
          <ActionBtn label="Abandon Match" icon={Flag} danger
            onClick={() => ask({
              title: 'Abandon Match?',
              body:  'The match will be marked abandoned. No winner and no ranking points.',
              danger: true,
              onConfirm: async () => run(() => MatchAPI.abandon(matchId), 'Match abandoned'),
            })}
          />
        </div>
      )}
    </div>
  );

  // ── Tab: Court ────────────────────────────────────────────────────────────
  const [newCourt,   setNewCourt]   = useState(matchData?.court || '');
  const [courtReason, setCourtReason] = useState('');
  const [endsReason,  setEndsReason]  = useState('');

  const renderCourtTab = () => (
    <div className="space-y-5">
      <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-2">
        <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Current Court</p>
        <p className="font-black text-[#0B1F3A] text-xl uppercase">{matchData?.court || 'Not Assigned'}</p>
        <p className="text-[9px] text-slate-400 uppercase">
          Ends: {matchData?.endsFlipped ? 'Flipped' : 'Standard'}
        </p>
      </div>

      {isAdmin && (
        <>
          <div>
            <SectionHead icon={MapPin} label="Change Court" />
            <div className="flex gap-2">
              <input type="text" placeholder="New court number/name" value={newCourt}
                onChange={e => setNewCourt(e.target.value)}
                className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
              <input type="text" placeholder="Reason" value={courtReason}
                onChange={e => setCourtReason(e.target.value)}
                className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold focus:border-sky-400 outline-none" />
            </div>
            <div className="mt-2">
              <ActionBtn label="Change Court" icon={MapPin} variant="solid"
                disabled={!newCourt.trim()}
                onClick={() => ask({
                  title: 'Change Court?',
                  body:  `Court will be changed to: ${newCourt}. ${courtReason ? 'Reason: ' + courtReason : ''}`,
                  onConfirm: async () => run(() => MatchAPI.changeCourt(matchId, newCourt, courtReason), `Court changed to ${newCourt}`),
                })}
              />
            </div>
          </div>

          <div>
            <SectionHead icon={ArrowLeftRight} label="Change Ends" />
            <p className="text-[9px] text-slate-500 mb-2">
              Flip which side of the court each team occupies. Normally done at the start of the deciding game.
            </p>
            <input type="text" placeholder="Reason" value={endsReason}
              onChange={e => setEndsReason(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold mb-2 focus:border-sky-400 outline-none" />
            <ActionBtn label="Change Ends" icon={ArrowLeftRight}
              onClick={() => ask({
                title: 'Change Ends?',
                body:  'Player/team court sides will be swapped. This does not affect score.',
                onConfirm: async () => run(() => MatchAPI.changeEnds(matchId, endsReason), 'Ends changed'),
              })}
            />
          </div>
        </>
      )}

      {/* Court sides display */}
      <div>
        <SectionHead icon={Users} label="Current Court Sides" />
        <div className="grid grid-cols-2 gap-3">
          {([1, 2] as (1 | 2)[]).map(side => {
            const flipped = matchData?.endsFlipped;
            const courtSide = side === 1 ? (flipped ? 'Right' : 'Left') : (flipped ? 'Left' : 'Right');
            return (
              <div key={side} className={cn('rounded-2xl p-3 text-center border',
                side === 1 ? 'bg-sky-50 border-sky-100' : 'bg-slate-50 border-slate-100')}>
                <p className="text-[8px] font-black uppercase tracking-widest text-slate-400">{courtSide} Side</p>
                <p className={cn('font-black text-sm uppercase italic mt-1', side === 1 ? 'text-sky-700' : 'text-[#0B1F3A]')}>
                  {getSideName(side)}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  // ── Tab: Break ────────────────────────────────────────────────────────────
  const [breakType,   setBreakType]   = useState('interval');
  const [breakReason, setBreakReason] = useState('');
  const [breakSide,   setBreakSide]   = useState<1 | 2 | null>(null);
  const breaks: any[] = matchData?.breaks || [];
  const activeBreak   = matchData?.activeBreak;

  const breakTypes = [
    { value: 'interval',   label: '11-pt Interval',   icon: Clock },
    { value: 'game_break', label: 'Between Games',    icon: Coffee },
    { value: 'injury',     label: 'Injury Break',     icon: Heart },
    { value: 'technical',  label: 'Technical Break',  icon: Settings },
    { value: 'timeout',    label: 'Authorized Timeout', icon: PauseCircle },
    { value: 'other',      label: 'Other',            icon: Clock },
  ];

  const renderBreakTab = () => (
    <div className="space-y-5">
      {activeBreak && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2">
            <PauseCircle className="h-4 w-4 text-amber-500 animate-pulse" />
            <p className="font-black text-amber-700 uppercase text-sm">Break In Progress</p>
          </div>
          <p className="text-[9px] text-amber-600 uppercase font-bold">{activeBreak.type?.replace('_', ' ')}</p>
          {activeBreak.reason && <p className="text-[9px] text-amber-500">{activeBreak.reason}</p>}
          {isAdmin && (
            <ActionBtn label="Resume Match" icon={PlayCircle} variant="solid"
              onClick={() => ask({
                title: 'Resume Match?',
                body:  'The break will end and the match will resume.',
                onConfirm: async () => run(() => MatchAPI.endBreak(matchId), 'Match resumed'),
              })}
            />
          )}
        </div>
      )}

      {isLive && canControl && !activeBreak && (
        <div>
          <SectionHead icon={Coffee} label="Start Break" />
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {breakTypes.map(bt => (
              <button key={bt.value} onClick={() => setBreakType(bt.value)}
                className={cn('h-10 rounded-xl flex items-center gap-2 px-3 text-left transition-all',
                  breakType === bt.value ? 'bg-[#0B1F3A] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50')}>
                <bt.icon className="h-3 w-3 shrink-0" />
                <span className="text-[8px] font-black uppercase">{bt.label}</span>
              </button>
            ))}
          </div>
          {(breakType === 'injury' || breakType === 'timeout') && (
            <div className="flex gap-2 mb-2">
              <span className="text-[9px] font-black text-slate-400 uppercase self-center">Side:</span>
              {([1, 2] as (1 | 2)[]).map(s => (
                <button key={s} onClick={() => setBreakSide(s)}
                  className={cn('flex-1 h-9 rounded-xl text-[9px] font-black uppercase transition-all',
                    breakSide === s ? (s === 1 ? 'bg-sky-500 text-white' : 'bg-[#0B1F3A] text-white') : 'bg-white border border-slate-200 text-slate-500')}>
                  {getSideName(s)}
                </button>
              ))}
            </div>
          )}
          <input type="text" placeholder="Reason (optional)" value={breakReason}
            onChange={e => setBreakReason(e.target.value)}
            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold mb-2 focus:border-sky-400 outline-none" />
          <ActionBtn label="Start Break" icon={PauseCircle} variant="solid"
            onClick={() => ask({
              title: 'Start Break?',
              body:  `Start a ${breakType.replace('_', ' ')} break. Match will be paused.`,
              onConfirm: async () => run(
                () => MatchAPI.startBreak(matchId, breakType, breakReason || undefined, breakSide || undefined),
                'Break started',
              ),
            })}
          />
        </div>
      )}

      {breaks.length > 0 && (
        <div>
          <SectionHead icon={List} label={`Break History (${breaks.length})`} />
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {[...breaks].reverse().map((b: any, i: number) => (
              <div key={i} className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
                <div>
                  <p className="text-[9px] font-black text-[#0B1F3A] uppercase">{b.type?.replace('_', ' ')}</p>
                  {b.reason && <p className="text-[8px] text-slate-400">{b.reason}</p>}
                </div>
                <div className="text-right">
                  <p className="text-[8px] font-mono text-slate-400">
                    {b.startedAt ? new Date(b.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                  </p>
                  {b.endedAt && (
                    <p className="text-[7px] text-slate-300 font-mono">
                      +{Math.round((new Date(b.endedAt).getTime() - new Date(b.startedAt).getTime()) / 1000 / 60)}m
                    </p>
                  )}
                  {b.active && <Badge className="bg-amber-100 text-amber-700 text-[7px] font-black border-none">Active</Badge>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // ── Tab: Info ─────────────────────────────────────────────────────────────
  const auditLog: any[] = (matchData?.audit_log || []);

  const renderInfoTab = () => (
    <div className="space-y-5">
      {/* Match info */}
      <div>
        <SectionHead icon={FileText} label="Match Information" />
        <div className="space-y-1.5">
          {[
            ['Match ID',    matchData?._id],
            ['Name',        matchData?.name],
            ['Type',        matchData?.match_type],
            ['Category',    matchData?.category],
            ['Format',      `Best of ${matchData?.total_sets || 3}`],
            ['Points/Game', matchData?.game_points || 21],
            ['Game',        matchData?.current_game],
            ['Court',       matchData?.court || '—'],
            ['Round',       matchData?.round || '—'],
            ['Status',      matchData?.status],
            ['Scorer',      matchData?.scorerName || 'Creator'],
            ['Serving',     getSideName(matchData?.serving || 1)],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2">
              <span className="text-[9px] font-black text-slate-400 uppercase">{k}</span>
              <span className="text-[9px] font-bold text-[#0B1F3A] font-mono">{String(v)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Audit log */}
      <div>
        <SectionHead icon={BookOpen} label={`Audit Log (${auditLog.length} entries)`} />
        {auditLog.length === 0
          ? <p className="text-[9px] text-slate-400 italic text-center py-4">No entries yet</p>
          : <div className="space-y-1 max-h-56 overflow-y-auto">
              {[...auditLog].reverse().map((e: any, i: number) => (
                <div key={i} className="bg-slate-50 rounded-xl px-3 py-2 text-[8px]">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sky-600 uppercase">{e.actionType}</span>
                    <span className="text-slate-400 font-mono">
                      {e.timestamp ? new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                    </span>
                  </div>
                  {e.performedByName && <p className="text-slate-400">by {e.performedByName}</p>}
                  {e.reason && <p className="text-slate-400 italic">{e.reason}</p>}
                </div>
              ))}
            </div>
        }
      </div>
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  const tabContent: Record<TabId, React.ReactElement> = {
    scoring:   renderScoringTab(),
    penalties: renderPenaltiesTab(),
    scorer:    renderScorerTab(),
    match:     renderMatchTab(),
    court:     renderCourtTab(),
    break:     renderBreakTab(),
    info:      renderInfoTab(),
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl flex flex-col max-h-[92vh] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100 shrink-0">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-sky-500">Match Control Center</p>
            <h2 className="font-black text-[#0B1F3A] uppercase italic text-sm leading-tight truncate max-w-[200px]">
              {matchData?.name || 'Match'}
            </h2>
          </div>
          <button onClick={onClose} className="h-9 w-9 rounded-2xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">
            <X className="h-4 w-4 text-slate-500" />
          </button>
        </div>

        {/* Tab nav — horizontally scrollable */}
        <div className="flex gap-1 px-3 py-2 overflow-x-auto border-b border-slate-100 shrink-0 no-scrollbar">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 px-3 h-8 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all shrink-0',
                activeTab === t.id
                  ? 'bg-[#0B1F3A] text-white'
                  : 'bg-slate-50 text-slate-500 hover:bg-slate-100',
              )}>
              <t.icon className="h-3 w-3 shrink-0" />
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tabContent[activeTab]}
        </div>
      </div>

      {/* Confirm dialog */}
      {confirm && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className={cn('h-10 w-10 rounded-2xl flex items-center justify-center',
                confirm.danger ? 'bg-red-50' : 'bg-sky-50')}>
                <AlertTriangle className={cn('h-5 w-5', confirm.danger ? 'text-red-500' : 'text-sky-500')} />
              </div>
              <div>
                <p className="font-black text-[#0B1F3A] uppercase text-sm">{confirm.title}</p>
                <p className="text-[9px] text-slate-400 uppercase tracking-widest">Confirm action</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">{confirm.body}</p>
            <div className="flex gap-3 pt-2">
              <Button onClick={() => setConfirm(null)} variant="outline"
                className="flex-1 h-11 rounded-2xl font-black text-[10px] uppercase border-slate-200">
                Cancel
              </Button>
              <Button onClick={runConfirmed} disabled={busy}
                className={cn('flex-1 h-11 rounded-2xl font-black text-[10px] uppercase border-none',
                  confirm.danger ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-[#0B1F3A] text-white hover:bg-sky-600')}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
