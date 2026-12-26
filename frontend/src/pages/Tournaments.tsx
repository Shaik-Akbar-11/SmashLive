import React, { useState, useMemo, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Trophy, Search, Plus, AlertCircle, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { cn, safeJsonParse } from '@/lib/utils';
import { TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { TournamentCardSkeleton } from '@/components/ui/skeleton-cards';
import { TournamentCard, TournamentCardData } from '@/components/cards/TournamentCard';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const STATUS_TABS = [
  { id: 'All', label: 'All' },
  { id: 'registration_open', label: 'Open' },
  { id: 'draw_generated', label: 'Upcoming' },
  { id: 'in_progress', label: 'Ongoing' },
  { id: 'registration_closed', label: 'Closed' },
  { id: 'completed', label: 'Completed' },
] as const;

const Tournaments = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'All';
  const validStatuses = new Set<string>(STATUS_TABS.map((t) => t.id));
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<string>(
    validStatuses.has(initialStatus) ? initialStatus : 'All'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'date' | 'popular'>('newest');
  const [tourneys, setTourneys] = useState<TournamentCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const profile = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
  const currentUserId = profile?._id || '';

  const loadTourneys = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await TournamentAPI.getAll();
      const enriched: TournamentCardData[] = (Array.isArray(data) ? data : []).map((t: any) => ({
        ...t,
        id: t._id || t.id,
        participantCount: t.participantCount ?? 0,
        matchCount: t.matchCount ?? 0,
        completedMatchCount: t.completedMatchCount ?? 0,
        liveMatchCount: t.liveMatchCount ?? 0,
        organizer: t.organizer || 'Organizer',
      }));
      setTourneys(enriched);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load tournaments right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTourneys();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await TournamentAPI.delete(id);
      showSuccess('Tournament Removed');
      loadTourneys();
    } catch (err: any) {
      showError(err?.message || 'Removal failed.');
    }
  };

  const isCreatorOf = (t: any) =>
    !!currentUserId && !!t.creatorId && String(t.creatorId) === String(currentUserId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tourneys.filter((t) => {
      const matchesSearch =
        !q ||
        (t.name || '').toLowerCase().includes(q) ||
        (t.city || '').toLowerCase().includes(q) ||
        (t.venue || '').toLowerCase().includes(q) ||
        (t.organizer || '').toLowerCase().includes(q);
      const matchesTab = activeTab === 'All' || (t.status || '') === activeTab;
      const matchesCat = categoryFilter === 'all' || (t.category || 'singles') === categoryFilter;
      const matchesFmt = formatFilter === 'all' || (t.format || 'knockout') === formatFilter;
      return matchesSearch && matchesTab && matchesCat && matchesFmt;
    });

    if (sortBy === 'popular') {
      return [...list].sort((a, b) => (b.participantCount ?? 0) - (a.participantCount ?? 0));
    }
    if (sortBy === 'date') {
      return [...list].sort((a, b) => {
        const da = a.start_date || a.startDate || '9999-12-31';
        const db = b.start_date || b.startDate || '9999-12-31';
        return da.localeCompare(db);
      });
    }
    return list;
  }, [query, tourneys, activeTab, categoryFilter, formatFilter, sortBy]);

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground leading-tight">
                Tournaments
              </h1>
              <p className="text-sm font-medium text-muted-foreground">
                Discover badminton circuits, check draws, and register directly.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 md:w-auto">
              <div className="relative md:w-96">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <input
                  placeholder="Search tournament, city, venue..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full h-11 pl-11 pr-4 bg-card border border-input rounded-xl font-medium text-sm text-foreground placeholder:text-muted-foreground focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition-colors"
                  aria-label="Search tournaments"
                />
              </div>
              <Button
                onClick={() => navigate('/tournaments/create')}
                className="h-11 w-full sm:w-auto md:px-5 bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white rounded-xl font-semibold text-sm gap-2 shrink-0"
              >
                <Plus className="h-4 w-4" /> New Tournament
              </Button>
            </div>
          </div>

          {/* Filter & sort bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap border',
                    activeTab === tab.id
                      ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white border-transparent'
                      : 'bg-card text-muted-foreground border-border hover:border-sky-500/50 hover:text-foreground'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="h-9 px-3 rounded-xl border border-border bg-card text-foreground text-xs font-bold outline-none focus:border-sky-500"
              >
                <option value="all">All Categories</option>
                <option value="singles">Singles</option>
                <option value="doubles">Doubles</option>
              </select>
              <select
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
                aria-label="Filter by format"
                className="h-9 px-3 rounded-xl border border-border bg-card text-foreground text-xs font-bold outline-none focus:border-sky-500"
              >
                <option value="all">All Formats</option>
                <option value="knockout">Knockout</option>
                <option value="round_robin">Round Robin</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'date' | 'popular')}
                aria-label="Sort tournaments"
                className="h-9 px-3 rounded-xl border border-border bg-card text-foreground text-xs font-bold outline-none focus:border-sky-500"
              >
                <option value="newest">Newest</option>
                <option value="date">Start Date</option>
                <option value="popular">Most Entries</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <TournamentCardSkeleton key={i} />
            ))}
          </div>
        ) : loadError ? (
          <div className="app-card py-20 px-6 text-center space-y-4">
            <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-black text-foreground uppercase italic">
                Could Not Load Tournaments
              </p>
              <p className="text-xs font-medium text-muted-foreground">{loadError}</p>
            </div>
            <Button
              onClick={loadTourneys}
              className="h-10 px-5 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-black uppercase tracking-wider gap-2"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
            {filtered.map((t) => (
              <TournamentCard
                key={t.id || t.slug}
                tournament={t}
                canManage={isCreatorOf(t)}
                onView={() => navigate(`/tournament/${t.id}`)}
                onRegister={t.slug ? () => navigate(`/register/${t.slug}`) : undefined}
                onDelete={() => setDeleteTargetId(t.id)}
              />
            ))}
          </div>
        ) : (
          <div className="app-card py-20 text-center space-y-4 border border-dashed border-border">
            <Trophy className="h-10 w-10 text-muted-foreground/40 mx-auto" />
            <div className="space-y-1">
              <p className="text-base font-semibold text-foreground">No tournaments found</p>
              <p className="text-sm text-muted-foreground">
                Try adjusting your search or filters, or create a new tournament.
              </p>
            </div>
            <Button
              onClick={() => navigate('/tournaments/create')}
              className="h-10 px-5 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold gap-2"
            >
              <Plus className="h-4 w-4" /> New Tournament
            </Button>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => { if (!open) setDeleteTargetId(null); }}
        title="Delete Tournament?"
        description="This permanently removes the tournament and its registration roster. This action cannot be undone."
        confirmLabel="Delete Tournament"
        destructive
        onConfirm={() => {
          if (deleteTargetId) return handleDelete(deleteTargetId);
        }}
      />
    </div>
  );
};

export default Tournaments;
