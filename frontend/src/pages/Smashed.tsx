import React, { useState, useEffect, useMemo } from 'react';
import Navbar from '@/components/layout/Navbar';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Trash2, ChevronRight, Zap, Activity, Loader2, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MatchAPI, TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const Smashed = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const playerFilter = searchParams.get('player');
  
  const [items,   setItems]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query,   setQuery]   = useState('');
  const [tab,     setTab]     = useState<'all' | 'match' | 'tournament'>('all');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; type: 'match' | 'tournament' } | null>(null);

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
        .map(id => unified.find((a: any) => a.id === id))
        .filter(Boolean);
      setItems(unique.sort((a: any, b: any) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      ));
    } finally {
      setLoading(false);
    }
  };

  // Re-fetch every time this page is navigated to
  useEffect(() => { fetchMatches(); }, []);

  const filteredItems = useMemo(() => {
    let result = items;

    // Tab filter
    if (tab !== 'all') result = result.filter(item => item.type === tab);

    if (playerFilter) {
      const filter = playerFilter.toLowerCase();
      result = result.filter(item => {
        const pStr = JSON.stringify(item.players || {}).toLowerCase();
        return pStr.includes(filter) || (item.name && item.name.toLowerCase().includes(filter));
      });
    }

    if (query) {
      const q = query.toLowerCase();
      result = result.filter(item =>
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.city && item.city.toLowerCase().includes(q))
      );
    }

    return result;
  }, [items, playerFilter, query, tab]);

  const deleteItem = (id: string, type: 'match' | 'tournament') => {
    setDeleteTarget({ id, type });
  };

  const confirmDeleteItem = async (id: string, type: 'match' | 'tournament') => {
    try {
      if (type === 'tournament') {
        await TournamentAPI.delete(id);
      } else {
        await MatchAPI.delete(id);
      }
      showSuccess('Deleted successfully');
      fetchMatches();
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : `Failed to delete ${type}`;
      showError(msg);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Match Archive</span>
            </div>
            <h1 className="text-3xl font-bold text-foreground tracking-tight leading-none">
              {playerFilter ? `${playerFilter}'s History` : "Smashed"}
            </h1>
            {playerFilter && (
              <button onClick={() => navigate('/smashed')} className="text-xs font-medium text-muted-foreground hover:text-foreground underline">Clear filter</button>
            )}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input 
              placeholder="Search archive..." 
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-11 pl-10 pr-4 bg-card border border-border rounded-xl font-medium text-sm text-foreground placeholder:text-muted-foreground focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition-all"
            />
          </div>
        </div>

        <div className="flex gap-2">
          {(['all', 'match', 'tournament'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={cn('px-4 py-2 rounded-xl text-xs font-semibold transition-colors',
                tab === t ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white' : 'bg-card text-muted-foreground border border-border hover:text-foreground')}>
              {t === 'all' ? 'All' : t === 'match' ? 'Matches' : 'Tournaments'}
            </button>
          ))}
          <button onClick={fetchMatches} className="ml-auto px-4 py-2 rounded-xl text-xs font-semibold bg-card text-sky-600 dark:text-sky-400 border border-border hover:bg-muted/50 transition-colors">
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-sky-500" /></div>
        ) : (
          <>
          {/* Mobile archive cards */}
          <div className="space-y-4 md:hidden">
            <AnimatePresence mode="popLayout">
              {filteredItems.length > 0 ? filteredItems.map((item) => (
                <motion.div layout key={item.id} className="app-card p-5 space-y-4">
                  <div className="flex justify-between items-start">
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center", item.type === 'tournament' ? "bg-[#0B1F3A] text-sky-400" : "bg-sky-500 text-white")}>
                      {item.type === 'tournament' ? <Trophy className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
                    </div>
                    <button onClick={() => deleteItem(item.id, item.type)} aria-label={`Delete ${item.type}`} className="p-2 text-muted-foreground/60 hover:text-red-500 transition-colors"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className="bg-muted text-muted-foreground border-none font-medium text-xs capitalize px-2.5 h-6">{item.type}</Badge>
                      {item.type === 'match' && (
                        <Badge className={cn(
                          'border-none font-medium text-xs px-2.5 h-6',
                          item.status === 'completed' ? 'bg-slate-700 text-white' :
                          item.status === 'live'      ? 'bg-red-500 text-white' :
                          'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        )}>
                          {item.status === 'completed' ? 'Ended' : item.status === 'live' ? 'Live' : 'Scheduled'}
                        </Badge>
                      )}
                      <span className="text-xs font-mono text-muted-foreground">#{String(item.id).slice(-6).toUpperCase()}</span>
                    </div>
                    <h2 className="text-lg font-bold leading-tight text-foreground">{item.name}</h2>
                    {item.type === 'match' && item.players && (
                      <p className="text-sm font-medium text-foreground">
                        {item.players?.p1?.name || item.players?.sideA?.[0]?.name || 'Side A'}
                        <span className="text-muted-foreground mx-1.5 font-normal">vs</span>
                        {item.players?.p2?.name || item.players?.sideB?.[0]?.name || 'Side B'}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-sky-500" /> {item.venue || item.city || item.toss?.venue || item.toss?.city || "—"}</p>
                  </div>
                  <div className="pt-4 border-t border-border flex justify-between items-center">
                     <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-sky-500" />
                        <span className="font-semibold font-mono text-sm text-foreground tabular-nums">
                          {item.type === 'match' ? (() => {
                            const gameScores = item.game_scores || [];
                            if (item.status === 'completed' && gameScores.length > 0) {
                              return gameScores.map((g: any) => `${g.scoreA}-${g.scoreB}`).join(', ');
                            }
                            return item.current_score ? `${item.current_score[0]}-${item.current_score[1]}` : "Scheduled";
                          })() : (item.status?.replace(/_/g, ' ') || 'Active')}
                        </span>
                     </div>
                     <Button 
                       onClick={() => navigate(item.type === 'tournament' ? `/tournament/${item.id}` : `/match/${item.id}`)} 
                       variant="ghost" 
                       className="text-sky-600 dark:text-sky-400 font-semibold text-xs p-0 h-auto gap-1 hover:bg-transparent"
                     >
                       View scorecard <ChevronRight className="h-4 w-4" />
                     </Button>
                  </div>
                </motion.div>
              )) : (
                <div className="py-16 text-center border border-dashed rounded-2xl bg-card border-border">
                   <p className="text-sm text-muted-foreground">No records in this scope</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop archive card grid */}
          <div className="hidden md:block">
            {filteredItems.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5">
                {filteredItems.map((item) => {
                  const gameScores = item.game_scores || [];
                  const scoreText = item.type === 'match'
                    ? (item.status === 'completed' && gameScores.length > 0
                        ? gameScores.map((g: any) => `${g.scoreA}-${g.scoreB}`).join(', ')
                        : item.current_score ? `${item.current_score[0]}-${item.current_score[1]}` : 'Scheduled')
                    : (item.status?.replace(/_/g, ' ') || 'Active');
                  const p1 = item.players?.p1?.name || item.players?.sideA?.[0]?.name || 'Side A';
                  const p2 = item.players?.p2?.name || item.players?.sideB?.[0]?.name || 'Side B';
                  const location = item.venue || item.city || item.toss?.venue || item.toss?.city || '—';

                  return (
                    <div
                      key={item.id}
                      onClick={() => navigate(item.type === 'tournament' ? `/tournament/${item.id}` : `/match/${item.id}`)}
                      className="app-card p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-sky-500/50 hover:shadow-sm transition-all group"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className={cn(
                            'h-10 w-10 rounded-xl flex items-center justify-center shrink-0',
                            item.type === 'tournament'
                              ? 'bg-[#0B1F3A] text-sky-400'
                              : 'bg-sky-500 text-white'
                          )}>
                            {item.type === 'tournament' ? <Trophy className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className={cn(
                              'border-none font-medium text-xs capitalize px-2.5 h-6',
                              item.status === 'completed' ? 'bg-slate-700 text-white' :
                              item.status === 'live'      ? 'bg-red-500 text-white' :
                              'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            )}>
                              {item.status === 'completed' ? 'Ended' : item.status === 'live' ? 'Live' : item.status?.replace(/_/g, ' ') || 'Scheduled'}
                            </Badge>
                            <Button
                              size="icon"
                              variant="outline"
                              aria-label={`Delete ${item.type}`}
                              onClick={(e) => { e.stopPropagation(); deleteItem(item.id, item.type); }}
                              className="h-8 w-8 rounded-lg border-red-500/30 text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold capitalize text-sky-600 dark:text-sky-400">
                              {item.type}
                            </span>
                            <span className="text-xs font-mono text-muted-foreground">
                              #{String(item.id).slice(-6).toUpperCase()}
                            </span>
                          </div>
                          <h2 className="text-base font-bold text-foreground leading-snug line-clamp-2 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                            {item.name}
                          </h2>
                          {item.type === 'match' && item.players && (
                            <p className="text-sm font-medium text-foreground truncate">
                              {p1} <span className="text-muted-foreground font-normal mx-1">vs</span> {p2}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5 pt-0.5">
                            <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            <span className="truncate">{location}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-foreground bg-muted px-3 py-1 rounded-lg truncate tabular-nums">
                          <Zap className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                          <span className="truncate">{scoreText}</span>
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(item.type === 'tournament' ? `/tournament/${item.id}` : `/match/${item.id}`);
                          }}
                          className="h-8 rounded-lg text-xs font-semibold shrink-0"
                        >
                          View <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="app-card py-16 text-center">
                <p className="text-sm text-muted-foreground">No records in this scope</p>
              </div>
            )}
          </div>
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={`Delete ${deleteTarget?.type || 'item'}?`}
        description="This permanently removes the record. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteTarget) return confirmDeleteItem(deleteTarget.id, deleteTarget.type);
        }}
      />
    </div>
  );
};

export default Smashed;