import React, { useState, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Search, User, ChevronRight, Loader2, Flame, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { UserAPI } from '@/services/api';
import { motion, AnimatePresence } from 'framer-motion';

const Players = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [players, setPlayers] = useState<any[]>([]);
  const [filtered, setFiltered] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    UserAPI.getAll()
      .then(data => { setPlayers(data); setFiltered(data); })
      .catch(() => { setPlayers([]); setFiltered([]); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const q = query.toLowerCase().trim();
    if (!q) { setFiltered(players); return; }
    setFiltered(players.filter(p =>
      p.name?.toLowerCase().includes(q) ||
      p.smashId?.toLowerCase().includes(q) ||
      p.state?.toLowerCase().includes(q) ||
      p.district?.toLowerCase().includes(q)
    ));
  }, [query, players]);

  return (
    <div className="min-h-screen bg-slate-50 pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          {/* Header */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-sky-500" />
              <span className="text-[10px] font-black text-sky-600 uppercase tracking-[0.4em]">Athlete Directory</span>
            </div>
            <h1 className="text-4xl font-black text-[#0B1F3A] uppercase italic leading-none">Players</h1>
          </div>

          {/* Search */}
          <div className="relative w-full md:w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
            <input
              placeholder="Search name, Smash ID, state..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="w-full h-14 md:h-12 pl-11 pr-4 bg-white border-[1.5px] border-slate-300 dark:border-slate-600 rounded-2xl md:rounded-xl font-semibold text-sm placeholder:text-slate-500 shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-500/20 outline-none transition-all"
            />
          </div>
        </div>

        {/* Stats bar */}
        <div className="app-card p-4 flex items-center justify-between">
          <div className="text-center flex-1">
            <p className="text-2xl font-black text-[#0B1F3A]">{players.length}</p>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Athletes</p>
          </div>
          <div className="h-8 w-px bg-slate-100" />
          <div className="text-center flex-1">
            <p className="text-2xl font-black text-sky-600">
              {players.filter(p => p.matchesPlayed > 0).length}
            </p>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Active</p>
          </div>
          <div className="h-8 w-px bg-slate-100" />
          <div className="text-center flex-1">
            <p className="text-2xl font-black text-amber-500">
              {[...new Set(players.map(p => p.state).filter(Boolean))].length}
            </p>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">States</p>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-8 w-8 text-sky-500 animate-spin" />
          </div>
        ) : (
          <>
          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            <AnimatePresence mode="popLayout">
              {filtered.length > 0 ? filtered.map((p, idx) => (
                <motion.div
                  key={p._id || idx}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  onClick={() => navigate(`/player/${p._id || p.mobile}`)}
                  className="app-card p-4 flex items-center gap-4 cursor-pointer active-press group"
                >
                  <div className="h-12 w-12 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-black text-sm uppercase shrink-0 group-hover:bg-sky-500 group-hover:text-white transition-colors">
                    {p.name?.[0] || '?'}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-black text-[#0B1F3A] uppercase italic text-sm leading-tight truncate group-hover:text-sky-600 transition-colors">
                      {p.name}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      {p.smashId && (
                        <span className="text-[8px] font-black text-sky-500 uppercase tracking-widest bg-sky-50 px-2 py-0.5 rounded-full">
                          {p.smashId}
                        </span>
                      )}
                      {p.state && (
                        <span className="text-[8px] font-bold text-slate-400 uppercase">{p.state}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {p.rankingPoints > 0 && (
                      <div className="text-right">
                        <p className="text-xs font-black text-[#0B1F3A]">{p.rankingPoints}</p>
                        <p className="text-[8px] font-black text-slate-400 uppercase">pts</p>
                      </div>
                    )}
                    {p.currentStreak > 1 && (
                      <div className="flex items-center gap-0.5 text-orange-500">
                        <Flame className="h-3 w-3" />
                        <span className="text-[10px] font-black">{p.currentStreak}</span>
                      </div>
                    )}
                    {p.matchesPlayed > 0 && (
                      <div className="text-right">
                        <p className="text-xs font-black text-slate-500">{p.matchesPlayed}</p>
                        <p className="text-[8px] font-black text-slate-400 uppercase">played</p>
                      </div>
                    )}
                    <ChevronRight className="h-4 w-4 text-slate-200 group-hover:text-sky-500 transition-colors" />
                  </div>
                </motion.div>
              )) : (
                <div className="py-20 text-center border-2 border-dashed border-slate-100 rounded-3xl bg-white">
                  <Zap className="h-8 w-8 text-slate-200 mx-auto mb-3" />
                  <p className="text-[10px] font-black text-slate-400 uppercase italic">No players found</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop directory table */}
          <div className="hidden md:block app-card overflow-hidden">
            {filtered.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/40">
                      <th className="py-3.5 px-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Athlete</th>
                      <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Smash ID</th>
                      <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Location</th>
                      <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-center">Played</th>
                      <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-center">Streak</th>
                      <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-right">Points</th>
                      <th className="py-3.5 px-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filtered.map((p, idx) => (
                      <tr
                        key={p._id || idx}
                        onClick={() => navigate(`/player/${p._id || p.mobile}`)}
                        className="hover:bg-muted/50 cursor-pointer transition-colors group"
                      >
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-black text-xs uppercase shrink-0 group-hover:bg-sky-500 group-hover:text-white transition-colors">
                              {p.name?.[0] || '?'}
                            </div>
                            <span className="font-black text-xs text-foreground uppercase italic group-hover:text-sky-500 transition-colors">
                              {p.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] font-bold text-sky-500">{p.smashId || '—'}</td>
                        <td className="py-3.5 px-4 text-xs font-medium text-muted-foreground">
                          {p.district ? `${p.district}, ` : ''}{p.state || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-center text-xs font-bold text-foreground">{p.matchesPlayed || 0}</td>
                        <td className="py-3.5 px-4 text-center">
                          {p.currentStreak > 1 ? (
                            <span className="inline-flex items-center gap-1 text-xs font-black text-orange-500">
                              <Flame className="h-3.5 w-3.5" />{p.currentStreak}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground/60">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-foreground">{p.rankingPoints || 0}</td>
                        <td className="py-3.5 px-6 text-right">
                          <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 inline-block" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-20 text-center">
                <Zap className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-xs font-black text-muted-foreground uppercase italic">No players found</p>
              </div>
            )}
          </div>
          </>
        )}
      </main>
    </div>
  );
};

export default Players;
