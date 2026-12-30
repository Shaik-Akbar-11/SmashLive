import React from 'react';
import { Zap, Activity, Target, Flame, Award, BarChart2, Shield, Trophy, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SplitBucket {
  played: number;
  won: number;
  lost: number;
  winRate: number;
}

interface PerformanceStatsProps {
  stats?: {
    matchesPlayed?: number;
    matchesWon?: number;
    matchesLost?: number;
    winRate?: string;
    currentStreak?: number;
    bestStreak?: number;
    rankingPoints?: number;
    smashes?: number;
    errorRate?: number;
    career?: {
      singles?: SplitBucket;
      doubles?: SplitBucket;
      mixed?: SplitBucket;
      bestStreak?: number;
      straightSetWins?: number;
      comebackWins?: number;
      deuceWins?: number;
      deciderPlayed?: number;
      deciderWins?: number;
      dominantWins?: number;
      accumulatorMatches?: number;
      ironWallMatches?: number;
    };
    // legacy
    matches?: number;
    wins?: number;
    losses?: number;
    streak?: string | number;
    points?: number;
  };
}

const PerformanceStats: React.FC<PerformanceStatsProps> = ({ stats }) => {
  const played = stats?.matchesPlayed ?? stats?.matches ?? 0;
  const wins = stats?.matchesWon ?? stats?.wins ?? 0;
  const losses = stats?.matchesLost ?? stats?.losses ?? 0;
  const winRate = stats?.winRate ?? (played > 0 ? `${Math.round((wins / played) * 100)}%` : '0%');
  const streak = stats?.currentStreak ?? stats?.streak ?? 0;
  const bestStreak = stats?.bestStreak ?? stats?.career?.bestStreak ?? (typeof streak === 'number' && streak > 0 ? streak : 0);
  const points = stats?.rankingPoints ?? stats?.points ?? 0;
  const smashes = stats?.smashes ?? 0;
  const errorRate = stats?.errorRate;
  const career = stats?.career;

  const streakLabel =
    typeof streak === 'number'
      ? streak >= 0 ? `${streak}W` : `${Math.abs(streak)}L`
      : String(streak);

  const kpis = [
    { label: 'Matches', value: played, icon: Activity, color: 'text-sky-500' },
    { label: 'Wins', value: wins, icon: Award, color: 'text-emerald-500' },
    { label: 'Losses', value: losses, icon: Target, color: 'text-red-500' },
    { label: 'Win %', value: winRate, icon: Zap, color: 'text-amber-500' },
    { label: 'Streak', value: streakLabel, icon: Flame, color: Number(streak) > 0 ? 'text-orange-500' : 'text-muted-foreground' },
    { label: 'Best Streak', value: `${bestStreak}W`, icon: Crown, color: 'text-orange-500' },
    { label: 'Rating', value: points, icon: BarChart2, color: 'text-indigo-500' },
    { label: 'Smashes', value: smashes, icon: Zap, color: 'text-sky-500' },
  ];

  const splits = career
    ? [
        { label: 'Singles', bucket: career.singles },
        { label: 'Doubles', bucket: career.doubles },
        { label: 'Mixed', bucket: career.mixed },
      ].filter((s) => s.bucket && s.bucket.played > 0)
    : [];

  return (
    <div className="flex-1 flex flex-col gap-3">
      {/* Core KPI grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {kpis.map((stat, i) => (
          <div key={i} className="app-card p-3 space-y-1.5 hover:border-sky-500/30 transition-all">
            <div className="flex items-center gap-2">
              <div className={cn('p-1 rounded-lg bg-muted', stat.color)}>
                <stat.icon className="h-3.5 w-3.5" />
              </div>
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                {stat.label}
              </span>
            </div>
            <p className="text-xl font-black text-foreground tabular-nums leading-none">
              {String(stat.value)}
            </p>
          </div>
        ))}
      </div>

      {/* Format splits */}
      {splits.length > 0 && (
        <div className="app-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Trophy className="h-3.5 w-3.5 text-sky-500" /> Format Breakdown
            </h3>
          </div>
          <div className="space-y-2.5">
            {splits.map(({ label, bucket }) => {
              if (!bucket) return null;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="uppercase tracking-wider text-foreground">{label}</span>
                    <span className="text-muted-foreground tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400">{bucket.won}W</span>
                      {' · '}
                      <span className="text-red-500">{bucket.lost}L</span>
                      {' · '}
                      <span className="text-sky-600 dark:text-sky-400">{bucket.winRate}%</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{ width: `${bucket.winRate}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Clutch & Consistency Milestones */}
      {career && (
        <div className="app-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-indigo-500" /> Clutch &amp; Form
            </h3>
            {typeof errorRate === 'number' && (
              <span className="text-xs font-bold text-muted-foreground">
                Error Rate: <span className="text-foreground tabular-nums">{errorRate}%</span>
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              { label: '2–0 Straight Wins', val: career.straightSetWins ?? 0 },
              { label: 'Comeback Wins', val: career.comebackWins ?? 0 },
              { label: 'Deuce Game Wins', val: career.deuceWins ?? 0 },
              { label: 'Decider Record', val: `${career.deciderWins ?? 0}/${career.deciderPlayed ?? 0}` },
              { label: 'Accumulator Games', val: career.accumulatorMatches ?? 0 },
              { label: 'Iron Wall Matches', val: career.ironWallMatches ?? 0 },
            ].map((item) => (
              <div key={item.label} className="rounded-xl bg-muted/60 border border-border p-2.5 space-y-0.5">
                <p className="text-[11px] font-medium text-muted-foreground leading-tight truncate">
                  {item.label}
                </p>
                <p className="text-base font-bold text-foreground tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default PerformanceStats;
