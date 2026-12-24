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

const Smashed = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const playerFilter = searchParams.get('player');
  
  const [items,   setItems]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query,   setQuery]   = useState('');
  const [tab,     setTab]     = useState<'all' | 'match' | 'tournament'>('all');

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

  const deleteItem = async (id: string, type: 'match' | 'tournament') => {
    if (!confirm(`Delete this ${type}?`)) return;
    try {
      if (type === 'tournament') {
        await TournamentAPI.delete(id);
      } else {
        await MatchAPI.delete(id);
      }
      showSuccess("Protocol Cleared");
      fetchMatches();
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : `Failed to delete ${type}`;
      showError(msg);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6 md:space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 md:space-y-1">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-sky-500 fill-current" />
              <span className="text-[10px] font-black text-sky-600 uppercase tracking-widest">Match Archive</span>
            </div>
            <h1 className="text-4xl font-black text-[#0B1F3A] uppercase italic leading-none">
              {playerFilter ? `${playerFilter}'s History` : "Smashed"}
            </h1>
            {playerFilter && (
              <button onClick={() => navigate('/smashed')} className="text-[9px] font-black text-slate-400 uppercase tracking-widest underline decoration-2">Clear Filter</button>
            )}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-300" />
            <input 
              placeholder="Search archive..." 
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-12 md:h-11 pl-11 bg-white border border-slate-100 rounded-xl font-bold text-xs shadow-sm focus:border-sky-500 outline-none"
            />
          </div>
        </div>

        <div className="flex gap-2">
          {(['all', 'match', 'tournament'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={cn('px-5 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all',
                tab === t ? 'bg-[#0B1F3A] text-white' : 'bg-white text-slate-400 border border-slate-100')}>
              {t === 'all' ? 'All' : t === 'match' ? 'Matches' : 'Tournaments'}
            </button>
          ))}
          <button onClick={fetchMatches} className="ml-auto px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest bg-white text-sky-500 border border-sky-100 hover:bg-sky-50 transition-all">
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
                <motion.div layout key={item.id} className="app-card p-6 space-y-4">
                  <div className="flex justify-between items-start">
                    <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center", item.type === 'tournament' ? "bg-[#0B1F3A] text-sky-400" : "bg-sky-500 text-white")}>
                      {item.type === 'tournament' ? <Trophy className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
                    </div>
                    <button onClick={() => deleteItem(item.id, item.type)} className="p-2 text-slate-200 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-slate-100 text-slate-500 border-none font-black text-[9px] uppercase px-3 h-6">{item.type}</Badge>
                      {item.type === 'match' && (
                        <Badge className={cn(
                          'border-none font-black text-[9px] uppercase px-3 h-6',
                          item.status === 'completed' ? 'bg-slate-700 text-white' :
                          item.status === 'live'      ? 'bg-red-500 text-white' :
                          'bg-sky-100 text-sky-600'
                        )}>
                          {item.status === 'completed' ? '✓ Ended' : item.status === 'live' ? '● Live' : 'Scheduled'}
                        </Badge>
                      )}
                      <span className="text-[9px] font-black text-slate-300 uppercase">ID: {String(item.id).slice(-6).toUpperCase()}</span>
                    </div>
                    <h2 className="text-xl font-black uppercase italic leading-tight text-[#0B1F3A]">{item.name}</h2>
                    {/* Player names for matches */}
                    {item.type === 'match' && item.players && (
                      <p className="text-[11px] font-black text-[#0B1F3A] uppercase">
                        {item.players?.p1?.name || item.players?.sideA?.[0]?.name || 'Side A'}
                        <span className="text-slate-300 mx-1.5 font-bold">vs</span>
                        {item.players?.p2?.name || item.players?.sideB?.[0]?.name || 'Side B'}
                      </p>
                    )}
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2"><MapPin className="h-3 w-3 text-sky-500" /> {item.venue || item.city || item.toss?.venue || item.toss?.city || "—"}</p>
                  </div>
                  <div className="pt-5 border-t border-slate-50 flex justify-between items-center">
                     <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-sky-500 fill-current" />
                        <span className="font-black text-sm text-[#0B1F3A]">
                          {item.type === 'match' ? (() => {
                            const gameScores = item.game_scores || [];
                            if (item.status === 'completed' && gameScores.length > 0) {
                              // Show all game scores e.g. "21-4, 18-21, 21-15"
                              return gameScores.map((g: any) => `${g.scoreA}-${g.scoreB}`).join(', ');
                            }
                            return item.current_score ? `${item.current_score[0]}-${item.current_score[1]}` : "Scheduled";
                          })() : (item.status || 'Active')}
                        </span>
                     </div>
                     <Button 
                       onClick={() => navigate(item.type === 'tournament' ? `/tournament/${item.id}` : `/match/${item.id}`)} 
                       variant="ghost" 
                       className="text-sky-600 font-black text-[10px] uppercase p-0 h-auto gap-1.5 hover:bg-transparent"
                     >
                       VIEW SCORECARD <ChevronRight className="h-4 w-4" />
                     </Button>
                  </div>
                </motion.div>
              )) : (
                <div className="py-24 text-center border-2 border-dashed rounded-[2.5rem] bg-white border-slate-100 opacity-60">
                   <p className="text-[10px] font-black text-slate-400 uppercase italic">No records in this scope</p>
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
                      className="app-card p-6 flex flex-col justify-between gap-5 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all group"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className={cn(
                            'h-11 w-11 rounded-2xl flex items-center justify-center shrink-0',
                            item.type === 'tournament'
                              ? 'bg-[#0B1F3A] text-sky-400'
                              : 'bg-sky-500 text-white'
                          )}>
                            {item.type === 'tournament' ? <Trophy className="h-5 w-5" /> : <Activity className="h-5 w-5" />}
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className={cn(
                              'border-none font-black text-[11px] uppercase px-2.5 h-6',
                              item.status === 'completed' ? 'bg-slate-700 text-white' :
                              item.status === 'live'      ? 'bg-red-500 text-white' :
                              'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                            )}>
                              {item.status === 'completed' ? 'Ended' : item.status === 'live' ? 'Live' : item.status?.replace(/_/g, ' ') || 'Scheduled'}
                            </Badge>
                            <Button
                              size="icon"
                              variant="outline"
                              aria-label={`Delete ${item.type}`}
                              onClick={(e) => { e.stopPropagation(); deleteItem(item.id, item.type); }}
                              className="h-9 w-9 rounded-xl border-red-200 dark:border-red-500/30 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
                              {item.type}
                            </span>
                            <span className="text-[11px] font-bold text-muted-foreground uppercase">
                              ID: {String(item.id).slice(-6).toUpperCase()}
                            </span>
                          </div>
                          <h2 className="text-xl font-black text-foreground uppercase italic leading-tight line-clamp-2 group-hover:text-sky-500 transition-colors">
                            {item.name}
                          </h2>
                          {item.type === 'match' && item.players && (
                            <p className="text-sm font-bold text-foreground uppercase truncate">
                              {p1} <span className="text-muted-foreground font-semibold mx-1">vs</span> {p2}
                            </p>
                          )}
                          <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 pt-0.5">
                            <MapPin className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                            <span className="truncate">{location}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-black text-foreground bg-muted px-3 py-1.5 rounded-xl truncate">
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
                          className="h-9 rounded-xl text-xs font-black uppercase tracking-wider shrink-0"
                        >
                          View <ChevronRight className="ml-1 h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="app-card py-20 text-center">
                <p className="text-xs font-black text-muted-foreground uppercase italic">No records in this scope</p>
              </div>
            )}
          </div>
          </>
        )}
      </main>
    </div>
  );
};

export default Smashed;