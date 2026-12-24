import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Swords, Loader2, Trophy, Flame, ChevronRight, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { UserAPI } from '@/services/api';

interface HeadToHeadSectionProps {
  basePlayerId: string;
  basePlayerName: string;
  defaultOpponentId?: string;
}

export const HeadToHeadSection: React.FC<HeadToHeadSectionProps> = ({
  basePlayerId,
  basePlayerName,
  defaultOpponentId,
}) => {
  const navigate = useNavigate();
  const [players, setPlayers] = useState<any[]>([]);
  const [opponentId, setOpponentId] = useState<string>(defaultOpponentId || '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [loadingPlayers, setLoadingPlayers] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingPlayers(true);
    UserAPI.getAll()
      .then((list) => {
        const others = (Array.isArray(list) ? list : []).filter(
          (u: any) => String(u._id) !== String(basePlayerId)
        );
        setPlayers(others);
        if (!opponentId) {
          if (defaultOpponentId && String(defaultOpponentId) !== String(basePlayerId)) {
            setOpponentId(defaultOpponentId);
          } else if (others[0]?._id) {
            setOpponentId(others[0]._id);
          }
        }
      })
      .catch(() => setPlayers([]))
      .finally(() => setLoadingPlayers(false));
  }, [basePlayerId, defaultOpponentId]);

  useEffect(() => {
    if (!basePlayerId || !opponentId || String(basePlayerId) === String(opponentId)) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    UserAPI.getH2H(basePlayerId, opponentId)
      .then((res) => setData(res))
      .catch((err: any) => setError(err?.message || 'Unable to load Head-to-Head'))
      .finally(() => setLoading(false));
  }, [basePlayerId, opponentId]);

  const winPctA = useMemo(() => {
    if (!data || data.total === 0) return 50;
    return Math.round((data.winsA / data.total) * 100);
  }, [data]);

  return (
    <div className="space-y-5">
      {/* Opponent selector */}
      <div className="app-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-sky-500/15 flex items-center justify-center text-sky-500 shrink-0">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              Head-to-Head Rival
            </p>
            <p className="text-sm font-black text-foreground">
              {basePlayerName} vs Opponent
            </p>
          </div>
        </div>

        <select
          value={opponentId}
          onChange={(e) => setOpponentId(e.target.value)}
          disabled={loadingPlayers || players.length === 0}
          className="h-11 px-4 rounded-xl border-[1.5px] border-slate-300 dark:border-slate-600 bg-card text-foreground font-bold text-sm min-w-[220px] outline-none focus:border-sky-500"
          aria-label="Select opponent"
        >
          {players.length === 0 ? (
            <option value="">No opponents found</option>
          ) : (
            players.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} {p.smashId ? `(${p.smashId})` : ''}
              </option>
            ))
          )}
        </select>
      </div>

      {loading ? (
        <div className="app-card py-16 flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
          <p className="text-xs font-black text-muted-foreground uppercase tracking-widest">
            Calculating Head-to-Head...
          </p>
        </div>
      ) : error ? (
        <div className="app-card py-12 text-center">
          <p className="text-sm font-bold text-red-500">{error}</p>
        </div>
      ) : !data ? (
        <div className="app-card py-14 text-center space-y-2">
          <Users className="h-9 w-9 text-muted-foreground/40 mx-auto" />
          <p className="text-xs font-black text-muted-foreground uppercase tracking-widest">
            Select another player to compare
          </p>
        </div>
      ) : (
        <>
          {/* Main scoreboard comparison */}
          <div className="bg-[#0B1F3A] text-white rounded-3xl p-6 sm:p-7 space-y-6 shadow-xl">
            <div className="grid grid-cols-3 items-center gap-3 text-center">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-black text-sky-400 uppercase tracking-wider truncate">
                  {data.playerA?.name}
                </p>
                <p className="text-4xl sm:text-5xl font-black text-white leading-none">
                  {data.winsA}
                </p>
                <p className="text-xs font-bold text-white/60">
                  {data.total > 0 ? `${data.winRateA}% win` : '0 wins'}
                </p>
              </div>

              <div className="space-y-1">
                <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-[11px] font-black uppercase tracking-widest text-sky-300">
                  {data.total} {data.total === 1 ? 'Match' : 'Matches'}
                </span>
                <p className="text-xs font-bold text-white/50">VS</p>
              </div>

              <div className="space-y-1 min-w-0">
                <p className="text-xs font-black text-amber-300 uppercase tracking-wider truncate">
                  {data.playerB?.name}
                </p>
                <p className="text-4xl sm:text-5xl font-black text-white leading-none">
                  {data.winsB}
                </p>
                <p className="text-xs font-bold text-white/60">
                  {data.total > 0 ? `${data.winRateB}% win` : '0 wins'}
                </p>
              </div>
            </div>

            {/* Split ratio bar */}
            <div className="space-y-2">
              <div className="h-3 w-full rounded-full overflow-hidden bg-white/10 flex">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${data.total === 0 ? 50 : winPctA}%` }}
                />
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${data.total === 0 ? 50 : 100 - winPctA}%` }}
                />
              </div>
            </div>

            {/* Sub-stats */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-center">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-white/50">Games</p>
                <p className="text-base font-black mt-0.5">
                  <span className="text-sky-400">{data.setsA}</span>
                  <span className="text-white/40 mx-1.5">–</span>
                  <span className="text-amber-300">{data.setsB}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-white/50">Points</p>
                <p className="text-base font-black mt-0.5">
                  <span className="text-sky-400">{data.pointsA}</span>
                  <span className="text-white/40 mx-1.5">–</span>
                  <span className="text-amber-300">{data.pointsB}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-white/50">Streak</p>
                <p className="text-base font-black mt-0.5 flex items-center justify-center gap-1 text-orange-300">
                  {data.currentStreak ? (
                    <>
                      <Flame className="h-3.5 w-3.5" />
                      {data.currentStreak.count}W
                    </>
                  ) : (
                    '—'
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Match meetings list */}
          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground px-1">
              Meeting History ({data.matches.length})
            </h3>
            {data.matches.length === 0 ? (
              <div className="app-card py-12 text-center space-y-2 border-dashed">
                <Trophy className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                <p className="text-sm font-bold text-foreground">No completed meetings yet</p>
                <p className="text-xs text-muted-foreground">
                  Challenge {data.playerB?.name} to start this rivalry!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.matches.map((m: any) => {
                  const aWon = m.winner === 'A';
                  return (
                    <button
                      key={m._id}
                      onClick={() => navigate(`/match/${m._id}`)}
                      className="w-full app-card p-4 flex items-center justify-between gap-3 text-left hover:border-sky-500/40 transition-all"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-black uppercase',
                              aWon
                                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            )}
                          >
                            {aWon ? data.playerA?.name : data.playerB?.name} won
                          </span>
                          <span className="text-[11px] font-bold uppercase text-muted-foreground">
                            {m.match_type}
                          </span>
                        </div>
                        <p className="text-sm font-black text-foreground truncate uppercase italic">
                          {m.name || 'SmashLive Match'}
                        </p>
                        {m.date && (
                          <p className="text-xs font-medium text-muted-foreground">
                            {new Date(m.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-black text-foreground bg-muted px-3 py-1.5 rounded-xl">
                          {m.score}
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default HeadToHeadSection;
