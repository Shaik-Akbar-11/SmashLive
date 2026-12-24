import React from 'react';
import { Zap, Target, AlertCircle, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CommentaryItem } from '@/utils/commentaryEngine';

interface CommentaryCardProps {
  item: CommentaryItem;
  showConnector?: boolean;
}

/**
 * Unified SmashLive commentary timeline card.
 * Consistent icon → timestamp & game badge → factual description → tags.
 */
export const CommentaryCard: React.FC<CommentaryCardProps> = ({
  item,
  showConnector = false,
}) => {
  const Icon =
    item.category === 'summary'
      ? Trophy
      : item.category === 'highlight'
      ? Zap
      : item.category === 'error'
      ? AlertCircle
      : Target;

  const iconTone =
    item.category === 'summary'
      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
      : item.category === 'highlight'
      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30'
      : item.category === 'error'
      ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
      : 'bg-muted text-muted-foreground border-border';

  return (
    <div className="flex gap-3 sm:gap-4">
      <div className="flex flex-col items-center shrink-0">
        <div className={cn('h-8 w-8 rounded-xl border flex items-center justify-center', iconTone)}>
          <Icon className="h-3.5 w-3.5" />
        </div>
        {showConnector && <div className="w-px flex-1 bg-border my-1.5" />}
      </div>

      <div
        className={cn(
          'flex-1 min-w-0 rounded-2xl border p-3.5 mb-2.5 space-y-1.5',
          item.isKeyMoment
            ? 'bg-sky-500/[0.04] dark:bg-sky-500/[0.08] border-sky-500/30'
            : 'bg-card border-border'
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
              G{item.game}
            </span>
            {item.tags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  'text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md',
                  tag.includes('Final') || tag.includes('Match Point')
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                )}
              >
                {tag}
              </span>
            ))}
          </div>
          <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
            {item.time}
          </span>
        </div>

        <p className="text-sm font-semibold text-foreground leading-snug">{item.text}</p>
        {item.detail && (
          <p className="text-xs text-muted-foreground leading-relaxed">{item.detail}</p>
        )}
      </div>
    </div>
  );
};

export default CommentaryCard;
