import React from 'react';
import { TrendingUp } from 'lucide-react';

interface SmashRatingProps {
  rating?: number;
  level?: number;
  xp?: number;
  rank?: number | string;
  ratingChange?: number;
}

const SmashRating: React.FC<SmashRatingProps> = ({
  rating = 0,
  level = 1,
  xp = 0,
  rank,
  ratingChange,
}) => {
  const clampedXp = Math.max(0, Math.min(100, xp));

  return (
    <div className="bg-[#0B1F3A] rounded-2xl p-5 text-white border border-white/10 shadow-sm">
      <div className="flex justify-between items-start gap-4 mb-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-sky-300">Smash Rating</p>
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-3xl font-bold tracking-tight tabular-nums leading-none">
              {rating}
            </h2>
            {ratingChange !== undefined && ratingChange !== 0 && (
              <span
                className={`text-xs font-semibold inline-flex items-center gap-0.5 tabular-nums ${
                  ratingChange > 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                {ratingChange > 0 ? `+${ratingChange}` : ratingChange}
              </span>
            )}
          </div>
        </div>
        <div className="text-right space-y-0.5">
          <p className="text-xs font-medium text-slate-300">Rank</p>
          <p className="text-lg font-bold text-white tabular-nums leading-none">
            {rank ? `#${rank}` : '—'}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-xs font-medium">
          <span className="text-sky-300">Level {level}</span>
          <span className="text-slate-300 tabular-nums">
            {clampedXp}% to Level {level + 1}
          </span>
        </div>
        <div
          className="h-2 w-full bg-white/15 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={clampedXp}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progress to Level ${level + 1}`}
        >
          <div
            className="h-full bg-sky-400 rounded-full transition-[width] duration-200"
            style={{ width: `${clampedXp}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default SmashRating;
