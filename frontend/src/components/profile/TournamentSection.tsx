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
      <div className="app-card py-20 text-center border-dashed flex flex-col items-center justify-center gap-3">
        <Trophy className="h-10 w-10 text-muted-foreground/40" />
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-foreground">No Match History</h3>
          <p className="text-xs text-muted-foreground">
            Complete matches to see verified results and tournament history here.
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
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-0.5">Recent Matches</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {matchHistory.map((m, i) => (
            <article
              key={m._id || i}
              onClick={() => m._id && navigate(`/match/${m._id}`)}
              className={cn(
                'app-card p-5 flex flex-col justify-between gap-3 transition-all',
                m._id ? 'cursor-pointer hover:border-sky-500/40 hover:shadow-sm' : ''
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <Badge className={cn(
                  'border-none text-[11px] font-semibold px-2.5 h-5 rounded-full text-white',
                  m.result === 'W' ? 'bg-emerald-600' : 'bg-rose-500'
                )}>
                  {m.result === 'W' ? 'Won' : 'Lost'}
                </Badge>
                <span className="text-[11px] font-medium text-muted-foreground capitalize">
                  {m.match_type || 'Singles'}{m.category ? ` · ${m.category}` : ''}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-foreground text-sm truncate">{m.name || 'Badminton Match'}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    vs {m.opponent || 'Opponent'}
                  </p>
                </div>
                <p className="font-mono font-bold text-base text-foreground tabular-nums shrink-0">{m.score || '—'}</p>
              </div>

              <div className="pt-2.5 border-t border-border/70 flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-sky-500" />
                  {m.date ? new Date(m.date).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'}
                </span>
                <span className="font-semibold text-sky-600 dark:text-sky-400">View Result →</span>
              </div>
            </article>
          ))}
          </div>
        </div>
      )}

      {/* Tournament participations */}
      {tournaments.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-0.5">Tournaments</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {tournaments.map((t, i) => (
            <article
              key={t._id || i}
              onClick={() => t._id && navigate(`/tournament/${t._id}`)}
              className={cn(
                'app-card p-5 flex flex-col justify-between gap-3 transition-all',
                t._id ? 'cursor-pointer hover:border-sky-500/40 hover:shadow-sm' : ''
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-foreground text-sm truncate flex-1">{t.name}</p>
                <Badge className={cn('text-white border-none text-[11px] font-semibold capitalize shrink-0', RESULT_COLOR[t.result || ''] || 'bg-slate-500')}>
                  {t.result || '—'}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {t.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-sky-500" />{t.city}</span>}
                {t.date && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-sky-500" />{t.date}</span>}
              </div>
            </article>
          ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TournamentSection;
