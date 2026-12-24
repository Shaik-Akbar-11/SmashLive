import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { TrendingUp, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ScorePointNode } from '@/utils/commentaryEngine';

interface ScoreProgressionChartProps {
  progressionByGame: Record<number, ScorePointNode[]>;
  sideAName: string;
  sideBName: string;
  momentum: {
    sideA: number;
    sideB: number;
    windowSize: number;
    leader: 1 | 2 | 0;
  };
}

export const ScoreProgressionChart: React.FC<ScoreProgressionChartProps> = ({
  progressionByGame,
  sideAName,
  sideBName,
  momentum,
}) => {
  const gameNums = useMemo(
    () =>
      Object.keys(progressionByGame)
        .map(Number)
        .filter((n) => (progressionByGame[n] || []).length > 0)
        .sort((a, b) => a - b),
    [progressionByGame]
  );

  const [selectedGame, setSelectedGame] = useState<number | null>(null);
  const activeGame =
    selectedGame && gameNums.includes(selectedGame)
      ? selectedGame
      : gameNums[gameNums.length - 1] ?? 1;

  const data = useMemo(() => {
    const nodes = progressionByGame[activeGame] || [];
    if (nodes.length === 0) return [];
    return [
      { rally: 0, scoreA: 0, scoreB: 0, label: 'Start' },
      ...nodes.map((n) => ({
        rally: n.rally,
        scoreA: n.scoreA,
        scoreB: n.scoreB,
        label: `R${n.rally}: ${n.scorer}`,
      })),
    ];
  }, [progressionByGame, activeGame]);

  const momPctA =
    momentum.windowSize > 0 ? Math.round((momentum.sideA / momentum.windowSize) * 100) : 50;

  return (
    <div className="rounded-3xl border border-border bg-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center">
            <TrendingUp className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground leading-tight">
              Score Progression
            </h3>
            <p className="text-xs text-muted-foreground">
              Recorded point-by-point scoring flow
            </p>
          </div>
        </div>

        {gameNums.length > 1 && (
          <div className="inline-flex rounded-xl border border-border bg-muted/50 p-1 gap-1">
            {gameNums.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGame(g)}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-colors',
                  activeGame === g
                    ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Game {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {data.length < 3 ? (
        <div className="h-52 rounded-2xl border border-dashed border-border bg-muted/30 flex flex-col items-center justify-center gap-2 text-center px-4">
          <Activity className="h-6 w-6 text-muted-foreground/60" />
          <p className="text-sm font-semibold text-foreground">Not enough recorded rallies yet</p>
          <p className="text-xs text-muted-foreground max-w-sm">
            Score progression charts appear automatically once at least 2 points are recorded in a game.
          </p>
        </div>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="rally"
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: 'hsl(var(--foreground))',
                }}
                labelFormatter={(val) => `Rally ${val}`}
              />
              <Line
                type="monotone"
                dataKey="scoreA"
                name={sideAName}
                stroke="#0EA5E9"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="scoreB"
                name={sideBName}
                stroke="#64748B"
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Legend + Recent Momentum Bar (last 6 recorded points) */}
      <div className="space-y-3 pt-2 border-t border-border">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              <span className="truncate max-w-[160px]">{sideAName}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
              <span className="truncate max-w-[160px]">{sideBName}</span>
            </span>
          </div>

          {momentum.windowSize >= 3 && (
            <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
              Last {momentum.windowSize} pts: {momentum.sideA}–{momentum.sideB}
            </span>
          )}
        </div>

        {momentum.windowSize >= 3 && (
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-500/30 flex" role="img" aria-label={`Momentum over last ${momentum.windowSize} points: ${sideAName} ${momentum.sideA}, ${sideBName} ${momentum.sideB}`}>
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${momPctA}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ScoreProgressionChart;
