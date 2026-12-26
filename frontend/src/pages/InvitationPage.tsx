import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InvitationAPI } from '@/services/api';
import { AuthService } from '@/services/auth.service';
import { showError, showSuccess } from '@/utils/toast';
import { Calendar, MapPin, Loader2, Check, X, Clock, AlertCircle } from 'lucide-react';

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

  const isLoggedIn = AuthService.isLoggedIn();

  useEffect(() => {
    InvitationAPI.getByToken(token)
      .then((res) => setInv(res.invitation))
      .catch((err) => setError(err instanceof Error ? err.message : 'Invitation not found.'))
      .finally(() => setLoading(false));
  }, [token]);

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
    <AuthCardLayout
      title={inv?.match?.name || 'Match Invitation'}
      subtitle={inv?.inviter?.name ? `Invited by ${inv.inviter.name}` : 'SmashLive match invite'}
      footer={<Link to="/my-matches" className="font-semibold text-foreground underline underline-offset-4">Go to My Matches</Link>}
    >
      {loading ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
        </div>
      ) : error && !inv ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 flex gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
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

          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2 text-xs text-muted-foreground">
            {inv.match && (
              <div className="space-y-1 pb-2 border-b border-border/70">
                <p className="text-foreground font-semibold">
                  {inv.match.players?.p1?.name || (inv.match.players?.sideA || []).map((p: any) => p.name).join(' / ') || 'Side A'}
                  <span className="text-muted-foreground font-normal mx-1.5">vs</span>
                  {inv.match.players?.p2?.name || (inv.match.players?.sideB || []).map((p: any) => p.name).join(' / ') || 'Side B'}
                </p>
                <p>
                  Scoring: Best of {inv.match.total_sets || 3} · {inv.match.game_points || 21} points per game
                  {inv.match.estimatedDurationMin ? ` · Est. ${inv.match.estimatedDurationMin} min` : ''}
                </p>
              </div>
            )}
            {inv.scheduledAt && (
              <p className="flex items-center gap-2 text-foreground font-medium">
                <Calendar className="h-4 w-4 text-sky-500" />
                {new Date(inv.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                {inv.match?.timezone ? ` (${inv.match.timezone})` : ''}
              </p>
            )}
            {(inv.venue || inv.match?.venue || inv.match?.city) && (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-sky-500" />
                {[inv.venue || inv.match?.venue, inv.match?.city].filter(Boolean).join(', ')}
                {inv.match?.court ? ` · Court ${inv.match.court}` : ''}
              </p>
            )}
            <p>Expires: {new Date(inv.expiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {['pending', 'reschedule_requested'].includes(inv.status) && (
            <>
              {!isLoggedIn && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  Sign in with the invited SmashLive account to accept or decline.
                </p>
              )}

              {showReschedule && (
                <div className="space-y-2.5 p-3 rounded-xl border border-border bg-background">
                  <Label className="text-xs font-medium">Proposed date &amp; time (optional)</Label>
                  <Input type="datetime-local" value={proposedDate} onChange={(e) => setProposedDate(e.target.value)} className="h-10 text-xs" />
                  <Input placeholder="Optional note to organizer" value={note} onChange={(e) => setNote(e.target.value)} className="h-10 text-xs" />
                  <Button disabled={busy} onClick={() => act('reschedule')} className="w-full h-10 text-xs font-semibold">
                    Send reschedule request
                  </Button>
                </div>
              )}

              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => act('accept')} className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold gap-1.5">
                  <Check className="h-4 w-4" /> Accept
                </Button>
                <Button disabled={busy} variant="outline" onClick={() => act('decline')} className="flex-1 h-11 rounded-xl text-sm font-semibold gap-1.5">
                  <X className="h-4 w-4" /> Decline
                </Button>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setShowReschedule((s) => !s)} className="w-full text-xs text-muted-foreground gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Request rescheduling
              </Button>
            </>
          )}
        </div>
      ) : null}
    </AuthCardLayout>
  );
};

export default InvitationPage;
