import React from 'react';
import { Button } from '@/components/ui/button';
import { Share2, Edit3, LogOut, Flag, MapPin } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { showSuccess, showError } from '@/utils/toast';
import { copyToClipboard } from '@/utils/share';
import { getPlayerProfileUrl } from '@/utils/publicUrl';
import { cn } from '@/lib/utils';
import { AuthService } from '@/services/auth.service';

interface ProfileHeroProps {
  className?: string;
  profile: {
    _id?: string;
    name: string;
    country: string;
    state: string;
    image?: string;
    avatar?: string;
    smash_id?: string;
    smashId?: string;
    rank?: string | number;
    points?: number;
    matchesPlayed?: number;
    matchesWon?: number;
    rankingPoints?: number;
    winRate?: string;
  };
  isOwnProfile?: boolean;
}

const ProfileHero: React.FC<ProfileHeroProps> = ({ profile, isOwnProfile, className }) => {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await AuthService.logoutAsync();
    navigate('/');
  };

  const name = profile?.name || 'Athlete';
  const smashId = profile?.smash_id || profile?.smashId || '';
  const country = profile?.country || 'India';
  const state = profile?.state || 'Regional';
  const played = profile?.matchesPlayed ?? 0;
  const won = profile?.matchesWon ?? 0;
  const computedWinRate =
    profile?.winRate ?? (played > 0 ? `${Math.round((won / played) * 100)}%` : '0%');

  return (
    <div className={cn('bg-card rounded-2xl border border-border p-4 flex flex-col justify-between gap-3.5', className)}>
      <div className="flex items-center gap-3.5">
        <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#0B1F3A] dark:bg-sky-500/20 border-2 border-border overflow-hidden flex items-center justify-center shrink-0">
          {profile?.image || profile?.avatar ? (
            <img src={profile.image || profile.avatar} className="w-full h-full object-cover" alt={name} />
          ) : (
            <span className="text-lg font-bold text-white dark:text-sky-300">
              {name[0]?.toUpperCase() || 'A'}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-0.5">
          <h1 className="text-lg font-bold tracking-tight text-foreground leading-tight truncate">
            {name}
          </h1>
          {smashId && (
            <p className="text-sky-600 dark:text-sky-400 font-mono text-xs font-semibold">
              {smashId}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Flag className="h-3 w-3 text-sky-500 shrink-0" /> {country}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-sky-500 shrink-0" /> {state}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 border-y border-border py-2.5">
        {[
          { label: 'Rank', val: profile?.rank ?? '—', color: 'text-foreground' },
          { label: 'Win Rate', val: computedWinRate, color: 'text-sky-600 dark:text-sky-400' },
          { label: 'Points', val: profile?.rankingPoints ?? profile?.points ?? 0, color: 'text-foreground' },
        ].map((s) => (
          <div key={s.label} className="text-center">
            <p className="text-[11px] font-medium text-muted-foreground">{s.label}</p>
            <p className={cn('text-base font-bold tabular-nums leading-tight mt-0.5', s.color)}>{s.val}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <Button
          onClick={async () => {
            const playerId = smashId || profile?._id;
            const shareUrl = playerId
              ? getPlayerProfileUrl(String(playerId))
              : window.location.href;
            const ok = await copyToClipboard(shareUrl);
            if (ok) showSuccess('Profile link copied!');
            else showError('Unable to copy link');
          }}
          variant="outline"
          className="flex-1 h-9 rounded-xl border-border text-xs font-semibold"
        >
          <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share
        </Button>
        {isOwnProfile && (
          <>
            <Link to="/player/edit" className="flex-1">
              <Button variant="outline" className="w-full h-9 rounded-xl border-border text-xs font-semibold">
                <Edit3 className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            </Link>
            <Button
              onClick={handleSignOut}
              variant="ghost"
              aria-label="Sign out"
              title="Sign out"
              className="h-9 w-9 p-0 rounded-xl text-red-500 hover:bg-red-500/10"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

export default ProfileHero;
