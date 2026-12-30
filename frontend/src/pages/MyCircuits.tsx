import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import {
  Calendar, Trophy, Activity, ChevronRight, MapPin, Clock,
  AlertCircle, History, MailOpen, RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { OrganizerAPI, InvitationAPI } from '@/services/api';
import { cn, safeJsonParse } from '@/lib/utils';
import { useSocketEvent } from '@/hooks/use-socket';
import { MatchHistoryCard } from '@/components/cards/MatchHistoryCard';
import { getMatchUrl } from '@/utils/publicUrl';
import { showSuccess } from '@/utils/toast';

const REG_BADGE: Record<string, string> = {
  pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  accepted: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  registered: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  confirmed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  waitlisted: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  rejected: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  withdrawn: 'bg-muted text-muted-foreground',
  winner: 'bg-amber-500 text-white',
  eliminated: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

const CardSkeleton = () => (
  <div className="bg-card border border-border rounded-2xl divide-y divide-border overflow-hidden">
    {[1, 2, 3].map((i) => (
      <div key={i} className="h-[72px] animate-pulse bg-muted/30" />
    ))}
  </div>
);

/**
 * My Circuits — strictly represents the authenticated player's PARTICIPATION:
 * participating tournaments (with registration status), live/upcoming matches,
 * full-width completed match cards, and received match invitations.
 */
const MyCircuits = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);

  const profile = safeJsonParse<any>(localStorage.getItem('userProfile'), {});

  const fetchData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [mRes, tRes, invRes] = await Promise.all([
        OrganizerAPI.getMyMatches('participating', 'all'),
        OrganizerAPI.getMyTournaments('all', 'participating'),
        InvitationAPI.getReceived('pending').catch(() => ({ invitations: [] })),
      ]);
      setMatches(Array.isArray(mRes?.matches) ? mRes.matches : []);
      setTournaments(Array.isArray(tRes?.tournaments) ? tRes.tournaments : []);
      setInvites(Array.isArray(invRes?.invitations) ? invRes.invitations : []);
    } catch (e: any) {
      setError(e?.message || 'Unable to load your circuits.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Real-time refresh when a notification arrives for this user
  useSocketEvent('notification:new', () => {
    fetchData();
  });

  const liveMatches = matches.filter((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) =>
    ['scheduled', 'confirmed', 'invitation_pending'].includes(m.status)
  );
  const completedMatches = matches.filter((m) =>
    ['completed', 'verified', 'walkover', 'retired', 'disputed'].includes(m.status)
  );

  const getP1 = (m: any) => m.players?.p1?.name || m.players?.sideA?.[0]?.name || 'Side A';
  const getP2 = (m: any) => m.players?.p2?.name || m.players?.sideB?.[0]?.name || 'Side B';
  const getScore = (m: any) => (m.current_score ? `${m.current_score[0]}–${m.current_score[1]}` : '0–0');

  return (
    <div className="w-full flex-1 md:min-h-[calc(100dvh-76px)] flex flex-col bg-background text-foreground pb-24 md:pb-8">
      <Navbar />
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-5 md:py-6 space-y-6">
        {/* Compact page header / action bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                Player Participation{profile.smashId ? ` · ${profile.smashId}` : ''}
              </span>
            </div>
            <h1 className="md:hidden text-2xl font-bold text-foreground tracking-tight leading-none pt-0.5">
              My Circuits
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Tournaments and matches you are registered for or competing in.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => navigate('/my-matches')} className="h-9 rounded-xl text-xs font-semibold">
              All My Matches
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/organizer')} className="h-9 rounded-xl text-xs font-semibold">
              Go to Studio
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
            <span className="text-xs text-rose-700 dark:text-rose-300">{error}</span>
            <Button variant="outline" size="sm" onClick={fetchData} className="h-8 text-xs gap-1">
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        )}

        {/* Received Invitations Banner */}
        {!loading && invites.length > 0 && (
          <section className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-sky-700 dark:text-sky-300 flex items-center gap-2">
                <MailOpen className="h-4 w-4" /> Pending Match Invitations ({invites.length})
              </h2>
              <button onClick={() => navigate('/my-matches?tab=received')} className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                View all →
              </button>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {invites.slice(0, 3).map((inv) => (
                <div
                  key={inv._id}
                  onClick={() => navigate(`/invitations/${inv._id}`)}
                  className="bg-card border border-border rounded-xl p-3 flex items-center justify-between gap-2 cursor-pointer hover:border-sky-500/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{inv.match?.name || 'Match Invitation'}</p>
                    <p className="text-[11px] text-muted-foreground truncate">From {inv.inviter?.name || 'Player'}</p>
                  </div>
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-[10px] shrink-0">Respond</Badge>
                </div>
              ))}
            </div>
          </section>
        )}

        {loading ? (
          <div className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              <CardSkeleton />
              <CardSkeleton />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-56 rounded-2xl bg-card border border-border animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Balanced Top Row: Tournaments (left) | Live & Upcoming Matches (right) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Participating Tournaments */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <Trophy className="h-4 w-4" /> My Participating Tournaments ({tournaments.length})
                  </h2>
                  <button onClick={() => navigate('/tournaments')} className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
                    Browse →
                  </button>
                </div>
                {tournaments.length > 0 ? (
                  <div className="bg-card border border-border rounded-2xl divide-y divide-border overflow-hidden">
                    {tournaments.map((t: any) => {
                      const regStatus = t.myRegistration?.status || 'registered';
                      return (
                        <div
                          key={t._id}
                          onClick={() => navigate(`/tournament/${t._id}`)}
                          className="p-4 flex items-center gap-3.5 cursor-pointer hover:bg-muted/40 transition-colors"
                        >
                          <div className="h-10 w-10 rounded-xl bg-[#0B1F3A] flex items-center justify-center text-sky-400 shrink-0">
                            <Trophy className="h-5 w-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-foreground text-sm truncate">{t.name}</p>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground mt-0.5">
                              {t.city && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-sky-500" /> {t.city}
                                </span>
                              )}
                              {t.start_date && <span>{t.start_date}</span>}
                              {t.myRegistration?.partner_name && <span>+ {t.myRegistration.partner_name}</span>}
                            </div>
                            {t.myRegistration?.infoRequestNote && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 truncate">
                                Action needed: {t.myRegistration.infoRequestNote}
                              </p>
                            )}
                          </div>
                          <Badge className={cn('border-none text-[11px] font-semibold capitalize shrink-0', REG_BADGE[regStatus] || 'bg-muted text-foreground')}>
                            {regStatus}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card space-y-2">
                    <AlertCircle className="h-6 w-6 text-muted-foreground/40 mx-auto" />
                    <p className="text-sm text-muted-foreground">No tournament registrations yet</p>
                    <Button onClick={() => navigate('/tournaments')} variant="ghost" className="text-sky-600 dark:text-sky-400 font-semibold text-xs">
                      Explore Tournaments
                    </Button>
                  </div>
                )}
              </section>

              {/* Live Now & Upcoming Matches */}
              <div className="space-y-5">
                {liveMatches.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold text-red-500 flex items-center gap-2 px-0.5">
                      <Activity className="h-4 w-4 animate-pulse" /> Live Now ({liveMatches.length})
                    </h2>
                    <div className="bg-card border border-red-500/30 rounded-2xl divide-y divide-border overflow-hidden">
                      {liveMatches.map((m) => (
                        <div
                          key={m._id}
                          onClick={() => navigate(`/broadcast/${m._id}`)}
                          className="p-4 flex items-center gap-3.5 cursor-pointer hover:bg-muted/40 transition-colors"
                        >
                          <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Live Match'}</p>
                            <p className="text-xs text-muted-foreground truncate">{getP1(m)} vs {getP2(m)}</p>
                          </div>
                          <span className="font-bold text-base font-mono text-sky-600 dark:text-sky-400 tabular-nums shrink-0">{getScore(m)}</span>
                          <ChevronRight className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-2">
                      <Clock className="h-4 w-4" /> Upcoming Matches ({upcomingMatches.length})
                    </h2>
                    <button onClick={() => navigate('/my-matches')} className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
                      My matches →
                    </button>
                  </div>
                  {upcomingMatches.length > 0 ? (
                    <div className="bg-card border border-border rounded-2xl divide-y divide-border overflow-hidden">
                      {upcomingMatches.slice(0, 6).map((m) => (
                        <div
                          key={m._id}
                          onClick={() => navigate(`/match/${m._id}`)}
                          className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-muted/40 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Match'}</p>
                            <p className="text-xs text-muted-foreground truncate">{getP1(m)} vs {getP2(m)}</p>
                            {m.scheduledAt && (
                              <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
                                {new Date(m.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                {m.court ? ` · Court ${m.court}` : ''}
                              </p>
                            )}
                          </div>
                          <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-none text-[11px] capitalize shrink-0">
                            {m.status.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-7 text-center border border-dashed border-border rounded-2xl bg-card">
                      <p className="text-xs text-muted-foreground">No upcoming matches scheduled</p>
                    </div>
                  )}
                </section>
              </div>
            </div>

            {/* Full-Width Completed Matches Grid — prevents squished MatchHistoryCard layout */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                  <History className="h-4 w-4" /> Completed Matches ({completedMatches.length})
                </h2>
                <button onClick={() => navigate('/smashed')} className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
                  Full history →
                </button>
              </div>
              {completedMatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
                  {completedMatches.slice(0, 6).map((m) => (
                    <MatchHistoryCard
                      key={m._id}
                      match={m}
                      viewerUserId={profile?._id}
                      onView={() => navigate(`/match/${m._id}`)}
                      onShare={() => {
                        const url = getMatchUrl(m._id);
                        if (navigator.share) {
                          navigator.share({ title: m.name || 'SmashLive Match', url }).catch(() => {});
                        } else {
                          navigator.clipboard?.writeText(url);
                          showSuccess('Match link copied!');
                        }
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center border border-dashed border-border rounded-2xl bg-card">
                  <p className="text-xs text-muted-foreground">No completed matches yet</p>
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
