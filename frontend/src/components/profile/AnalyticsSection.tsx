import React from 'react';
import { Target, Zap, Shield, TrendingUp, Rocket, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AnalyticsSectionProps {
  stats?: {
    smashes?: number;
    nets?: number;
    defenses?: number;
    aces?: number;
    errors?: number;
    errorRate?: number;
    matchesPlayed?: number;
    matchesWon?: number;
    winRate?: string;
    career?: {
      smashShare?: number;
      totalPointsWon?: number;
      totalPointsPlayed?: number;
      errorRate?: number;
    };
  };
}

const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({ stats }) => {
  const smashes = stats?.smashes ?? 0;
  const nets = stats?.nets ?? 0;
  const defenses = stats?.defenses ?? 0;
  const aces = stats?.aces ?? 0;
  const errors = stats?.errors ?? 0;
  const winners = smashes + nets + defenses + aces;
  const totalTagged = winners + errors;
  const hasData = stats && (totalTagged > 0 || (stats.matchesPlayed ?? 0) > 0);

  if (!hasData) {
    return (
      <div className="space-y-6">
        <div className="py-20 text-center border-2 border-dashed rounded-3xl app-card">
          <Target className="h-10 w-10 text-muted-foreground/40 mx-auto mb-4" />
          <p className="text-xs font-black text-muted-foreground uppercase tracking-widest italic px-8">
            Shot analytics appear once points are scored with Smash, Net, Defense, Ace, or Error tags.
          </p>
        </div>
      </div>
    );
  }

  const errorRate =
    typeof stats?.errorRate === 'number'
      ? stats.errorRate
      : totalTagged > 0
      ? Math.round((errors / totalTagged) * 100)
      : 0;
  const cleanRate = totalTagged > 0 ? 100 - errorRate : 0;

  const tiles = [
    { label: 'Smashes', val: smashes, icon: Zap, color: 'text-sky-500', bg: 'bg-sky-500/12' },
    { label: 'Net Kills', val: nets, icon: Target, color: 'text-emerald-500', bg: 'bg-emerald-500/12' },
    { label: 'Defense Wins', val: defenses, icon: Shield, color: 'text-indigo-500', bg: 'bg-indigo-500/12' },
    { label: 'Service Aces', val: aces, icon: Rocket, color: 'text-amber-500', bg: 'bg-amber-500/12' },
    { label: 'Errors', val: errors, icon: AlertCircle, color: 'text-red-500', bg: 'bg-red-500/12' },
    { label: 'Win Rate', val: stats?.winRate ?? '0%', icon: TrendingUp, color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500/12' },
  ];

  const sharePct = (count: number) =>
    winners > 0 ? Math.round((count / winners) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="app-card p-4">
            <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center mb-3', t.bg)}>
              <t.icon className={cn('h-4 w-4', t.color)} />
            </div>
            <p className={cn('text-2xl font-black', t.color)}>{t.val}</p>
            <p className="text-[11px] font-black text-muted-foreground uppercase tracking-wider mt-0.5">
              {t.label}
            </p>
          </div>
        ))}
      </div>

      {/* Shot efficiency & distribution */}
      <div className="bg-[#0B1F3A] p-6 rounded-2xl text-white space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-sky-400">
            Clean Winner Efficiency
          </span>
          <span className="text-base font-black text-white">{cleanRate}%</span>
        </div>
        <div className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-sky-400 rounded-full shadow-[0_0_8px_#0ea5e9] transition-all"
            style={{ width: `${cleanRate}%` }}
          />
        </div>

        {winners > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="text-[11px] font-black uppercase tracking-wider text-white/60">
              Winning Shot Mix ({winners} winners)
            </p>
            <div className="h-3 w-full rounded-full overflow-hidden flex bg-white/10">
              <div className="h-full bg-sky-400" style={{ width: `${sharePct(smashes)}%` }} title="Smashes" />
              <div className="h-full bg-emerald-400" style={{ width: `${sharePct(nets)}%` }} title="Net Kills" />
              <div className="h-full bg-indigo-400" style={{ width: `${sharePct(defenses)}%` }} title="Defenses" />
              <div className="h-full bg-amber-400" style={{ width: `${sharePct(aces)}%` }} title="Aces" />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-white/75">
              <span><span className="inline-block h-2 w-2 rounded-full bg-sky-400 mr-1.5" />Smash {sharePct(smashes)}%</span>
              <span><span className="inline-block h-2 w-2 rounded-full bg-emerald-400 mr-1.5" />Net {sharePct(nets)}%</span>
              <span><span className="inline-block h-2 w-2 rounded-full bg-indigo-400 mr-1.5" />Defense {sharePct(defenses)}%</span>
              <span><span className="inline-block h-2 w-2 rounded-full bg-amber-400 mr-1.5" />Ace {sharePct(aces)}%</span>
            </div>
          </div>
        )}

        <p className="text-[11px] text-white/50 font-bold uppercase">
          Based on {stats?.matchesPlayed ?? 0} matches played · Side-attributed shots only
        </p>
      </div>
    </div>
  );
};

export default AnalyticsSection;
