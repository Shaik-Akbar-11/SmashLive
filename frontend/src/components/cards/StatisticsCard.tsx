import React from 'react';
import { cn } from '@/lib/utils';

interface StatisticsCardProps {
  label: string;
  value: string | number;
  context?: string;
  trend?: string;
  trendTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ElementType;
  iconClassName?: string;
  iconBgClassName?: string;
  className?: string;
}

/**
 * Unified SmashLive statistical card:
 * Label → Primary tabular value → Supporting context → Optional trend.
 */
export const StatisticsCard: React.FC<StatisticsCardProps> = ({
  label,
  value,
  context,
  trend,
  trendTone = 'neutral',
  icon: Icon,
  iconClassName = 'text-sky-500',
  iconBgClassName = 'bg-sky-500/10',
  className,
}) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-card p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors hover:border-sky-500/35',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-muted-foreground leading-snug">{label}</p>
        {Icon && (
          <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center shrink-0', iconBgClassName, iconClassName)}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground tabular-nums leading-none">
          {value}
        </p>
        {(context || trend) && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            {context && <p className="text-[11px] font-medium text-muted-foreground truncate">{context}</p>}
            {trend && (
              <span
                className={cn(
                  'text-[11px] font-bold tabular-nums shrink-0',
                  trendTone === 'positive'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : trendTone === 'negative'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-muted-foreground'
                )}
              >
                {trend}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StatisticsCard;
