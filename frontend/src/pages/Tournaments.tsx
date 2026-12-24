import React, { useState, useMemo, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Trophy, MapPin, Calendar, Search, Plus, ChevronRight, Trash2, Users, Activity, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { TournamentCardSkeleton } from '@/components/ui/skeleton-cards';

const Tournaments = () => {
  const navigate = useNavigate();
  const [query, setQuery]         = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [tourneys, setTourneys]   = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);

  const profile       = JSON.parse(localStorage.getItem('userProfile') || '{}');
  const currentUserId = profile._id || '';

  const loadTourneys = async () => {
    setLoading(true);
    try {
      const data = await TournamentAPI.getAll();
      const enriched = data.map(t => ({
        ...t,
        id:               t._id || t.id,
        participantCount: t.participantCount ?? 0,
        matchCount:       t.matchCount       ?? 0,
        organizer:        t.organizer || 'Organizer',
      }));
      setTourneys(enriched);
    } catch {
      setTourneys(JSON.parse(localStorage.getItem('active_studio_tournaments') || '[]'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTourneys();
    window.addEventListener('storage', loadTourneys);
    return () => window.removeEventListener('storage', loadTourneys);
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure? This will remove the circuit.')) return;
    try {
      await TournamentAPI.delete(id);
      showSuccess('Circuit Removed');
      loadTourneys();
    } catch {
      showError('Removal failed.');
    }
  };

  const isCreatorOf = (t: any) =>
    !!currentUserId && !!t.creatorId && String(t.creatorId) === String(currentUserId);

  const filtered = useMemo(() =>
    tourneys.filter(t => {
      const matchesSearch =
        (t.name || '').toLowerCase().includes(query.toLowerCase()) ||
        (t.city || '').toLowerCase().includes(query.toLowerCase());
      const matchesTab = activeTab === 'All' || (t.status || '') === activeTab;
      return matchesSearch && matchesTab;
    }),
  [query, tourneys, activeTab]);

  return (
    <div className="min-h-screen bg-white pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">

        <div className="flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-3xl md:text-4xl font-black text-[#0B1F3A] uppercase italic leading-none">Global Circuits</h1>
              <p className="text-xs font-black text-sky-600 uppercase tracking-[0.25em]">Operational Registry Hub</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 md:w-auto">
              <div className="relative md:w-96">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
                <input
                  placeholder="Search circuit name or city..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  className="w-full h-12 md:h-11 pl-12 pr-4 bg-white border-[1.5px] border-slate-300 dark:border-slate-600 rounded-xl font-semibold text-sm placeholder:text-slate-500 shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-500/20 outline-none transition-all"
                />
              </div>
              <Button
                onClick={() => navigate('/tournaments/create')}
                className="h-12 md:h-11 w-full sm:w-auto md:px-6 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-black text-xs uppercase tracking-wider gap-2 shadow-lg hover:bg-sky-500 transition-all active:scale-95 shrink-0"
              >
                <Plus className="h-4 w-4" /> New Circuit
              </Button>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {['All', 'registration_open', 'in_progress', 'completed'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  'px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm whitespace-nowrap',
                  activeTab === tab
                    ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                    : 'bg-white text-slate-600 dark:text-slate-300 border border-slate-200 hover:border-sky-500 hover:text-sky-600'
                )}
              >
                {tab === 'All' ? 'All' : tab === 'registration_open' ? 'Open' : tab === 'in_progress' ? 'Live' : 'Done'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-6">
            {Array.from({ length: 3 }).map((_, i) => <TournamentCardSkeleton key={i} />)}
          </div>
        ) : (
          <>
          {/* Mobile tournament cards */}
          <div className="space-y-6 md:hidden">
            <AnimatePresence mode="popLayout">
              {filtered.length > 0 ? filtered.map(t => {
                const canManage = isCreatorOf(t);
                return (
                  <motion.div
                    layout
                    key={t.id || t.slug}
                    className="bg-white border border-slate-100 rounded-[2.5rem] p-8 shadow-xl shadow-slate-200/50 space-y-6 relative overflow-hidden"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                      <div
                        className="flex items-start gap-4 cursor-pointer flex-1"
                        onClick={() => navigate(`/tournament/${t.id}`)}
                      >
                        <div className="h-14 w-14 rounded-2xl bg-sky-50 flex items-center justify-center text-sky-500 shadow-inner shrink-0">
                          <Trophy className="h-7 w-7" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge className={cn('h-6 px-3 border-none text-[8px] font-black uppercase rounded-full',
                              t.status === 'registration_open' ? 'bg-green-500 text-white' :
                              t.status === 'in_progress'       ? 'bg-red-500 text-white' :
                              t.status === 'completed'          ? 'bg-slate-400 text-white' :
                              'bg-sky-500 text-white')}>
                              {t.status?.replace(/_/g, ' ') || 'Open'}
                            </Badge>
                            <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">
                              ID: {String(t.id).slice(-6).toUpperCase()}
                            </span>
                          </div>
                          <h3 className="text-2xl font-black text-[#0B1F3A] uppercase italic leading-none">{t.name}</h3>
                          <div className="flex items-center gap-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            {t.city && <span className="flex items-center gap-1.5"><MapPin className="h-3 w-3 text-sky-500" /> {t.city}</span>}
                            {(t.start_date || t.startDate) && <>
                              <span className="h-1 w-1 bg-slate-200 rounded-full" />
                              <span className="flex items-center gap-1.5"><Calendar className="h-3 w-3 text-sky-500" /> {t.start_date || t.startDate}</span>
                            </>}
                          </div>
                        </div>
                      </div>

                      {/* Only show Manage/Delete to creator */}
                      {canManage && (
                        <div className="flex items-center gap-3 self-end md:self-center">
                          <button
                            onClick={() => handleDelete(t.id)}
                            className="h-10 w-10 rounded-xl bg-red-50 text-red-400 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center"
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                          <Button
                            onClick={() => navigate(`/tournament/${t.id}`)}
                            className="h-14 px-8 bg-[#0B1F3A] text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-lg hover:bg-sky-500 active:scale-95 transition-all"
                          >
                            Manage <ChevronRight className="ml-2 h-4 w-4" />
                          </Button>
                        </div>
                      )}

                      {/* Non-creator: View + Register buttons */}
                      {!canManage && (
                        <div className="flex items-center gap-3 self-end md:self-center">
                          {t.status === 'registration_open' && t.slug && (
                            <Button
                              onClick={() => navigate(`/register/${t.slug}`)}
                              className="h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest bg-green-500 hover:bg-green-600 text-white border-none shadow-md active:scale-95 transition-all gap-2"
                            >
                              <Users className="h-4 w-4" /> Register
                            </Button>
                          )}
                          <Button
                            onClick={() => navigate(`/tournament/${t.id}`)}
                            variant="outline"
                            className="h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest border-slate-200"
                          >
                            View <ChevronRight className="ml-1 h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-50 relative z-10">
                      <div className="bg-slate-50 p-4 rounded-2xl space-y-1 text-center">
                        <div className="flex items-center justify-center gap-1.5 text-sky-600 mb-1">
                          <User className="h-3 w-3" />
                          <p className="text-[8px] font-black uppercase tracking-widest">Organizer</p>
                        </div>
                        <p className="text-[11px] font-black text-[#0B1F3A] truncate px-1">{t.organizer}</p>
                      </div>
                      <div className="bg-slate-50 p-4 rounded-2xl space-y-1 text-center">
                        <div className="flex items-center justify-center gap-1.5 text-indigo-600 mb-1">
                          <Users className="h-3 w-3" />
                          <p className="text-[8px] font-black uppercase tracking-widest">Entries</p>
                        </div>
                        <p className="text-xl font-black text-[#0B1F3A]">{t.participantCount}</p>
                      </div>
                      <div className="bg-slate-50 p-4 rounded-2xl space-y-1 text-center">
                        <div className="flex items-center justify-center gap-1.5 text-amber-600 mb-1">
                          <Activity className="h-3 w-3" />
                          <p className="text-[8px] font-black uppercase tracking-widest">Matches</p>
                        </div>
                        <p className="text-xl font-black text-[#0B1F3A]">{t.matchCount}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              }) : (
                <div className="py-40 text-center border-2 border-dashed rounded-[3rem] bg-white border-slate-100 space-y-3 opacity-60">
                  <Trophy className="h-12 w-12 text-slate-200 mx-auto" />
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">No circuits found</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop tournament card grid */}
          <div className="hidden md:block">
            {filtered.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                {filtered.map(t => {
                  const canManage = isCreatorOf(t);
                  return (
                    <div
                      key={t.id || t.slug}
                      onClick={() => navigate(`/tournament/${t.id}`)}
                      className="app-card p-6 flex flex-col justify-between gap-5 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all group"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="h-12 w-12 rounded-2xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-sky-500 shrink-0">
                            <Trophy className="h-6 w-6" />
                          </div>
                          <div className="flex flex-col items-end gap-1.5">
                            <Badge className={cn('h-6 px-3 border-none text-[11px] font-black uppercase rounded-full text-white',
                              t.status === 'registration_open' ? 'bg-green-500' :
                              t.status === 'in_progress'       ? 'bg-red-500' :
                              t.status === 'completed'         ? 'bg-slate-500' :
                              'bg-sky-500')}>
                              {t.status?.replace(/_/g, ' ') || 'Open'}
                            </Badge>
                            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                              ID: {String(t.id).slice(-6).toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="text-xl font-black text-foreground uppercase italic leading-tight line-clamp-2 group-hover:text-sky-500 transition-colors">
                            {t.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                            {t.city && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-sky-500" /> {t.city}
                              </span>
                            )}
                            {(t.start_date || t.startDate) && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-sky-500" /> {t.start_date || t.startDate}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5 pt-1">
                          <div className="rounded-xl bg-muted/60 border border-border p-3 text-center min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                              <User className="h-3 w-3 text-sky-500 shrink-0" /> Host
                            </p>
                            <p className="text-xs font-black text-foreground truncate mt-1">
                              {t.organizer || '—'}
                            </p>
                          </div>
                          <div className="rounded-xl bg-muted/60 border border-border p-3 text-center">
                            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                              <Users className="h-3 w-3 text-indigo-500 shrink-0" /> Entries
                            </p>
                            <p className="text-lg font-black text-foreground leading-tight mt-0.5">
                              {t.participantCount}
                            </p>
                          </div>
                          <div className="rounded-xl bg-muted/60 border border-border p-3 text-center">
                            <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                              <Activity className="h-3 w-3 text-amber-500 shrink-0" /> Matches
                            </p>
                            <p className="text-lg font-black text-foreground leading-tight mt-0.5">
                              {t.matchCount}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-3 border-t border-border" onClick={(e) => e.stopPropagation()}>
                        {canManage ? (
                          <>
                            <Button
                              size="icon"
                              variant="outline"
                              aria-label="Delete tournament"
                              onClick={() => handleDelete(t.id)}
                              className="h-10 w-10 rounded-xl border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                            <Button
                              onClick={() => navigate(`/tournament/${t.id}`)}
                              className="flex-1 h-10 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white text-xs font-black uppercase tracking-wider"
                            >
                              Manage <ChevronRight className="ml-1 h-4 w-4" />
                            </Button>
                          </>
                        ) : (
                          <>
                            {t.status === 'registration_open' && t.slug && (
                              <Button
                                onClick={() => navigate(`/register/${t.slug}`)}
                                className="flex-1 h-10 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-black uppercase tracking-wider gap-1.5"
                              >
                                <Users className="h-3.5 w-3.5" /> Register
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              onClick={() => navigate(`/tournament/${t.id}`)}
                              className={cn(
                                'h-10 rounded-xl text-xs font-black uppercase tracking-wider',
                                t.status === 'registration_open' && t.slug ? 'flex-1' : 'w-full'
                              )}
                            >
                              View <ChevronRight className="ml-1 h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="app-card py-24 text-center space-y-3 opacity-80">
                <Trophy className="h-12 w-12 text-muted-foreground/30 mx-auto" />
                <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">No circuits found</p>
              </div>
            )}
          </div>
          </>
        )}
      </main>
    </div>
  );
};

export default Tournaments;
