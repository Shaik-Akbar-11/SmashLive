import React, { useState, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import BroadcastActionCard from '@/components/broadcast/BroadcastActionCard';
import PlayerBroadcastStats from '@/components/broadcast/PlayerBroadcastStats';
import {
  Radio, Trophy, Target,
  Calendar, Clock, Users, ChevronRight,
  Copy, Check, Loader2, Shuffle, Lock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { getTournamentRegUrl } from '@/utils/publicUrl';
import { cn, safeJsonParse } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const STATUS_COLOR: Record<string, string> = {
  registration_open:   'bg-green-500',
  registration_closed: 'bg-amber-500',
  draw_generated:      'bg-sky-500',
  in_progress:         'bg-red-500',
  completed:           'bg-slate-400',
};

const STATUS_LABEL: Record<string, string> = {
  registration_open:   'Open',
  registration_closed: 'Closed',
  draw_generated:      'Draw Ready',
  in_progress:         'Live',
  completed:           'Done',
};

const BroadcastCenter = () => {
  const navigate = useNavigate();
  const [currentTime, setCurrentTime]   = useState(new Date());
  const [myTourneys,  setMyTourneys]    = useState<any[]>([]);
  const [loading,     setLoading]       = useState(true);
  const [copied,      setCopied]        = useState<string | null>(null);

  const profile = safeJsonParse<any>(localStorage.getItem('userProfile'), {});

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    TournamentAPI.getAll()
      .then(data => {
        // Show tournaments created by this user (match by creatorId or legacy organizer name)
        const mine = data.filter(t =>
          (t.creatorId && t.creatorId === profile._id) ||
          t.organizer === profile.name ||
          t.organizer === profile.mobile
        );
        setMyTourneys(mine);
      })
      .catch(() => setMyTourneys([]))
      .finally(() => setLoading(false));
  }, []);

  const copyLink = (slug: string, id: string) => {
    const key = slug || id;
    navigator.clipboard.writeText(getTournamentRegUrl(key));
    setCopied(key);
    showSuccess('Registration link copied!');
    setTimeout(() => setCopied(null), 2000);
  };

  const handleGenerateDraw = async (id: string) => {
    try {
      await TournamentAPI.generateDraw(id);
      showSuccess('Draw generated!');
      const data = await TournamentAPI.getAll();
      setMyTourneys(data.filter(t =>
        (t.creatorId && t.creatorId === profile._id) ||
        t.organizer === profile.name || t.organizer === profile.mobile
      ));
    } catch (e: unknown) { showError(e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Action failed'); }
  };

  const handleCloseReg = async (id: string) => {
    try {
      await TournamentAPI.closeRegistration(id);
      showSuccess('Registration closed');
      const data = await TournamentAPI.getAll();
      setMyTourneys(data.filter(t =>
        (t.creatorId && t.creatorId === profile._id) ||
        t.organizer === profile.name || t.organizer === profile.mobile
      ));
    } catch (e: unknown) { showError(e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Action failed'); }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-12">
      <Navbar />

      {/* Header */}
      <div className="bg-card border-b border-border p-5 md:px-8 md:py-5">
        <div className="w-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="bg-[#0B1F3A] p-2.5 rounded-xl text-sky-400 shrink-0">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">Match Center</h1>
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-2 tabular-nums">
                <Calendar className="h-3.5 w-3.5" /> {currentTime.toLocaleDateString()}
                <span className="h-1 w-1 bg-border rounded-full" />
                <Clock className="h-3.5 w-3.5" /> {currentTime.toLocaleTimeString()}
              </p>
            </div>
          </div>
          <Badge className="hidden md:inline-flex bg-sky-500/15 text-sky-700 dark:text-sky-300 border-none font-medium text-xs px-3 py-1">
            Studio Online
          </Badge>
        </div>
      </div>

      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-8">
        {/* Quick action cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <BroadcastActionCard
            title="Start Match"
            description="Setup a quick match with live scoring."
            icon={Target}
            buttonText="New Match"
            onClick={() => navigate('/live-match/create')}
            variant="primary"
          />
          <BroadcastActionCard
            title="New Tournament"
            description="Organize events and live brackets."
            icon={Trophy}
            buttonText="Create"
            onClick={() => navigate('/tournaments/create')}
            variant="secondary"
          />
        </div>

        {/* ── My Tournaments ───────────────────────────────────────────── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-sky-500" />
              <span className="text-sm font-semibold text-foreground">My Tournaments</span>
            </div>
            <button onClick={() => navigate('/tournaments')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-0.5">
              All <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="py-8 flex justify-center"><Loader2 className="animate-spin text-sky-500 h-6 w-6" /></div>
          ) : myTourneys.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card">
              <Trophy className="h-7 w-7 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No tournaments yet</p>
            </div>
          ) : (
            <>
            {/* Mobile tournament cards */}
            <div className="space-y-3 md:hidden">
              {myTourneys.map(t => {
                const tid   = t._id || t.id;
                const key   = t.slug || tid;
                const isCopied = copied === key;
                const canClose = t.status === 'registration_open';
                const canDraw  = ['registration_open', 'registration_closed'].includes(t.status)
                  && (t.participantCount || 0) >= 2;

                return (
                  <div key={tid} className="bg-card border border-border rounded-2xl p-4 space-y-3.5">
                    {/* Title row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge className={cn('text-white border-none font-medium text-xs px-2 h-5', STATUS_COLOR[t.status] || 'bg-slate-500')}>
                            {STATUS_LABEL[t.status] || t.status}
                          </Badge>
                          <span className="text-xs text-muted-foreground capitalize">
                            {t.format === 'round_robin' ? 'Round Robin' : 'Knockout'} · {t.category}
                          </span>
                        </div>
                        <h3 className="font-semibold text-foreground text-sm leading-tight truncate">{t.name}</h3>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-sky-500" />
                            {t.participantCount || 0} / {t.max_participants || '—'}
                          </span>
                          {t.start_date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-sky-500" /> {t.start_date}
                            </span>
                          )}
                        </div>
                      </div>
                      <button onClick={() => navigate(`/tournament/${tid}`)} aria-label={`Open ${t.name}`}
                        className="h-9 w-9 rounded-lg bg-muted/50 border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors shrink-0">
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Action row */}
                    <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
                      {canClose && (
                        <Button onClick={() => copyLink(t.slug, tid)} size="sm" variant="outline"
                          className="h-9 rounded-lg font-medium text-xs gap-1.5 border-border flex-1">
                          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {isCopied ? 'Copied' : 'Copy Entry Link'}
                        </Button>
                      )}
                      {canClose && (
                        <Button onClick={() => handleCloseReg(tid)} size="sm" variant="outline"
                          className="h-9 rounded-lg font-medium text-xs gap-1.5 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10">
                          <Lock className="h-3.5 w-3.5" /> Close Reg
                        </Button>
                      )}
                      {canDraw && (
                        <Button onClick={() => handleGenerateDraw(tid)} size="sm"
                          className="h-9 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-1.5 hover:bg-[#132d52] dark:hover:bg-sky-600 transition-colors">
                          <Shuffle className="h-3.5 w-3.5" /> Generate Draw
                        </Button>
                      )}
                      <Button onClick={() => navigate(`/tournament/${tid}`)} size="sm" variant="outline"
                        className="h-9 rounded-lg font-medium text-xs gap-1.5 border-border flex-1">
                        <Users className="h-3.5 w-3.5" /> View Roster
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop tournament management table */}
            <div className="hidden md:block app-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="py-3.5 px-6 text-xs font-medium text-muted-foreground">Tournament</th>
                      <th className="py-3.5 px-4 text-xs font-medium text-muted-foreground">Status</th>
                      <th className="py-3.5 px-4 text-xs font-medium text-muted-foreground">Format</th>
                      <th className="py-3.5 px-4 text-xs font-medium text-muted-foreground text-center">Entries</th>
                      <th className="py-3.5 px-4 text-xs font-medium text-muted-foreground">Start Date</th>
                      <th className="py-3.5 px-6 text-xs font-medium text-muted-foreground text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {myTourneys.map(t => {
                      const tid = t._id || t.id;
                      const key = t.slug || tid;
                      const isCopied = copied === key;
                      const canClose = t.status === 'registration_open';
                      const canDraw = ['registration_open', 'registration_closed'].includes(t.status) && (t.participantCount || 0) >= 2;
                      return (
                        <tr key={tid} className="hover:bg-muted/40 transition-colors">
                          <td className="py-4 px-6 font-semibold text-sm text-foreground">
                            <button onClick={() => navigate(`/tournament/${tid}`)} className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors text-left">
                              {t.name}
                            </button>
                          </td>
                          <td className="py-4 px-4">
                            <Badge className={cn('text-white border-none font-medium text-xs px-2.5 h-6', STATUS_COLOR[t.status] || 'bg-slate-500')}>
                              {STATUS_LABEL[t.status] || t.status}
                            </Badge>
                          </td>
                          <td className="py-4 px-4 text-xs text-muted-foreground capitalize">
                            {t.format === 'round_robin' ? 'Round Robin' : 'Knockout'} · {t.category}
                          </td>
                          <td className="py-4 px-4 text-center text-sm font-medium text-foreground tabular-nums">
                            {t.participantCount || 0} / {t.max_participants || '—'}
                          </td>
                          <td className="py-4 px-4 text-xs text-muted-foreground">
                            {t.start_date || '—'}
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="inline-flex items-center gap-2">
                              {canClose && (
                                <Button onClick={() => copyLink(t.slug, tid)} size="sm" variant="outline" className="h-8 rounded-lg font-medium text-xs gap-1 border-border">
                                  {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                  {isCopied ? 'Copied' : 'Link'}
                                </Button>
                              )}
                              {canClose && (
                                <Button onClick={() => handleCloseReg(tid)} size="sm" variant="outline" className="h-8 rounded-lg font-medium text-xs gap-1 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10">
                                  <Lock className="h-3.5 w-3.5" /> Close
                                </Button>
                              )}
                              {canDraw && (
                                <Button onClick={() => handleGenerateDraw(tid)} size="sm" className="h-8 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-1">
                                  <Shuffle className="h-3.5 w-3.5" /> Draw
                                </Button>
                              )}
                              <Button onClick={() => navigate(`/tournament/${tid}`)} size="sm" variant="outline" className="h-8 rounded-lg font-medium text-xs gap-1 border-border">
                                <Users className="h-3.5 w-3.5" /> Roster
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            </>
          )}
        </div>

        {/* Player Stats */}
        <div className="pt-2">
          <PlayerBroadcastStats />
        </div>
      </main>
    </div>
  );
};

export default BroadcastCenter;
