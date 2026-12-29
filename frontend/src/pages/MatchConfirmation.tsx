import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { InvitationAPI, MatchLifecycleAPI } from '@/services/api';
import { useSocketEvent } from '@/hooks/use-socket';
import { getInvitationUrl } from '@/utils/publicUrl';
import { showError, showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import {
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Loader2,
  Calendar,
  MapPin,
  Swords,
  Send,
  Copy,
  MessageCircle,
  RefreshCw,
  ArrowRight,
  Users,
  ShieldCheck,
} from 'lucide-react';

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  accepted: { label: 'Accepted', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  pending: { label: 'Pending', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  declined: { label: 'Declined', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
  expired: { label: 'Expired', cls: 'bg-muted text-muted-foreground' },
  reschedule_requested: { label: 'Reschedule Requested', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  cancelled: { label: 'Cancelled', cls: 'bg-muted text-muted-foreground' },
  uninvited: { label: 'Not Invited', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
};

const MatchConfirmation = () => {
  const { matchId = '' } = useParams<{ matchId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<any>(null);
  const [readiness, setReadiness] = useState<any>(null);
  const [isCreator, setIsCreator] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [showCancel, setShowCancel] = useState(false);

  const load = useCallback(async () => {
    if (!matchId) return;
    setError(null);
    try {
      const res = await InvitationAPI.getMatchReadiness(matchId);
      setMatch(res.match);
      setReadiness(res.readiness);
      setIsCreator(Boolean(res.isCreator));
    } catch (err: any) {
      setError(err?.message || 'Unable to load match confirmation status.');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    load();
  }, [load]);

  // Real-time invitation acceptance updates via private Socket.IO user room
  useSocketEvent('match:invitation_updated', (payload: any) => {
    if (String(payload?.matchId) !== String(matchId)) return;
    load();
    // Auto-redirect organizer to Toss for immediate matches once all players accept
    if (payload?.readyForToss && isCreator && match?.isImmediate) {
      showSuccess('All players accepted! Proceeding to the toss.');
      setTimeout(() => {
        navigate(`/scoring/${matchId}`, { replace: true });
      }, 900);
    }
  });

  const handleResend = async (invitationId: string, playerName: string) => {
    setResendingId(invitationId);
    try {
      const res = await InvitationAPI.resend(invitationId);
      const url = getInvitationUrl(res.invitePath);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {});
      }
      showSuccess(`Invitation resent to ${playerName} (link copied).`);
      load();
    } catch (err: any) {
      showError(err?.message || 'Unable to resend invitation.');
    } finally {
      setResendingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="py-24 flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
          <p className="text-xs text-muted-foreground">Loading confirmation status...</p>
        </div>
      </div>
    );
  }

  if (error || !match || !readiness) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
          <p className="text-sm text-foreground font-semibold">{error || 'Match not found.'}</p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={load} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
            <Button size="sm" onClick={() => navigate('/my-matches')}>Back to My Matches</Button>
          </div>
        </main>
      </div>
    );
  }

  const pct = readiness.totalRequired > 0
    ? Math.min(100, Math.round((readiness.acceptedCount / readiness.totalRequired) * 100))
    : 0;
  const sideA = (readiness.players || []).filter((p: any) => p.side === 1);
  const sideB = (readiness.players || []).filter((p: any) => p.side === 2);

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-12">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn(
                'border-none text-xs font-semibold capitalize',
                readiness.readyForToss
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              )}>
                {readiness.readyForToss ? 'Confirmed · Ready for Toss' : 'Invitation Pending'}
              </Badge>
              <Badge variant="outline" className="text-xs capitalize">{match.category}</Badge>
              <Badge variant="outline" className="text-xs capitalize">{match.match_type}</Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{match.name || 'Match Confirmation'}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {match.scheduledAt && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-sky-500" />
                  {new Date(match.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  {match.timezone ? ` (${match.timezone})` : ''}
                </span>
              )}
              {(match.venue || match.city) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-sky-500" />
                  {[match.venue, match.city].filter(Boolean).join(', ')}
                  {match.court ? ` · Court ${match.court}` : ''}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-sky-500" />
                Est. {match.estimatedDurationMin || 45} min · Best of {match.total_sets || 3} ({match.game_points || 21} pts)
              </span>
            </div>
          </div>

          <Button variant="outline" size="sm" onClick={load} className="h-9 rounded-xl text-xs font-semibold gap-1.5 shrink-0">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>

        {/* Acceptance progress */}
        <section className="app-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Users className="h-4 w-4 text-sky-500" />
              Player Acceptance Progress
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {readiness.acceptedCount} / {readiness.totalRequired} players accepted
            </span>
          </div>

          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                readiness.readyForToss ? 'bg-emerald-500' : 'bg-sky-500'
              )}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              {readiness.acceptedCount} accepted
            </span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              {readiness.pendingCount} pending
            </span>
            {readiness.declinedCount > 0 && (
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                {readiness.declinedCount} declined
              </span>
            )}
            {readiness.expiredCount > 0 && (
              <span className="font-medium">{readiness.expiredCount} expired</span>
            )}
          </div>

          {!readiness.readyForToss && readiness.blockReason && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{readiness.blockReason}</span>
            </div>
          )}
        </section>

        {/* Teams & Individual Invitation Status */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { label: 'Side A', list: sideA },
            { label: 'Side B', list: sideB },
          ].map((team) => (
            <div key={team.label} className="app-card p-5 space-y-3">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {team.label}
              </h2>
              <div className="divide-y divide-border">
                {team.list.map((p: any, idx: number) => {
                  const st = STATUS_STYLE[p.status] || STATUS_STYLE.pending;
                  return (
                    <div key={`${p.id || p.name}-${idx}`} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-full bg-[#0B1F3A] text-sky-400 text-xs font-bold flex items-center justify-center shrink-0 uppercase">
                          {String(p.name || 'P')[0]}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {p.id && !p.isGuest ? (
                              <Link to={`/player/${p.id}`} className="text-sm font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 truncate">
                                {p.name}
                              </Link>
                            ) : (
                              <span className="text-sm font-semibold text-foreground truncate">{p.name}</span>
                            )}
                            {p.role === 'creator' && (
                              <ShieldCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground capitalize">
                            {p.role === 'creator' ? 'Organizer · Confirmed' : p.role}
                            {p.smashId ? ` · ${p.smashId}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge className={cn('border-none text-[11px] font-semibold', st.cls)}>
                          {p.status === 'accepted' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                          {p.status === 'declined' && <XCircle className="h-3 w-3 mr-1" />}
                          {st.label}
                        </Badge>
                        {isCreator && p.invitationId && ['pending', 'expired', 'reschedule_requested'].includes(p.status) && (
                          <Button
                            size="icon"
                            variant="outline"
                            title="Resend invitation & copy link"
                            disabled={resendingId === p.invitationId}
                            onClick={() => handleResend(p.invitationId, p.name)}
                            className="h-8 w-8 rounded-lg"
                          >
                            {resendingId === p.invitationId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5 text-sky-500" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        {/* Actions Footer */}
        <section className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => navigate(isCreator ? '/my-matches?scope=organized' : '/my-matches')} className="h-10 rounded-xl text-xs font-semibold">
              {isCreator ? 'Organized Matches' : 'My Matches'}
            </Button>
            {isCreator && ['invitation_pending', 'confirmed', 'scheduled', 'draft'].includes(match.status) && (
              <Button
                variant="outline"
                onClick={() => setShowCancel(true)}
                className="h-10 rounded-xl text-xs font-semibold border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
              >
                Cancel Match
              </Button>
            )}
          </div>

          {isCreator ? (
            <Button
              disabled={!readiness.readyForToss}
              onClick={() => navigate(`/scoring/${matchId}`)}
              className={cn(
                'h-11 px-6 rounded-xl text-xs font-semibold gap-2',
                readiness.readyForToss
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white'
                  : 'bg-muted text-muted-foreground cursor-not-allowed'
              )}
            >
              <Swords className="h-4 w-4" />
              Proceed to Toss
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => navigate(`/match/${matchId}`)}
              className="h-10 rounded-xl text-xs font-semibold gap-1.5"
            >
              View Match Page <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </section>
      </main>

      <ConfirmDialog
        open={showCancel}
        onOpenChange={setShowCancel}
        title="Cancel this match?"
        description="Pending invitations will be cancelled and all invited players will be notified."
        confirmLabel="Cancel Match"
        destructive
        onConfirm={async () => {
          try {
            await MatchLifecycleAPI.cancel(matchId, 'Cancelled by creator');
            showSuccess('Match cancelled.');
            navigate('/my-matches?scope=organized', { replace: true });
          } catch (err: any) {
            showError(err?.message || 'Unable to cancel match.');
          }
        }}
      />
    </div>
  );
};

export default MatchConfirmation;
