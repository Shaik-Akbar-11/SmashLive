import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Zap, ArrowUp, Pause, Play, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CommentaryCard } from '@/components/cards/CommentaryCard';
import type { CommentaryItem } from '@/utils/commentaryEngine';

type FeedFilter = 'all' | 'key' | 'score' | 'error';

interface CommentaryFeedProps {
  events?: CommentaryItem[];
  summary?: string;
  latestKeyMoment?: CommentaryItem | null;
  connected?: boolean;
}

const FILTERS: { id: FeedFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'key', label: 'Key Moments' },
  { id: 'score', label: 'Points' },
  { id: 'error', label: 'Errors' },
];

const CommentaryFeed: React.FC<CommentaryFeedProps> = ({
  events = [],
  summary,
  latestKeyMoment,
  connected = true,
}) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [autoScroll, setAutoScroll] = useState(true);
  const [userScrolled, setUserScrolled] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return events;
    if (filter === 'key') return events.filter((e) => e.isKeyMoment);
    if (filter === 'error') return events.filter((e) => e.category === 'error');
    return events.filter((e) => e.category === 'score' || e.category === 'highlight');
  }, [events, filter]);

  const newestId = events[0]?.id;

  // Since newest commentary appears at the top, keep scroll pinned to top when autoScroll is enabled
  useEffect(() => {
    if (!autoScroll || userScrolled || !listRef.current) return;
    listRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  }, [newestId, autoScroll, userScrolled]);

  const handleScroll = () => {
    if (!listRef.current) return;
    const scrolledDown = listRef.current.scrollTop > 40;
    setUserScrolled(scrolledDown);
  };

  const jumpToLatest = () => {
    setUserScrolled(false);
    setAutoScroll(true);
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="rounded-3xl border border-border bg-card overflow-hidden flex flex-col">
      {/* Header & Controls */}
      <div className="p-4 sm:p-5 border-b border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Zap className="h-4 w-4 fill-current" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground leading-tight">
                Live Commentary
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Deterministic updates from recorded match events
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!connected && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1 rounded-full">
                Reconnecting…
              </span>
            )}
            <button
              type="button"
              onClick={() => setAutoScroll((prev) => !prev)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-pressed={autoScroll}
            >
              {autoScroll ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autoScroll ? 'Pause' : 'Auto'}
            </button>
          </div>
        </div>

        {/* Factual Match Summary Banner */}
        {summary && (
          <div className="rounded-2xl bg-muted/50 border border-border px-3.5 py-2.5 text-xs font-medium text-foreground leading-relaxed">
            {summary}
          </div>
        )}

        {/* Latest Key Moment Callout */}
        {latestKeyMoment && (
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 px-3.5 py-2.5 flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Latest Key Moment · G{latestKeyMoment.game}
              </p>
              <p className="text-xs font-semibold text-foreground leading-snug">
                {latestKeyMoment.text}
              </p>
            </div>
          </div>
        )}

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter commentary">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'h-8 px-3 rounded-lg text-xs font-semibold transition-colors',
                filter === f.id
                  ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Timeline */}
      <div className="relative">
        <div
          ref={listRef}
          onScroll={handleScroll}
          className="h-[380px] overflow-y-auto overscroll-contain p-4 sm:p-5"
        >
          {filtered.length > 0 ? (
            filtered.map((event, idx) => (
              <CommentaryCard
                key={event.id}
                item={event}
                showConnector={idx !== filtered.length - 1}
              />
            ))
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 px-4">
              <Zap className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-semibold text-foreground">
                {events.length === 0 ? 'Awaiting match events' : 'No matching commentary entries'}
              </p>
              <p className="text-xs text-muted-foreground">
                {events.length === 0
                  ? 'Live commentary appears automatically as points are recorded.'
                  : 'Try switching back to All to see every rally.'}
              </p>
            </div>
          )}
        </div>

        {userScrolled && filtered.length > 0 && (
          <button
            type="button"
            onClick={jumpToLatest}
            className="absolute bottom-4 right-5 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold shadow-lg hover:bg-sky-600 transition-colors"
          >
            <ArrowUp className="h-3.5 w-3.5" /> Latest Update
          </button>
        )}
      </div>
    </div>
  );
};

export default CommentaryFeed;
