import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InvitationAPI } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { showError, showSuccess } from '@/utils/toast';
import { Calendar, MapPin, Loader2, Check, X, Clock, AlertCircle, Swords, ArrowLeft } from 'lucide-react';

const InvitationPage = () => {
  const { token = '' } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [inv, setInv] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [proposedDate, setProposedDate] = useState('');
  const [note, setNote] = useState('');
  const [showReschedule, setShowReschedule] = useState(false);

  const { isAuthenticated: isLoggedIn, status: authStatus } = useAuth();

  useEffect(() => {
    if (!token) {
      setError('Invalid invitation link.');
      setLoading(false);
      return;
    }
    if (authStatus === 'initializing') return;
    setLoading(true);
    setError(null);
    InvitationAPI.getByToken(token)
      .then((res) => setInv(res.invitation))
      .catch((err) => setError(err instanceof Error ? err.message : 'Invitation not found.'))
      .finally(() => setLoading(false));
  }, [token, authStatus, isLoggedIn]);

  const act = async (action: 'accept' | 'decline' | 'reschedule') => {
    if (!isLoggedIn) {
      navigate('/login', { state: { from: `/invitations/${token}` } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (action === 'accept') {
        await InvitationAPI.accept(token, note || undefined);
        showSuccess('Invitation accepted!');
        if (inv?.matchId) {
          navigate(`/match/${inv.matchId}/confirmation`);
        } else {
          navigate('/my-matches');
        }
      } else if (action === 'decline') {
        await InvitationAPI.decline(token, note || undefined);
        showSuccess('Invitation declined.');
        setInv((prev: any) => ({ ...prev, status: 'declined' }));
      } else {
        await InvitationAPI.requestReschedule(token, {
          note: note || undefined,
          proposedScheduledAt: proposedDate ? new Date(proposedDate).toISOString() : undefined,
        });
        showSuccess('Reschedule request sent.');
        setInv((prev: any) => ({ ...prev, status: 'reschedule_requested' }));
        setShowReschedule(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to respond to invitation.';
      setError(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 bg-background text-foreground flex flex-col pb-20 md:pb-6">
      <Navbar />
      <main className="flex-1 w-full px-4 sm:px-6 py-6 md:py-8 flex items-center justify-center">
        <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-sm p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Swords className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight text-foreground truncate">
                  {inv?.match?.name || 'Match Invitation'}
                </h1>
                <p className="text-xs text-muted-foreground truncate">
                  {inv?.inviter?.name ? `Invited by ${inv.inviter.name}` : 'SmashLive match invite'}
                </p>
              </div>
            </div>
            <Link
              to="/my-matches?tab=received"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground shrink-0 pt-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Invites
            </Link>
          </div>

          {/* Body */}
          {loading ? (
            <div className="py-10 flex flex-col items-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
              <p className="text-xs text-muted-foreground">Loading invitation...</p>
            </div>
          ) : error && !inv ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300 flex gap-2.5 leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <div className="flex gap-2">
                {!isLoggedIn ? (
                  <Button
                    onClick={() => navigate('/login', { state: { from: `/invitations/${token}` } })}
                    className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold"
                  >
                    Sign in to view invitation
                  </Button>
                ) : (
                  <Button
                    onClick={() => navigate('/my-matches?tab=received')}
                    className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold"
                  >
                    Open Received Invites
                  </Button>
                )}
              </div>
            </div>
          ) : inv ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="capitalize bg-sky-500/15 text-sky-700 dark:text-sky-300 border-none text-xs">
                  {inv.status?.replace(/_/g, ' ')}
                </Badge>
                <Badge variant="outline" className="capitalize text-xs">{inv.matchCategory}</Badge>
                <Badge variant="outline" className="capitalize text-xs">{inv.matchType}</Badge>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2 text-xs text-muted-foreground">
                {inv.match && (
                  <div className="space-y-1 pb-2 border-b border-border/70">
                    <p className="text-sm text-foreground font-semibold">
                      {inv.match.players?.p1?.name || (inv.match.players?.sideA || []).map((p: any) => p.name).join(' / ') || 'Side A'}
                      <span className="text-muted-foreground font-normal mx-1.5">vs</span>
                      {inv.match.players?.p2?.name || (inv.match.players?.sideB || []).map((p: any) => p.name).join(' / ') || 'Side B'}
                    </p>
                    <p>
                      Best of {inv.match.total_sets || 3} · {inv.match.game_points || 21} pts/game
                      {inv.match.estimatedDurationMin ? ` · ~${inv.match.estimatedDurationMin} min` : ''}
                    </p>
                  </div>
                )}
                {inv.scheduledAt && (
                  <p className="flex items-center gap-2 text-foreground font-medium">
                    <Calendar className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                    {new Date(inv.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    {inv.match?.timezone ? ` (${inv.match.timezone})` : ''}
                  </p>
                )}
                {(inv.venue || inv.match?.venue || inv.match?.city) && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                    {[inv.venue || inv.match?.venue, inv.match?.city].filter(Boolean).join(', ')}
                    {inv.match?.court ? ` · Court ${inv.match.court}` : ''}
                  </p>
                )}
                <p>Expires: {new Date(inv.expiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {['pending', 'reschedule_requested'].includes(inv.status) && (
                <div className="space-y-2.5">
                  {!isLoggedIn && (
                    <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                      Sign in with the invited SmashLive account to accept or decline.
                    </p>
                  )}

                  {showReschedule && (
                    <div className="space-y-2 p-3 rounded-xl border border-border bg-background">
                      <Label className="text-xs font-medium">Proposed date &amp; time (optional)</Label>
                      <Input type="datetime-local" value={proposedDate} onChange={(e) => setProposedDate(e.target.value)} className="h-9 text-xs" />
                      <Input placeholder="Optional note to organizer" value={note} onChange={(e) => setNote(e.target.value)} className="h-9 text-xs" />
                      <Button disabled={busy} onClick={() => act('reschedule')} className="w-full h-9 text-xs font-semibold">
                        Send reschedule request
                      </Button>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button disabled={busy} onClick={() => act('accept')} className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5">
                      <Check className="h-4 w-4" /> Accept
                    </Button>
                    <Button disabled={busy} variant="outline" onClick={() => act('decline')} className="flex-1 h-10 rounded-xl text-xs font-semibold gap-1.5">
                      <X className="h-4 w-4" /> Decline
                    </Button>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setShowReschedule((s) => !s)} className="w-full h-8 text-xs text-muted-foreground gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> Request rescheduling
                  </Button>
                </div>
              )}
            </div>
          ) : null}

          {/* Footer link */}
          <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
            <Link to="/my-matches" className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
              Go to My Matches
            </Link>
            <Link to="/live-match/active" className="text-muted-foreground hover:text-foreground">
              Live Matches
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default InvitationPage;
