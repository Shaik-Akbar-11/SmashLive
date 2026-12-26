import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import ProfileHero from '@/components/profile/ProfileHero';
import PerformanceStats from '@/components/profile/PerformanceStats';
import TournamentSection from '@/components/profile/TournamentSection';
import AnalyticsSection from '@/components/profile/AnalyticsSection';
import AchievementSection from '@/components/profile/AchievementSection';
import HeadToHeadSection from '@/components/profile/HeadToHeadSection';
import { Activity, BarChart3, Trophy, Award, Loader2, Flame, History, UserPlus, UserCheck, Swords } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import { BackButton } from '@/components/layout/BackButton';
import { useSmartBack } from '@/hooks/use-smart-back';
import { cn } from '@/lib/utils';
import { UserAPI } from '@/services/api';
import { AuthService } from '@/services/auth.service';
import { useSocketEvent } from '@/hooks/use-socket';
import { ProfileSkeleton, StatCardSkeleton } from '@/components/ui/skeleton-cards';
import { showSuccess, showError } from '@/utils/toast';

const PlayerProfile = () => {
  const { id }       = useParams<{ id: string }>();
  const navigate     = useNavigate();
  const goBack       = useSmartBack('/players');
  const [activeTab, setActiveTab]     = useState('performance');
  const [loading, setLoading]         = useState(true);
  const [profileData, setProfileData] = useState<any>(null);
  const [stats, setStats]             = useState<any>(null);
  const [matchHistory, setMatchHistory] = useState<any[]>([]);
  const [tournaments, setTournaments]   = useState<any[]>([]);
  const [badges, setBadges]             = useState<any[]>([]);
  const [badgeCatalog, setBadgeCatalog] = useState<any[]>([]);
  const [isFollowing, setIsFollowing]   = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followLoading, setFollowLoading]   = useState(false);
  const [currentUserId, setCurrentUserId]   = useState<string | null>(null);
  const [playerRank, setPlayerRank]         = useState<number | null>(null);

  const savedProfile = JSON.parse(localStorage.getItem('userProfile') || 'null');
  const isMe = !id || id === 'me';

  // Fetch the actual logged-in user's ID from the server to avoid stale localStorage
  useEffect(() => {
    AuthService.getProfile().then(p => {
      if (p?._id) setCurrentUserId(p._id);
      else setCurrentUserId(savedProfile?._id || savedProfile?.id || null);
    }).catch(() => {
      setCurrentUserId(savedProfile?._id || savedProfile?.id || null);
    });
  }, []);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const profileId = isMe ? (savedProfile?._id || savedProfile?.id) : id;

      if (!profileId) {
        // Not logged in or no id — show local profile only
        if (savedProfile) setProfileData(savedProfile);
        setLoading(false);
        return;
      }

      const result = await UserAPI.getStats(profileId);
      setProfileData(result.user);
      setStats(result.stats);
      setMatchHistory(result.matchHistory || []);
      setTournaments(result.tournaments || []);
      setBadges(result.badges || []);
      setBadgeCatalog(result.badgeCatalog || []);

      // Fetch world rank
      try {
        const rankings = await UserAPI.getRankings('world');
        const idx = rankings.findIndex((u: any) => String(u._id) === String(profileId));
        if (idx !== -1) setPlayerRank(idx + 1);
      } catch {
        // best-effort rank fetch
      }

      setFollowersCount(result.user?.followers?.length ?? 0);
    } catch {
      // Fallback to basic user fetch
      try {
        const uid = isMe ? (savedProfile?._id || savedProfile?.id) : id;
        if (uid) {
          const u = await UserAPI.getById(uid!);
          setProfileData(u);
        } else if (savedProfile) {
          setProfileData(savedProfile);
        }
      } catch {
        if (savedProfile && isMe) setProfileData(savedProfile);
      }
    } finally {
      setLoading(false);
    }
  }, [id, isMe]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  // Separate follow-state check so profile stats & rankings are only fetched once on mount
  useEffect(() => {
    const profileId = profileData?._id;
    const myId = currentUserId || savedProfile?._id || savedProfile?.id;
    if (!isMe && myId && profileId && String(profileId) !== String(myId)) {
      UserAPI.getFollowing(myId)
        .then(myFollowing => {
          setIsFollowing(myFollowing.some((u: any) => String(u._id) === String(profileId)));
        })
        .catch(() => {});
    }
  }, [currentUserId, profileData?._id, isMe]);

  // Re-fetch when a match involving this player completes
  useSocketEvent('feed:match_completed', (match) => {
    const str  = JSON.stringify(match.players || '').toLowerCase();
    const myId = profileData?._id || profileData?.id || id;
    const myName = (profileData?.name || '').toLowerCase();
    if (myId && (str.includes(String(myId)) || (myName && str.includes(myName)))) {
      fetchProfile();
    }
  });

  const handleFollow = async () => {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    if (!isLoggedIn) { showError('Login to follow athletes'); return; }
    if (!profileData?._id) return;
    setFollowLoading(true);
    try {
      const res = await UserAPI.toggleFollow(profileData._id);
      setIsFollowing(res.following);
      setFollowersCount(res.followersCount);
      showSuccess(res.following ? 'Following!' : 'Unfollowed');
    } catch (err: unknown) {
      showError(err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' ? err.message || 'Failed' : 'Failed');
    } finally {
      setFollowLoading(false);
    }
  };

  const tabs = [
    { id: 'performance', label: 'Stats',    icon: Activity },
    { id: 'history',     label: 'Matches',  icon: Trophy },
    { id: 'h2h',         label: 'H2H',      icon: Swords },
    { id: 'analytics',   label: 'Tech',     icon: BarChart3 },
    { id: 'badges',      label: 'Awards',   icon: Award },
  ];

  if (loading) return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <div className="container max-w-lg px-4 py-6 space-y-6">
        <ProfileSkeleton />
        <StatCardSkeleton />
      </div>
    </div>
  );

  if (!profileData) return (
    <div className="h-screen flex flex-col items-center justify-center bg-slate-50 gap-4">
      <p className="font-black text-slate-400 uppercase text-[10px] tracking-widest">Profile not found</p>
      <Button onClick={goBack} className="bg-[#0B1F3A] text-white rounded-xl font-black uppercase text-[10px]">
        Back to Players
      </Button>
    </div>
  );

  const myId = currentUserId || savedProfile?._id || savedProfile?.id;
  const isOwnProfile = isMe || (
    !!myId && !!profileData?._id && String(profileData._id) === String(myId)
  );
  const winRate = stats?.winRate ?? (
    (profileData?.matchesPlayed > 0)
      ? `${Math.round((profileData.matchesWon / profileData.matchesPlayed) * 100)}%`
      : '0%'
  );
  const streak = stats?.currentStreak ?? profileData?.currentStreak ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 text-[#0B1F3A] pb-32 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        {!isOwnProfile && (
          <div className="md:hidden">
            <BackButton fallback="/players" />
          </div>
        )}

        <div className="md:grid md:grid-cols-12 md:gap-6 md:items-start space-y-6 md:space-y-0">
          {/* Left column: Hero + quick actions + stats */}
          <div className="md:col-span-4 space-y-4">
            <ProfileHero profile={{ ...profileData, winRate, rank: playerRank ? `#${playerRank}` : '—' }} isOwnProfile={isOwnProfile} />

            {/* Quick action */}
            <div className="flex gap-2">
              <Button
                onClick={() => navigate(`/smashed?player=${encodeURIComponent(profileData?.name || '')}`)}
                className="flex-1 h-14 bg-[#0B1F3A] text-white rounded-2xl font-black text-[11px] uppercase tracking-widest gap-2 shadow-xl border-none"
              >
                <History className="h-4 w-4" /> Match History
              </Button>
              {!isOwnProfile && (
                <>
                  <Button
                    onClick={() => setActiveTab('h2h')}
                    variant="outline"
                    className="h-14 px-4 rounded-2xl bg-white border-slate-200 text-[#0B1F3A] dark:text-foreground font-black text-[10px] uppercase tracking-wider gap-1.5"
                    title="Head-to-Head"
                  >
                    <Swords className="h-4 w-4 text-sky-500" /> H2H
                  </Button>
                  <Button
                    onClick={handleFollow}
                    disabled={followLoading}
                    variant={isFollowing ? 'default' : 'outline'}
                    className={cn(
                      'h-14 w-14 p-0 rounded-2xl transition-all',
                      isFollowing
                        ? 'bg-sky-500 text-white border-sky-500 hover:bg-sky-600'
                        : 'bg-white border-slate-200 text-sky-500 hover:bg-sky-50'
                    )}
                  >
                    {followLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isFollowing ? (
                      <UserCheck className="h-5 w-5" />
                    ) : (
                      <UserPlus className="h-5 w-5" />
                    )}
                  </Button>
                </>
              )}
            </div>

            {/* Quick stats bar */}
            <div className="app-card flex divide-x divide-border">
              <div className="flex-1 p-3 text-center">
                <p className="text-xs font-medium text-muted-foreground">Matches</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">{stats?.matchesPlayed ?? profileData?.matchesPlayed ?? 0}</p>
              </div>
              <div className="flex-1 p-3 text-center">
                <p className="text-xs font-medium text-muted-foreground">Streak</p>
                <p className={cn('text-base font-bold tabular-nums flex items-center justify-center gap-1 mt-0.5', streak > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
                  <Flame className="h-3.5 w-3.5" />
                  {streak >= 0 ? `${streak}W` : `${Math.abs(streak)}L`}
                </p>
              </div>
              <div className="flex-1 p-3 text-center">
                <p className="text-xs font-medium text-muted-foreground">Win Rate</p>
                <p className="text-base font-bold text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">{winRate}</p>
              </div>
              <div className="flex-1 p-3 text-center">
                <p className="text-xs font-medium text-muted-foreground">Followers</p>
                <p className="text-base font-bold text-foreground tabular-nums mt-0.5">{followersCount}</p>
              </div>
            </div>

            {/* Earned tags */}
            {badges.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {badges.slice(0, 6).map(b => (
                  <button
                    key={b.id}
                    onClick={() => setActiveTab('badges')}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider border transition-colors hover:opacity-90',
                      b.tier === 'gold'   ? 'bg-amber-50 text-amber-700 border-amber-200' :
                      b.tier === 'silver' ? 'bg-slate-100 text-slate-700 border-slate-300' :
                      b.tier === 'bronze' ? 'bg-orange-50 text-orange-700 border-orange-200' :
                      'bg-sky-50 text-sky-600 border-sky-200'
                    )}
                  >
                    <span>{b.emoji || '🎖️'}</span>
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right column: Tabs & content */}
          <div className="md:col-span-8 space-y-5">
            {/* Tabs */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex items-center gap-2 px-5 py-2.5 rounded-xl transition-all whitespace-nowrap',
                    activeTab === tab.id
                      ? 'bg-[#0B1F3A] text-white shadow-lg'
                      : 'bg-white text-slate-400 border border-slate-100'
                  )}
                >
                  <tab.icon className="h-3.5 w-3.5" />
                  <span className="text-[10px] font-black uppercase tracking-widest">{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Tab content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="min-h-[400px]"
              >
                {activeTab === 'performance' && <PerformanceStats stats={stats || profileData} />}
                {activeTab === 'history' && (
                  <TournamentSection matchHistory={matchHistory} tournaments={tournaments} />
                )}
                {activeTab === 'h2h' && profileData?._id && (
                  <HeadToHeadSection
                    basePlayerId={isOwnProfile ? profileData._id : (myId || profileData._id)}
                    basePlayerName={
                      !isOwnProfile && myId && savedProfile?.name
                        ? savedProfile.name
                        : profileData.name || 'Player'
                    }
                    defaultOpponentId={!isOwnProfile && myId ? profileData._id : undefined}
                  />
                )}
                {activeTab === 'analytics' && <AnalyticsSection stats={stats || profileData} />}
                {activeTab === 'badges' && <AchievementSection badges={badges} catalog={badgeCatalog} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
};

export default PlayerProfile;
