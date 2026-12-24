import React, { useState, useEffect } from 'react';
import Navbar from '@/components/layout/Navbar';
import { 
  History, Search, Loader2,
  Play, Zap
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MatchAPI } from '@/services/api';
import { useNavigate } from 'react-router-dom';

const MatchArchive = () => {
  const navigate = useNavigate();
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery]     = useState('');

  useEffect(() => {
    Promise.all([
      MatchAPI.getAll('completed').catch(() => []),
      MatchAPI.getAll('abandoned').catch(() => []),
    ]).then(([completed, abandoned]) => {
      setMatches([...completed, ...abandoned]);
    }).finally(() => setLoading(false));
  }, []);

  const getMatchup = (m: any): string => {
    if (!m.players) return m.name || 'Unknown';
    if (m.match_type === 'singles') {
      return `${m.players.p1?.name || 'A'} vs ${m.players.p2?.name || 'B'}`;
    }
    const a = (m.players.sideA || []).map((p: any) => p?.name || '?').join(' / ');
    const b = (m.players.sideB || []).map((p: any) => p?.name || '?').join(' / ');
    return `${a} vs ${b}`;
  };

  const getScore = (m: any): string => {
    const games: any[] = m.game_scores || [];
    if (games.length > 0) return games.map((g: any) => `${g.scoreA}–${g.scoreB}`).join(', ');
    const s = m.current_score || [0, 0];
    return `${s[0]}–${s[1]}`;
  };

  const filtered = matches.filter(m => {
    const q = query.toLowerCase();
    return !q || getMatchup(m).toLowerCase().includes(q) || (m.name || '').toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="container px-6 py-16 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B1F3A]/5 text-[#0B1F3A]">
              <History className="h-4 w-4" />
              <span className="text-xs font-black uppercase tracking-widest">Match Database</span>
            </div>
            <h1 className="text-5xl font-black text-[#0B1F3A] tracking-tighter italic uppercase">Score Archive</h1>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-[2.5rem] p-4 flex gap-4 items-center">
          <div className="flex-1 w-full flex items-center bg-white rounded-2xl px-6 h-14 border border-slate-100 focus-within:border-sky-500 transition-all shadow-sm">
            <Search className="h-5 w-5 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="Search players or match..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-sm font-black px-4 w-full"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-sky-500 h-8 w-8" /></div>
        ) : filtered.length === 0 ? (
          <div className="app-card py-16 text-center text-muted-foreground font-bold">
            No completed matches found
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtered.map((m) => (
              <div
                key={m._id}
                onClick={() => navigate(`/match/${m._id}`)}
                className="app-card p-6 flex flex-col justify-between gap-4 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="h-10 w-10 rounded-xl bg-[#0B1F3A] flex items-center justify-center text-sky-500 shrink-0">
                      <Zap className="h-5 w-5 fill-current" />
                    </div>
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      <Badge variant="outline" className="font-black text-[10px] border-border uppercase px-2.5 py-0.5">
                        {m.match_type || 'singles'} · {m.category || 'friendly'}
                      </Badge>
                      {m.status === 'abandoned' && (
                        <Badge className="bg-orange-100 text-orange-600 border-none font-black text-[10px] uppercase px-2 py-0.5">
                          Abandoned
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="font-black text-foreground text-lg leading-tight uppercase italic">
                      {getMatchup(m)}
                    </p>
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mt-1">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-border">
                  <span className="font-mono font-black text-sky-600 dark:text-sky-400 text-lg tracking-tight">
                    {getScore(m)}
                  </span>
                  <Button
                    size="sm"
                    onClick={(e) => { e.stopPropagation(); navigate(`/match/${m._id}`); }}
                    className="h-9 px-4 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-black uppercase gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> View
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default MatchArchive;