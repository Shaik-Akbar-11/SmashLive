import React from 'react';
import { Trophy, MapPin, Calendar } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';

interface TournamentSectionProps {
  tournaments?: Array<{
    _id?: string;
    name?: string;
    status?: string;
    result?: string;
    city?: string;
    date?: string;
  }>;
  matchHistory?: Array<{
    _id?: string;
    name?: string;
    date?: string;
    match_type?: string;
    category?: string;
    opponent?: string;
    result?: 'W' | 'L';
    score?: string;
  }>;
}

const RESULT_COLOR: Record<string, string> = {
  winner:     'bg-yellow-500',
  eliminated: 'bg-red-400',
  registered: 'bg-sky-500',
  confirmed:  'bg-green-500',
};

const TournamentSection = ({ tournaments = [], matchHistory = [] }: TournamentSectionProps) => {
  const navigate = useNavigate();

  if (tournaments.length === 0 && matchHistory.length === 0) {
    return (
      <div className="py-32 text-center bg-white rounded-[2.5rem] border-2 border-dashed border-slate-100 flex flex-col items-center justify-center gap-4">
        <Trophy className="h-12 w-12 text-slate-200" />
        <div className="space-y-1">
          <h3 className="text-xl font-black text-[#0B1F3A] uppercase italic">No Match History</h3>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest italic">
            Complete matches to see history here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Recent matches */}
      {matchHistory.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-black text-muted-foreground uppercase tracking-widest ml-1">Recent Matches</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {matchHistory.map((m, i) => (
            <div
              key={m._id || i}
              onClick={() => m._id && navigate(`/match/${m._id}`)}
              className={cn(
                'app-card p-4 flex items-center gap-4 transition-all',
                m._id ? 'cursor-pointer hover:border-sky-500/40 hover:shadow-sm' : ''
              )}
            >
              <div className={cn(
                'h-10 w-10 shrink-0 rounded-xl flex items-center justify-center font-black text-white text-sm',
                m.result === 'W' ? 'bg-green-500' : 'bg-red-500'
              )}>
                {m.result}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-foreground uppercase text-sm truncate">{m.name || 'Match'}</p>
                <p className="text-xs font-semibold text-muted-foreground uppercase truncate">
                  vs {m.opponent} · {m.match_type}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono font-black text-sm text-foreground">{m.score}</p>
                <p className="text-[11px] font-bold text-muted-foreground uppercase">
                  {m.date ? new Date(m.date).toLocaleDateString() : ''}
                </p>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* Tournament participations */}
      {tournaments.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-black text-muted-foreground uppercase tracking-widest ml-1">Tournaments</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {tournaments.map((t, i) => (
            <div
              key={t._id || i}
              onClick={() => t._id && navigate(`/tournament/${t._id}`)}
              className={cn(
                'app-card p-4 space-y-2 transition-all',
                t._id ? 'cursor-pointer hover:border-sky-500/40 hover:shadow-sm' : ''
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-black text-foreground uppercase text-sm truncate flex-1">{t.name}</p>
                <Badge className={cn('text-white border-none text-[10px] font-black uppercase shrink-0', RESULT_COLOR[t.result || ''] || 'bg-slate-400')}>
                  {t.result || '—'}
                </Badge>
              </div>
              <div className="flex items-center gap-3 text-xs font-semibold text-muted-foreground uppercase">
                {t.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-sky-500" />{t.city}</span>}
                {t.date && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-sky-500" />{t.date}</span>}
              </div>
            </div>
          ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TournamentSection;
