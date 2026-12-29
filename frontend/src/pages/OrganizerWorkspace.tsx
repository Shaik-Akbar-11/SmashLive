import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { OrganizerAPI } from '@/services/api';
import {
  Briefcase,
  Trophy,
  Swords,
  Calendar,
  Mail,
  Users,
  Plus,
  Loader2,
  ChevronRight,
  AlertTriangle,
  Radio,
  CheckCircle2,
  Clock,
} from 'lucide-react';

const OrganizerWorkspace = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof OrganizerAPI.getOverview>> | null>(null);

  useEffect(() => {
    OrganizerAPI.getOverview()
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const stats = data?.stats;

  const kpis = [
    { label: 'Organized Tournaments', value: stats?.myTournaments ?? 0, icon: Trophy, to: '/my-tournaments?scope=organized', color: 'text-amber-500' },
    { label: 'Organized Matches', value: stats?.myMatches ?? 0, icon: Swords, to: '/my-matches?scope=organized', color: 'text-sky-500' },
    { label: 'Pending Approvals', value: stats?.pendingRegistrations ?? 0, icon: Users, to: '/my-tournaments?scope=organized', color: 'text-orange-500' },
    { label: 'Pending Invites', value: stats?.sentInvitationsPending ?? 0, icon: Mail, to: '/my-matches?scope=organized&tab=sent', color: 'text-indigo-500' },
    { label: 'Live Events', value: stats?.liveEvents ?? 0, icon: Radio, to: '/my-matches?scope=organized&tab=live', color: 'text-red-500' },
    { label: 'Scheduled Matches', value: stats?.scheduledMatches ?? 0, icon: Clock, to: '/my-matches?scope=organized&tab=upcoming', color: 'text-emerald-500' },
    { label: 'Confirmations Due', value: stats?.pendingResultConfirmations ?? 0, icon: CheckCircle2, to: '/my-matches?scope=organized', color: 'text-sky-600' },
    { label: 'Open Disputes', value: stats?.openDisputes ?? 0, icon: AlertTriangle, to: '/my-matches?scope=organized&tab=disputed', color: 'text-red-600' },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Organizer Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Events You Conduct</h1>
            <p className="text-sm text-muted-foreground">
              Only tournaments and matches you created or conduct appear here. Matches and tournaments you played in are under My Matches and My Tournaments.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate('/live-match/create')} className="h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs gap-1.5">
              <Plus className="h-4 w-4" /> Create Match
            </Button>
            <Button onClick={() => navigate('/tournaments/create')} variant="outline" className="h-10 rounded-xl font-semibold text-xs gap-1.5 border-border">
              <Trophy className="h-4 w-4 text-amber-500" /> Create Tournament
            </Button>
          </div>
        </div>

        {/* Quick links */}
        <div className="flex flex-wrap gap-2">
          {[
            { label: 'My Organized Tournaments', to: '/my-tournaments?scope=organized', icon: Trophy },
            { label: 'My Organized Matches', to: '/my-matches?scope=organized', icon: Swords },
            { label: 'Sent Invitations', to: '/my-matches?scope=organized&tab=sent', icon: Mail },
            { label: 'Organized Schedule', to: '/my-matches?scope=organized&tab=upcoming', icon: Calendar },
          ].map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-card border border-border text-xs font-semibold text-foreground hover:border-sky-500/50 transition-colors"
            >
              <item.icon className="h-3.5 w-3.5 text-sky-500" />
              {item.label}
            </Link>
          ))}
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {kpis.map((k) => (
                <Link
                  key={k.label}
                  to={k.to}
                  className="bg-card border border-border rounded-2xl p-4 sm:p-5 hover:border-sky-500/50 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">{k.label}</span>
                    <k.icon className={`h-4 w-4 ${k.color}`} />
                  </div>
                  <p className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums">{k.value}</p>
                </Link>
              ))}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Recent tournaments */}
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" /> My Organized Tournaments
                  </h2>
                  <Link to="/my-tournaments?scope=organized" className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
                    View all
                  </Link>
                </div>
                {data?.recentTournaments?.length ? (
                  <div className="divide-y divide-border">
                    {data.recentTournaments.map((t: any) => (
                      <Link
                        key={t._id}
                        to={`/tournament/${t._id}`}
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-muted/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-foreground truncate">{t.name}</p>
                            {t.isParticipant && (
                              <Badge variant="outline" className="text-[10px] font-medium shrink-0">Organizer &amp; Player</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground capitalize tabular-nums">
                            {t.status?.replace(/_/g, ' ')} · {t.participantCount || 0} entries
                            {t.pendingCount > 0 ? ` · ${t.pendingCount} pending` : ''}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No tournaments conducted yet.
                  </div>
                )}
              </div>

              {/* Recent matches */}
              <div className="bg-card border border-border rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Swords className="h-4 w-4 text-sky-500" /> My Organized Matches
                  </h2>
                  <Link to="/my-matches?scope=organized" className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
                    View all
                  </Link>
                </div>
                {data?.recentMatches?.length ? (
                  <div className="divide-y divide-border">
                    {data.recentMatches.map((m: any) => (
                      <Link
                        key={m._id}
                        to={
                          m.status === 'invitation_pending'
                            ? `/match/${m._id}/confirmation`
                            : m.status === 'live'
                              ? `/broadcast/${m._id}`
                              : `/match/${m._id}`
                        }
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-muted/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-foreground truncate">{m.name || 'Match'}</p>
                            {m.isParticipant && (
                              <Badge variant="outline" className="text-[10px] font-medium shrink-0">Organizer &amp; Player</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground capitalize">
                            {m.category} · {m.status?.replace(/_/g, ' ')}
                            {m.scheduledAt ? ` · ${new Date(m.scheduledAt).toLocaleString()}` : ''}
                          </p>
                        </div>
                        <Badge variant="secondary" className="text-xs font-mono tabular-nums shrink-0">
                          {(m.current_score || [0, 0]).join('–')}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No matches conducted yet.
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};

export default OrganizerWorkspace;
