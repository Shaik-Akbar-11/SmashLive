import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { OrganizerTabs } from '@/components/organizer/OrganizerTabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { OrganizerAPI } from '@/services/api';
import { cn } from '@/lib/utils';
import { Trophy, Plus, Loader2, Calendar, MapPin, Users, Share2, ArrowLeft } from 'lucide-react';
import { showSuccess } from '@/utils/toast';
import { getTournamentUrl } from '@/utils/publicUrl';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'registration_open', label: 'Registration Open' },
  { id: 'registration_closed', label: 'Closed' },
  { id: 'draw_generated', label: 'Draw Ready' },
  { id: 'in_progress', label: 'Live' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

const MyTournaments: React.FC<{ mode?: 'participating' | 'organized' }> = ({
  mode = 'participating',
}) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isOrganizedMode = mode === 'organized';
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<any[]>([]);

  // Redirect legacy ?scope=organized query URLs into Organizer Hub so /my-tournaments strictly shows career played events
  const shouldRedirectToOrganizer = !isOrganizedMode && searchParams.get('scope') === 'organized';

  useEffect(() => {
    if (!isOrganizedMode && status === 'draft') {
      setStatus('all');
    }
  }, [isOrganizedMode, status]);

  useEffect(() => {
    setLoading(true);
    // Strictly separate career participation (default /my-tournaments) from conducted tournaments (?scope=organized)
    OrganizerAPI.getMyTournaments(status, isOrganizedMode ? 'organized' : 'participating')
      .then((res) => setTournaments(res.tournaments || []))
      .catch(() => setTournaments([]))
      .finally(() => setLoading(false));
  }, [status, isOrganizedMode]);

  const visibleFilters = isOrganizedMode
    ? STATUS_FILTERS
    : STATUS_FILTERS.filter((f) => f.id !== 'draft');

  if (shouldRedirectToOrganizer) {
    return <Navigate to="/organizer/tournaments" replace />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                {isOrganizedMode ? 'Organizer Hub' : 'Career Participation'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {isOrganizedMode ? 'My Organized Tournaments' : 'My Tournaments'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isOrganizedMode
                ? 'Tournaments you created or conduct.'
                : 'Tournaments you have registered for or played in across your career.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isOrganizedMode ? (
              <>
                <Button variant="outline" onClick={() => navigate('/organizer')} className="h-10 rounded-xl font-semibold text-xs gap-1.5 border-border">
                  <ArrowLeft className="h-3.5 w-3.5" /> Organizer Hub
                </Button>
                <Button onClick={() => navigate('/tournaments/create')} className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-1.5">
                  <Plus className="h-4 w-4" /> Create Tournament
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => navigate('/tournaments')} className="h-10 rounded-xl font-semibold text-xs gap-1.5 border-border">
                <Trophy className="h-3.5 w-3.5 text-amber-500" /> Browse Tournaments
              </Button>
            )}
          </div>
        </div>

        {isOrganizedMode && <OrganizerTabs />}

        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {visibleFilters.map((f) => (
            <button
              key={f.id}
              onClick={() => setStatus(f.id)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors',
                status === f.id
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                  : 'bg-card border border-border text-muted-foreground hover:text-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
          </div>
        ) : tournaments.length ? (
          <div className="app-grid-cards">
            {tournaments.map((t) => {
              const totalM = t.matchCount || 0;
              const doneM = t.completedMatchCount || 0;
              const pct = totalM > 0 ? Math.round((doneM / totalM) * 100) : 0;
              const regStatus = t.myRegistration?.status;
              const isBoth = Boolean(t.isOrganizer && t.isParticipant);
              return (
                <div key={t._id} className="bg-card border border-border rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <Badge className="bg-muted text-foreground border-none text-xs capitalize">
                        {t.status?.replace(/_/g, ' ')}
                      </Badge>
                      {isBoth ? (
                        <Badge variant="outline" className="text-xs font-medium text-sky-600 dark:text-sky-400">
                          Organizer &amp; Player
                        </Badge>
                      ) : isOrganizedMode ? (
                        <Badge variant="outline" className="text-xs font-medium">Organizer</Badge>
                      ) : regStatus ? (
                        <Badge variant="outline" className="text-xs font-medium capitalize">
                          {regStatus}
                        </Badge>
                      ) : null}
                    </div>
                    <h2 className="text-base font-bold text-foreground line-clamp-2">{t.name}</h2>
                    <div className="text-xs text-muted-foreground space-y-1">
                      {(t.start_date || t.end_date) && (
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-sky-500" />
                          {t.start_date || '—'}{t.end_date ? ` → ${t.end_date}` : ''}
                        </p>
                      )}
                      {(t.venue || t.city) && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-sky-500" />
                          {[t.venue, t.city].filter(Boolean).join(', ')}
                        </p>
                      )}
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-sky-500" />
                        {t.participantCount || 0} / {t.max_participants || '—'} entries
                        {t.pendingCount > 0 && (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            · {t.pendingCount} pending
                          </span>
                        )}
                      </p>
                    </div>
                    {totalM > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                          <span>Match progress</span>
                          <span>{doneM}/{totalM} ({pct}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-sky-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex gap-2">
                    <Button size="sm" onClick={() => navigate(`/tournament/${t._id}`)} className="flex-1 h-9 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold">
                      {isOrganizedMode ? 'Manage' : 'View Tournament'}
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Share tournament"
                      onClick={() => {
                        navigator.clipboard.writeText(getTournamentUrl(t._id));
                        showSuccess('Tournament link copied!');
                      }}
                      className="h-9 w-9 rounded-lg border-border"
                    >
                      <Share2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-16 text-center bg-card border border-dashed border-border rounded-2xl space-y-3">
            <Trophy className="h-7 w-7 text-muted-foreground/40 mx-auto" />
            <p className="text-sm text-muted-foreground">
              {isOrganizedMode
                ? 'You have not conducted any tournaments yet.'
                : 'You have not played in any tournaments yet.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(isOrganizedMode ? '/tournaments/create' : '/tournaments')}
              className="h-9 rounded-lg text-xs font-semibold"
            >
              {isOrganizedMode ? 'Create Tournament' : 'Browse Tournaments'}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};

export default MyTournaments;
