import React, { useState, useEffect, useMemo } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Trophy, Zap, MapPin, Search, ChevronRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MatchAPI, TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { cn, safeJsonParse } from '@/lib/utils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MatchHistoryCard } from '@/components/cards/MatchHistoryCard';
import { canDeleteMatchUi, getMatchUrl } from '@/utils/publicUrl';

const Smashed = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const playerFilter = searchParams.get('player');

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'match' | 'tournament'>('all');
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    type: 'match';
    players?: any;
    scheduledAt?: string | null;
  } | null>(null);

  const currentUserId = safeJsonParse<any>(localStorage.getItem('userProfile'), {})?._id || '';

  const fetchMatches = async () => {
    setLoading(true);
    try {
      const [tourneys, matches] = await Promise.all([
        TournamentAPI.getAll(),
        MatchAPI.getAll(),
      ]);
      const unified = [
        ...tourneys.map((t: any) => ({ ...t, id: t._id || t.id, type: 'tournament' })),
        ...matches.map((m: any) => ({ ...m, id: m._id || m.id, type: 'match' })),
      ];
      const unique = Array.from(new Set(unified.map((a: any) => a.id)))
        .map((id) => unified.find((a: any) => a.id === id))
        .filter(Boolean);
      setItems(
        unique.sort(
          (a: any, b: any) =>
            new Date(b.completedAt || b.updatedAt || b.createdAt || 0).getTime() -
            new Date(a.completedAt || a.updatedAt || a.createdAt || 0).getTime()
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches();
  }, []);

  const filteredItems = useMemo(() => {
    let result = items;
    if (tab !== 'all') result = result.filter((item) => item.type === tab);
    if (playerFilter) {
      const filter = playerFilter.toLowerCase();
      result = result.filter((item) => {
        const pStr = JSON.stringify(item.players || {}).toLowerCase();
        return pStr.includes(filter) || (item.name && item.name.toLowerCase().includes(filter));
      });
    }
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (item) =>
          (item.name && item.name.toLowerCase().includes(q)) ||
          (item.city && item.city.toLowerCase().includes(q)) ||
          JSON.stringify(item.players || {}).toLowerCase().includes(q)
      );
    }
    return result;
  }, [items, playerFilter, query, tab]);

  const confirmDeleteMatch = async (id: string) => {
    try {
      await MatchAPI.delete(id);
      showSuccess('Match deleted.');
      fetchMatches();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Unable to delete match.';
      showError(msg);
      fetchMatches();
    }
  };

  const handleShareMatch = async (m: any) => {
    const url = getMatchUrl(m.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: m.name || 'SmashLive Match', url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showSuccess('Match link copied!');
    } catch {
      showError('Could not copy link.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Match Archive</span>
            </div>
            <h1 className="text-3xl font-bold text-foreground tracking-tight leading-none">
              {playerFilter ? `${playerFilter}'s History` : 'Match History'}
            </h1>
            {playerFilter && (
              <button
                onClick={() => navigate('/smashed')}
                className="text-xs font-medium text-muted-foreground hover:text-foreground underline"
              >
                Clear filter
              </button>
            )}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input
              placeholder="Search match, player or city..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-10 pr-4 bg-card border border-border rounded-xl font-medium text-sm text-foreground placeholder:text-muted-foreground focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition-all"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'match', 'tournament'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-semibold transition-colors',
                tab === t
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                  : 'bg-card text-muted-foreground border border-border hover:text-foreground'
              )}
            >
              {t === 'all' ? 'All' : t === 'match' ? 'Matches' : 'Tournaments'}
            </button>
          ))}
          <button
            onClick={fetchMatches}
            className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-card text-sky-600 dark:text-sky-400 border border-border hover:bg-muted/50 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="app-grid-cards">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="app-card h-56 animate-pulse bg-muted/40" />
            ))}
          </div>
        ) : filteredItems.length > 0 ? (
          <div className="app-grid-cards">
            {filteredItems.map((item) => {
              if (item.type === 'match') {
                const allowDelete = canDeleteMatchUi(item, currentUserId);
                return (
                  <MatchHistoryCard
                    key={item.id}
                    match={item}
                    onView={() => navigate(`/match/${item.id}`)}
                    onShare={() => handleShareMatch(item)}
                    canDelete={allowDelete}
                    onDelete={
                      allowDelete
                        ? () =>
                            setDeleteTarget({
                              id: item.id,
                              name: item.name || 'Draft match',
                              type: 'match',
                              players: item.players,
                              scheduledAt: item.scheduledAt,
                            })
                        : undefined
                    }
                  />
                );
              }

              return (
                <article
                  key={item.id}
                  onClick={() => navigate(`/tournament/${item.id}`)}
                  className="app-card p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all h-full group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-10 w-10 rounded-xl bg-[#0B1F3A] text-sky-400 flex items-center justify-center shrink-0">
                        <Trophy className="h-5 w-5" />
                      </div>
                      <Badge className="border-none bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-semibold capitalize px-2.5 h-6">
                        {item.status?.replace(/_/g, ' ') || 'Tournament'}
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Tournament</span>
                      <h2 className="text-base font-bold text-foreground leading-snug line-clamp-2 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        {item.name}
                      </h2>
                      {(item.venue || item.city) && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                          <span className="truncate">{[item.venue, item.city].filter(Boolean).join(', ')}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end pt-3 border-t border-border">
                    <Button
                      size="sm"
                      className="w-full h-9 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold"
                    >
                      View Tournament <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="app-card py-16 text-center">
            <p className="text-sm text-muted-foreground">No records found in this view.</p>
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete uncommitted match?"
        description={(() => {
          if (!deleteTarget) return 'Only eligible draft or uncommitted scheduled matches may be deleted.';
          const p1 = deleteTarget.players?.p1?.name || deleteTarget.players?.sideA?.[0]?.name || 'Side A';
          const p2 = deleteTarget.players?.p2?.name || deleteTarget.players?.sideB?.[0]?.name || 'Side B';
          const when = deleteTarget.scheduledAt ? ` · Scheduled ${new Date(deleteTarget.scheduledAt).toLocaleString()}` : '';
          return `This permanently removes "${deleteTarget.name || 'this match'}" (${p1} vs ${p2}${when}) and any pending invitations. Completed, live, and tournament matches cannot be deleted.`;
        })()}
        confirmLabel="Delete Match"
        destructive
        onConfirm={() => {
          if (deleteTarget) return confirmDeleteMatch(deleteTarget.id);
        }}
      />
    </div>
  );
};

export default Smashed;
