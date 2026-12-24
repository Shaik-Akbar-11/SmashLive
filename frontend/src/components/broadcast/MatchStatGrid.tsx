import React from 'react';
import { Activity, Zap, Target, Timer, AlertTriangle, TrendingUp, Flame } from 'lucide-react';
import { StatisticsCard } from '@/components/cards/StatisticsCard';

interface MatchStatGridProps {
  stats?: {
    totalRallies?: number;
    longestGame?: string;
    winners?: number;
    cleanPointRate?: string;
    accuracy?: string;
    errors?: number;
    faults?: number;
    leadChanges?: number;
    maxStreak?: number;
  };
}

const MatchStatGrid: React.FC<MatchStatGridProps> = ({ stats }) => {
  const cleanRate = stats?.cleanPointRate ?? stats?.accuracy ?? '—';
  const items = [
    {
      label: 'Recorded Rallies',
      value: stats?.totalRallies ?? 0,
      context: 'Total scored points',
      icon: Activity,
      iconClassName: 'text-sky-500',
      iconBgClassName: 'bg-sky-500/10',
    },
    {
      label: 'Tagged Winners',
      value: stats?.winners ?? 0,
      context: 'Smash, net, defense, ace',
      icon: Zap,
      iconClassName: 'text-amber-500',
      iconBgClassName: 'bg-amber-500/10',
    },
    {
      label: 'Clean Point Rate',
      value: cleanRate,
      context: 'Points excl. logged errors',
      icon: Target,
      iconClassName: 'text-emerald-500',
      iconBgClassName: 'bg-emerald-500/10',
    },
    {
      label: 'Logged Errors',
      value: stats?.errors ?? stats?.faults ?? 0,
      context: 'Recorded unforced faults',
      icon: AlertTriangle,
      iconClassName: 'text-red-500',
      iconBgClassName: 'bg-red-500/10',
    },
    {
      label: 'Longest Game',
      value: stats?.longestGame ?? '—',
      context: 'Most combined points',
      icon: Timer,
      iconClassName: 'text-indigo-500',
      iconBgClassName: 'bg-indigo-500/10',
    },
    {
      label: 'Max Point Run',
      value: stats?.maxStreak ? `${stats.maxStreak} pts` : '—',
      context:
        typeof stats?.leadChanges === 'number'
          ? `${stats.leadChanges} lead change${stats.leadChanges === 1 ? '' : 's'}`
          : 'Consecutive streak',
      icon: stats?.leadChanges ? TrendingUp : Flame,
      iconClassName: 'text-sky-500',
      iconBgClassName: 'bg-sky-500/10',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {items.map((item) => (
        <StatisticsCard
          key={item.label}
          label={item.label}
          value={item.value}
          context={item.context}
          icon={item.icon}
          iconClassName={item.iconClassName}
          iconBgClassName={item.iconBgClassName}
        />
      ))}
    </div>
  );
};

export default MatchStatGrid;
