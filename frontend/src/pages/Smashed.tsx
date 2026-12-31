import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import { History, Search, RefreshCw, SlidersHorizontal, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MatchAPI, OrganizerAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { cn, safeJsonParse } from '@/lib/utils';
import { MatchHistoryCard } from '@/components/cards/MatchHistoryCard';
import { getMatchUrl } from '@/utils/publicUrl';

const COMPLETED_STATUSES = new Set([
  'completed',
  'verified',
  'walkover',
  'retired',
  'result_pending',
  'disputed',
]);
const PAGE_STEP = 12;

function isViewerWinner(match: any, viewerId: string): boolean | null {
  if (!viewerId || match?.winner !== 1 && match?.winner !== 2) return null;
  const players = match?.players || {};
  const inSide = (list: any[]) =>
    list.some((p) => p && String(p._id || p.id || '') === String(viewerId));
  const sideA = Array.isArray(players.sideA) ? players.sideA : players.p1 ? [players.p1] : [];
  const sideB = Array.isArray(players.sideB) ? players.sideB : players.p2 ? [players.p2] : [];
  const onA = inSide(sideA);
  const onB = inSide(sideB);
  if (!onA && !onB) return null;
  return (match.winner === 1 && onA) || (match.winner === 2 && onB);
}

const Smashed = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const playerFilter = searchParams.get('player');

  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [resultTab, setResultTab] = useState<'all' | 'won' | 'lost'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [matchTypeFilter, setMatchTypeFilter] = useState<'all' | 'singles' | 'doubles' | 'mixed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'friendly' | 'competitive'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'individual' | 'tournament'>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  const me = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
  const currentUserId = String(me?._id || me?.id || '');
  const isPersonalMode = !playerFilter && Boolean(currentUserId);

  const fetchMatches = useCallback(async () => {
    setLoading(true);
    try {
      // Personal Match History strictly queries matches the user actually PARTICIPATED in.
      const list = isPersonalMode
        ? (await OrganizerAPI.getMyMatches('participating', 'all')).matches || []
        : await MatchAPI.getAll();

      const completed = (Array.isArray(list) ? list : [])
        .map((m: any) => ({ ...m, id: m._id || m.id }))
        .filter((m: any) => COMPLETED_STATUSES.has(String(m.status || '').toLowerCase()))
        .sort(
          (a: any, b: any) =>
            new Date(b.completedAt || b.updatedAt || b.createdAt || 0).getTime() -
            new Date(a.completedAt || a.updatedAt || a.createdAt || 0).getTime()
        );

      setMatches(completed);
      setVisibleCount(PAGE_STEP);
    } catch {
      showError('Unable to load match history.');
    } finally {
      setLoading(false);
    }
  }, [isPersonalMode]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  // Personal summary calculated ONLY from authoritative eligible completed matches
  const summary = useMemo(() => {
    if (!isPersonalMode) return null;
    let played = 0;
    let won = 0;
    let lost = 0;
    for (const m of matches) {
      if (!['completed', 'verified', 'walkover', 'retired'].includes(String(m.status || '').toLowerCase())) {
        continue;
      }
      const outcome = isViewerWinner(m, currentUserId);
      if (outcome === null) continue;
      played++;
      if (outcome) won++;
      else lost++;
    }
    const winPct = played > 0 ? Math.round((won / played) * 100) : 0;
    return { played, won, lost, winPct };
  }, [matches, isPersonalMode, currentUserId]);

  const filteredMatches = useMemo(() => {
    let result = matches;

    if (playerFilter) {
      const f = playerFilter.toLowerCase();
      result = result.filter((m) =>
        JSON.stringify(m.players || {}).toLowerCase().includes(f) ||
        String(m.name || '').toLowerCase().includes(f)
      );
    }

    if (isPersonalMode && resultTab !== 'all') {
      result = result.filter((m) => {
        const outcome = isViewerWinner(m, currentUserId);
        if (outcome === null) return false;
        return resultTab === 'won' ? outcome : !outcome;
      });
    }

    if (matchTypeFilter !== 'all') {
      result = result.filter((m) => (m.match_type || 'singles') === matchTypeFilter);
    }
    if (categoryFilter !== 'all') {
      result = result.filter((m) => (m.category || 'friendly') === categoryFilter);
    }
    if (sourceFilter === 'tournament') {
      result = result.filter((m) => Boolean(m.tournamentId));
    } else if (sourceFilter === 'individual') {
      result = result.filter((m) => !m.tournamentId);
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (m) =>
          String(m.name || '').toLowerCase().includes(q) ||
          String(m.venue || '').toLowerCase().includes(q) ||
          String(m.city || '').toLowerCase().includes(q) ||
          JSON.stringify(m.players || {}).toLowerCase().includes(q)
      );
    }
    return result;
  }, [matches, playerFilter, isPersonalMode, resultTab, currentUserId, matchTypeFilter, categoryFilter, sourceFilter, query]);

  const hasSecondaryFilters =
    matchTypeFilter !== 'all' || categoryFilter !== 'all' || sourceFilter !== 'all';

  const handleShareMatch = async (m: any) => {
    const url = getMatchUrl(m.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: m.name || 'SmashLive Match Result', url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showSuccess('Match result link copied!');
    } catch {
      showError('Could not copy link.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-5">
        {/* 1. Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                {isPersonalMode ? 'Personal Results' : 'Match Archive'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight leading-none">
              {playerFilter ? `${playerFilter}'s Match History` : 'Match History'}
            </h1>
            {playerFilter && (
              <button
                onClick={() => navigate('/smashed')}
                className="text-xs font-medium text-muted-foreground hover:text-foreground underline"
              >
                Back to my history
              </button>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchMatches}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>

        {/* 2. Compact Personal Performance Summary (all-time eligible completed matches) */}
        {summary && (
          <section className="space-y-1.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Matches Played', val: summary.played, cls: 'text-foreground' },
                { label: 'Won', val: summary.won, cls: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Lost', val: summary.lost, cls: 'text-rose-600 dark:text-rose-400' },
                { label: 'Win Rate', val: `${summary.winPct}%`, cls: 'text-sky-600 dark:text-sky-400' },
              ].map((stat) => (
                <div key={stat.label} className="app-card px-4 py-3 flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">{stat.label}</span>
                  <span className={cn('text-xl font-bold font-mono tabular-nums', stat.cls)}>{stat.val}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground px-0.5">
              All-time eligible completed matches you participated in (organized-only, cancelled, and pending matches excluded).
            </p>
          </section>
        )}

        {/* 3. Search & Compact Filters */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            {isPersonalMode && (
              <div className="flex items-center gap-1.5 shrink-0">
                {(['all', 'won', 'lost'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setResultTab(t)}
                    className={cn(
                      'px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap',
                      resultTab === t
                        ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                        : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {t === 'all' ? 'All Matches' : t === 'won' ? 'Won' : 'Lost'}
                  </button>
                ))}
              </div>
            )}

            <div className="relative flex-1 sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <input
                placeholder="Search opponent, tournament or venue..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 bg-card border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:border-sky-500 outline-none"
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFilters((s) => !s)}
              className={cn(
                'h-9 rounded-xl text-xs font-semibold gap-1.5 shrink-0',
                hasSecondaryFilters && 'border-sky-500 text-sky-600 dark:text-sky-400'
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters{hasSecondaryFilters ? ' •' : ''}
            </Button>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl border border-border bg-card">
              <Select value={matchTypeFilter} onValueChange={(v: any) => setMatchTypeFilter(v)}>
                <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue placeholder="Format" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Formats</SelectItem>
                  <SelectItem value="singles">Singles</SelectItem>
                  <SelectItem value="doubles">Doubles</SelectItem>
                  <SelectItem value="mixed">Mixed Doubles</SelectItem>
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={(v: any) => setCategoryFilter(v)}>
                <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue placeholder="Classification" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Friendly &amp; Competitive</SelectItem>
                  <SelectItem value="friendly">Friendly Only</SelectItem>
                  <SelectItem value="competitive">Competitive Only</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sourceFilter} onValueChange={(v: any) => setSourceFilter(v)}>
                <SelectTrigger className="h-9 text-xs rounded-lg"><SelectValue placeholder="Source" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Individual &amp; Tournament</SelectItem>
                  <SelectItem value="individual">Individual Matches</SelectItem>
                  <SelectItem value="tournament">Tournament Matches</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </section>

        {/* 4. Completed Match Result Cards */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="app-card h-60 animate-pulse bg-muted/40" />
            ))}
          </div>
        ) : filteredMatches.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {filteredMatches.slice(0, visibleCount).map((m) => (
                <MatchHistoryCard
                  key={m.id}
                  match={m}
                  viewerUserId={isPersonalMode ? currentUserId : undefined}
                  onView={() => navigate(`/match/${m.id}`)}
                  onShare={() => handleShareMatch(m)}
                />
              ))}
            </div>

            {/* 5. Load More Pagination */}
            {filteredMatches.length > visibleCount && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={() => setVisibleCount((n) => n + PAGE_STEP)}
                  className="h-10 px-6 rounded-xl text-xs font-semibold"
                >
                  Load More ({filteredMatches.length - visibleCount} remaining)
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="app-card py-16 text-center space-y-2">
            <Trophy className="h-8 w-8 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-medium text-foreground">No completed matches found</p>
            <p className="text-xs text-muted-foreground">
              {hasSecondaryFilters || query.trim() || resultTab !== 'all'
                ? 'Try clearing your search or filters.'
                : 'Completed matches you participate in will appear here.'}
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

export default Smashed;
