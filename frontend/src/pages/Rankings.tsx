import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Search, Loader2, Trophy, Zap, ChevronRight, Flame } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { UserAPI } from '@/services/api';
import { cn } from '@/lib/utils';
import { useSocketEvent } from '@/hooks/use-socket';
import { PlayerCardSkeleton } from '@/components/ui/skeleton-cards';
import { INDIAN_STATES, STATE_DISTRICTS } from '@/data/locations';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const Rankings = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [scope, setScope]             = useState<'world' | 'state' | 'district'>('world');
  const [stateFilter, setStateFilter]   = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [athletes, setAthletes]         = useState<any[]>([]);
  const [isLoading, setIsLoading]       = useState(true);

  const fetchRankings = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await UserAPI.getRankings(
        scope === 'world' ? 'world' : 'state',
        stateFilter || undefined,
        districtFilter || undefined
      );
      setAthletes(data);
    } catch {
      setAthletes([]);
    } finally {
      setIsLoading(false);
    }
  }, [scope, stateFilter, districtFilter]);

  useEffect(() => { fetchRankings(); }, [fetchRankings]);
  useSocketEvent('feed:match_completed', () => { fetchRankings(); });

  const filtered = athletes.filter(p =>
    !searchQuery ||
    p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.smashId?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground leading-tight flex items-center gap-2.5">
              <Trophy className="h-6 w-6 text-sky-500" />
              Rankings
            </h1>
            <p className="text-sm font-medium text-muted-foreground">
              Verified leaderboards calculated from completed match results.
            </p>
          </div>

          {/* Scope tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {(['world', 'state', 'district'] as const).map(s => (
              <button key={s} onClick={() => { setScope(s); setDistrictFilter(''); }}
                className={cn(
                  'px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap border',
                  scope === s
                    ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white border-transparent'
                    : 'bg-card text-muted-foreground border-border hover:border-sky-500/50 hover:text-foreground'
                )}>
                {s === 'world' ? 'National' : s === 'state' ? 'State' : 'District'}
              </button>
            ))}
          </div>
        </div>

        {/* Filters & Search row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className={cn('relative', (scope === 'state' || scope === 'district') ? 'md:col-span-6' : 'md:col-span-12')}>
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <input placeholder="Search players by name or Smash ID..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-11 pr-4 bg-card border border-input rounded-xl font-medium text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-colors" />
          </div>

          {/* State selector */}
          {(scope === 'state' || scope === 'district') && (
            <div className={cn(scope === 'district' ? 'md:col-span-3' : 'md:col-span-6')}>
              <Select value={stateFilter} onValueChange={v => { setStateFilter(v); setDistrictFilter(''); }}>
                <SelectTrigger className="h-12 rounded-xl bg-white border-slate-100 font-bold text-sm">
                  <SelectValue placeholder="Select State" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* District selector */}
          {scope === 'district' && stateFilter && (
            <div className="md:col-span-3">
              <Select value={districtFilter} onValueChange={setDistrictFilter}>
                <SelectTrigger className="h-12 rounded-xl bg-white border-slate-100 font-bold text-sm">
                  <SelectValue placeholder="Select District" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {(STATE_DISTRICTS[stateFilter] || []).map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Desktop Top 3 Podium */}
        {!isLoading && !searchQuery.trim() && filtered.length >= 3 && (
          <div className="hidden md:grid grid-cols-3 gap-4">
            {filtered.slice(0, 3).map((row, idx) => (
              <div
                key={row._id || idx}
                onClick={() => navigate(`/player/${row._id}`)}
                className={cn(
                  'app-card p-5 flex items-center gap-4 cursor-pointer hover:border-sky-500/40 transition-all group',
                  idx === 0 && 'ring-1 ring-amber-400/50'
                )}
              >
                <div className={cn(
                  'h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center font-black text-base shadow-sm',
                  idx === 0 ? 'bg-amber-500 text-white' : idx === 1 ? 'bg-slate-400 text-white' : 'bg-orange-400 text-white'
                )}>
                  #{row.rank || idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    {idx === 0 ? 'Rank Leader' : idx === 1 ? 'Runner Up' : '3rd Place'}
                  </p>
                  <p className="font-black text-foreground uppercase italic text-base truncate group-hover:text-sky-500 transition-colors">
                    {row.name}
                  </p>
                  <p className="text-[10px] font-bold text-muted-foreground truncate">
                    {row.smashId || '—'} · {row.state || 'India'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xl font-black text-sky-500 leading-none">{row.rankingPoints ?? 0}</p>
                  <p className="text-[9px] font-black uppercase text-muted-foreground mt-0.5">pts</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Mobile List */}
        <div className="space-y-3 md:hidden">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <PlayerCardSkeleton key={i} />)
          ) : filtered.length === 0 ? (
            <div className="py-24 text-center border-2 border-dashed border-slate-200 rounded-[2.5rem] bg-white/50">
              <Zap className="h-10 w-10 text-slate-200 mx-auto mb-4" />
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">
                {athletes.length === 0 ? 'No ranked players yet' : 'No players found'}
              </p>
            </div>
          ) : filtered.map((row, idx) => (
            <div key={row._id || idx} onClick={() => navigate(`/player/${row._id}`)}
              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4 active:scale-[0.98] transition-all cursor-pointer group">
              <div className={cn('h-10 w-10 shrink-0 rounded-xl flex items-center justify-center font-black text-xs',
                idx === 0 ? 'bg-amber-500 text-white' : idx === 1 ? 'bg-slate-300 text-white' : idx === 2 ? 'bg-orange-400 text-white' : 'bg-slate-50 text-slate-400')}>
                #{row.rank || idx + 1}
              </div>
              <div className="h-10 w-10 shrink-0 rounded-full bg-[#0B1F3A] flex items-center justify-center text-[10px] font-black text-sky-400 uppercase group-hover:bg-sky-500 group-hover:text-white transition-colors">
                {row.name?.[0] || '?'}
              </div>
              <div className="flex-1 overflow-hidden">
                <div className="flex items-center gap-2">
                  <p className="font-black text-[#0B1F3A] uppercase italic text-sm leading-tight truncate group-hover:text-sky-600">{row.name}</p>
                  {(row.currentStreak || 0) >= 3 && (
                    <span className="flex items-center gap-0.5 text-[8px] font-black text-orange-500">
                      <Flame className="h-3 w-3" />{row.currentStreak}
                    </span>
                  )}
                </div>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tight truncate">
                  {row.smashId || '—'} · {row.district ? `${row.district}, ` : ''}{row.state || 'India'}
                </p>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-[8px] font-black text-slate-400">{row.matchesPlayed || 0}P</span>
                  <span className="text-[8px] font-black text-green-600">{row.matchesWon || 0}W</span>
                  <span className="text-[8px] font-black text-red-400">{row.matchesLost || 0}L</span>
                  {(row.matchesPlayed || 0) > 0 && <span className="text-[8px] font-black text-sky-500">{row.winRate || 0}%</span>}
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-200 group-hover:text-sky-500 transition-colors shrink-0" />
            </div>
          ))}
        </div>

        {/* Desktop Leaderboard Table */}
        <div className="hidden md:block app-card overflow-hidden">
          {isLoading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="h-8 w-8 text-sky-500 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-20 text-center">
              <Zap className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic">
                {athletes.length === 0 ? 'No ranked players yet' : 'No players found'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="py-3.5 px-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground w-20">Rank</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Athlete</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Smash ID</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Location</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-center">Played</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-center">Won</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-center">Lost</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Win Rate</th>
                    <th className="py-3.5 px-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-right">Points</th>
                    <th className="py-3.5 px-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground text-right">Profile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((row, idx) => {
                    const actualRank = row.rank || idx + 1;
                    return (
                    <tr
                      key={row._id || idx}
                      onClick={() => navigate(`/player/${row._id}`)}
                      className="hover:bg-muted/50 cursor-pointer transition-colors group"
                    >
                      <td className="py-3.5 px-6">
                        <span className={cn(
                          'inline-flex h-8 w-8 rounded-lg items-center justify-center font-black text-xs',
                          actualRank === 1 ? 'bg-amber-500 text-white' : actualRank === 2 ? 'bg-slate-400 text-white' : actualRank === 3 ? 'bg-orange-400 text-white' : 'bg-muted text-muted-foreground'
                        )}>
                          #{actualRank}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-[#0B1F3A] flex items-center justify-center text-[11px] font-black text-sky-400 uppercase shrink-0 group-hover:bg-sky-500 group-hover:text-white transition-colors">
                            {row.name?.[0] || '?'}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-xs text-foreground uppercase italic group-hover:text-sky-500 transition-colors">
                              {row.name}
                            </span>
                            {(row.currentStreak || 0) >= 3 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-500">
                                <Flame className="h-3 w-3" />{row.currentStreak}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] font-bold text-sky-500">
                        {row.smashId || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-muted-foreground">
                        {row.district ? `${row.district}, ` : ''}{row.state || 'India'}
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs font-bold text-foreground">{row.matchesPlayed || 0}</td>
                      <td className="py-3.5 px-4 text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">{row.matchesWon || 0}</td>
                      <td className="py-3.5 px-4 text-center text-xs font-bold text-red-500">{row.matchesLost || 0}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2 min-w-[90px]">
                          <div className="h-1.5 flex-1 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-sky-500 rounded-full" style={{ width: `${Math.min(100, row.winRate || 0)}%` }} />
                          </div>
                          <span className="text-[11px] font-black text-foreground w-9 text-right">{row.winRate || 0}%</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-sm font-black text-foreground">
                        {row.rankingPoints ?? 0}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-sky-500 inline-block" />
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Rankings;
