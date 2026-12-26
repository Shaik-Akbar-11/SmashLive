import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { OrganizerAPI, InvitationAPI, MatchLifecycleAPI } from '@/services/api';
import { showError, showSuccess } from '@/utils/toast';
import { getBroadcastUrl } from '@/utils/publicUrl';
import { cn, safeJsonParse } from '@/lib/utils';
import {
  Swords,
  Plus,
  Loader2,
  Calendar,
  MapPin,
  Mail,
  Check,
  X,
  AlertTriangle,
  Share2,
} from 'lucide-react';

type Tab = 'all' | 'created' | 'participating' | 'received' | 'sent' | 'upcoming' | 'live' | 'completed' | 'disputed' | 'cancelled';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'created', label: 'Created' },
  { id: 'participating', label: 'Playing' },
  { id: 'received', label: 'Received Invites' },
  { id: 'sent', label: 'Sent Invites' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'live', label: 'Live' },
  { id: 'completed', label: 'Completed' },
  { id: 'disputed', label: 'Disputed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const MyMatches = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isOrganizedMode = params.get('scope') === 'organized';
  const initialTab = (params.get('tab') as Tab) || 'all';
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === initialTab) ? initialTab : 'all');

  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<any[]>([]);
  const [receivedInvites, setReceivedInvites] = useState<any[]>([]);
  const [sentInvites, setSentInvites] = useState<any[]>([]);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);

  const me = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
  const myId = String(me?._id || me?.id || '');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Strictly separate player participation (default /my-matches) from organizer management (?scope=organized)
      const [mRes, rRes, sRes] = await Promise.all([
        OrganizerAPI.getMyMatches(isOrganizedMode ? 'created' : 'participating', 'all'),
        InvitationAPI.getReceived('all').catch(() => ({ invitations: [] })),
        isOrganizedMode ? InvitationAPI.getSent().catch(() => ({ invitations: [] })) : Promise.resolve({ invitations: [] }),
      ]);
      setMatches(mRes.matches || []);
      setReceivedInvites(rRes.invitations || []);
      setSentInvites(sRes.invitations || []);
    } catch {
      showError('Unable to load your matches.');
    } finally {
      setLoading(false);
    }
  }, [isOrganizedMode]);

  useEffect(() => {
    load();
  }, [load]);

  const setActiveTab = (t: Tab) => {
    setTab(t);
    const next: Record<string, string> = {};
    if (isOrganizedMode) next.scope = 'organized';
    if (t !== 'all') next.tab = t;
    setParams(next, { replace: true });
  };

  const filteredMatches = useMemo(() => {
    if (tab === 'created') return matches.filter((m) => String(m.createdBy) === myId || String(m.organizerId) === myId);
    if (tab === 'participating') return matches.filter((m) => (m.playerIds || []).includes(myId));
    if (tab === 'upcoming') return matches.filter((m) => ['scheduled', 'confirmed', 'invitation_pending'].includes(m.status));
    if (tab === 'live') return matches.filter((m) => m.status === 'live');
    if (tab === 'completed') return matches.filter((m) => ['completed', 'verified', 'walkover', 'retired'].includes(m.status));
    if (tab === 'disputed') return matches.filter((m) => m.status === 'disputed' || m.verificationStatus === 'disputed');
    if (tab === 'cancelled') return matches.filter((m) => ['cancelled', 'abandoned'].includes(m.status));
    return matches;
  }, [matches, tab, myId]);

  const respondInvite = async (id: string, action: 'accept' | 'decline') => {
    try {
      if (action === 'accept') await InvitationAPI.accept(id);
      else await InvitationAPI.decline(id);
      showSuccess(`Invitation ${action === 'accept' ? 'accepted' : 'declined'}.`);
      load();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleShare = (m: any) => {
    const url = getBroadcastUrl(m._id);
    if (navigator.share) {
      navigator.share({ title: m.name || 'SmashLive Match', url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url);
      showSuccess('Match link copied!');
    }
  };

  const getNames = (m: any) => {
    const p1 = m.players?.p1?.name || m.players?.sideA?.[0]?.name || 'Side A';
    const p2 = m.players?.p2?.name || m.players?.sideB?.[0]?.name || 'Side B';
    return `${p1} vs ${p2}`;
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                {isOrganizedMode ? 'Studio Management' : 'Player Participation'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {isOrganizedMode ? 'My Organized Matches' : 'My Matches'}
            </h1>
          </div>
          <Button onClick={() => navigate('/live-match/create')} className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-1.5">
            <Plus className="h-4 w-4" /> Create Match
          </Button>
        </div>

        {/* Scrollable filter tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {TABS.filter((t) =>
            isOrganizedMode
              ? t.id !== 'participating' && t.id !== 'received'
              : t.id !== 'created' && t.id !== 'sent'
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors',
                tab === t.id
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                  : 'bg-card border border-border text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
              {t.id === 'received' && receivedInvites.filter((i) => i.status === 'pending').length > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px]">
                  {receivedInvites.filter((i) => i.status === 'pending').length}
                </span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
          </div>
        ) : tab === 'received' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
            {receivedInvites.length ? receivedInvites.map((inv) => (
              <div key={inv._id} className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{inv.match?.name || 'Match Invitation'}</p>
                    <p className="text-xs text-muted-foreground">From {inv.inviter?.name || 'Player'}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs capitalize">{inv.status?.replace(/_/g, ' ')}</Badge>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p className="capitalize">{inv.matchCategory} · {inv.matchType}</p>
                  {inv.scheduledAt && <p className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-sky-500" />{new Date(inv.scheduledAt).toLocaleString()}</p>}
                  {inv.venue && <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-sky-500" />{inv.venue}</p>}
                </div>
                {['pending', 'reschedule_requested'].includes(inv.status) && (
                  <div className="flex gap-2 pt-2 border-t border-border">
                    <Button size="sm" onClick={() => respondInvite(inv._id, 'accept')} className="flex-1 h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1">
                      <Check className="h-3.5 w-3.5" /> Accept
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => respondInvite(inv._id, 'decline')} className="flex-1 h-9 rounded-lg text-xs font-semibold gap-1">
                      <X className="h-3.5 w-3.5" /> Decline
                    </Button>
                  </div>
                )}
              </div>
            )) : (
              <div className="col-span-full py-16 text-center bg-card border border-dashed border-border rounded-2xl text-sm text-muted-foreground">
                No received match invitations.
              </div>
            )}
          </div>
        ) : tab === 'sent' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
            {sentInvites.length ? sentInvites.map((inv) => (
              <div key={inv._id} className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{inv.match?.name || 'Match Invitation'}</p>
                    <p className="text-xs text-muted-foreground">To {inv.invited?.name || 'Player'}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs capitalize">{inv.status?.replace(/_/g, ' ')}</Badge>
                </div>
                {['pending', 'reschedule_requested'].includes(inv.status) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await InvitationAPI.cancel(inv._id).catch(() => {});
                      showSuccess('Invitation cancelled.');
                      load();
                    }}
                    className="w-full h-9 rounded-lg text-xs font-semibold"
                  >
                    Cancel invitation
                  </Button>
                )}
              </div>
            )) : (
              <div className="col-span-full py-16 text-center bg-card border border-dashed border-border rounded-2xl text-sm text-muted-foreground">
                No sent invitations yet.
              </div>
            )}
          </div>
        ) : filteredMatches.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-stretch">
            {filteredMatches.map((m) => {
              const isOwner = String(m.createdBy) === myId || String(m.organizerId) === myId;
              const isDone = ['completed', 'verified', 'walkover', 'retired', 'cancelled', 'abandoned'].includes(m.status);
              return (
                <div key={m._id} className="bg-card border border-border rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge className={cn(
                        'text-xs font-medium capitalize border-none',
                        m.status === 'live' ? 'bg-red-500 text-white' :
                        m.status === 'disputed' ? 'bg-amber-500 text-white' :
                        m.status === 'verified' ? 'bg-emerald-600 text-white' :
                        'bg-muted text-foreground'
                      )}>
                        {m.status?.replace(/_/g, ' ')}
                      </Badge>
                      <div className="flex items-center gap-1.5">
                        {isOwner && <Badge variant="outline" className="text-xs font-medium">Your Match</Badge>}
                        <Badge variant="outline" className="text-xs capitalize">{m.category}</Badge>
                      </div>
                    </div>
                    <h2 className="text-base font-bold text-foreground truncate">{m.name || 'Badminton Match'}</h2>
                    <p className="text-sm font-medium text-foreground truncate">{getNames(m)}</p>
                    <div className="text-xs text-muted-foreground space-y-1">
                      {m.scheduledAt && (
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-sky-500" />
                          {new Date(m.scheduledAt).toLocaleString()}
                        </p>
                      )}
                      {(m.venue || m.city) && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-sky-500" />
                          {[m.venue, m.city].filter(Boolean).join(', ')}
                        </p>
                      )}
                      {m.verificationStatus === 'pending' && (
                        <p className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" /> Result confirmation pending
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border flex flex-wrap gap-2">
                    {isOwner && !isDone && m.status !== 'invitation_pending' && (
                      <Button size="sm" onClick={() => navigate(`/scoring/${m._id}`)} className="h-9 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold">
                        Start Scoring
                      </Button>
                    )}
                    {isOwner && m.status === 'invitation_pending' && (
                      <Button size="sm" onClick={() => navigate(`/match/${m._id}/confirmation`)} className="h-9 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
                        Confirmation Status
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => navigate(m.status === 'live' ? `/broadcast/${m._id}` : `/match/${m._id}`)} className="h-9 rounded-lg text-xs font-semibold">
                      {m.status === 'live' ? 'Watch Live' : 'View Details'}
                    </Button>
                    <Button size="icon" variant="ghost" aria-label="Share match" onClick={() => handleShare(m)} className="h-9 w-9 rounded-lg ml-auto">
                      <Share2 className="h-4 w-4" />
                    </Button>
                    {isOwner && ['scheduled', 'confirmed', 'invitation_pending', 'draft'].includes(m.status) && (
                      <Button size="sm" variant="ghost" onClick={() => setCancelTarget(m._id)} className="h-9 rounded-lg text-xs text-red-600 hover:bg-red-500/10">
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-16 text-center bg-card border border-dashed border-border rounded-2xl space-y-2">
            <Mail className="h-7 w-7 text-muted-foreground/40 mx-auto" />
            <p className="text-sm text-muted-foreground">No matches found in this view.</p>
            <Button asChild size="sm" variant="outline" className="mt-2 h-9 rounded-lg text-xs font-semibold">
              <Link to="/live-match/create">Create your first match</Link>
            </Button>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => { if (!open) setCancelTarget(null); }}
        title="Cancel this match?"
        description="Pending invitations will be cancelled and participants will be notified."
        confirmLabel="Cancel Match"
        destructive
        onConfirm={async () => {
          if (!cancelTarget) return;
          try {
            await MatchLifecycleAPI.cancel(cancelTarget, 'Cancelled by creator');
            showSuccess('Match cancelled.');
            load();
          } catch (err) {
            showError(err instanceof Error ? err.message : 'Unable to cancel match.');
          }
        }}
      />
    </div>
  );
};

export default MyMatches;
