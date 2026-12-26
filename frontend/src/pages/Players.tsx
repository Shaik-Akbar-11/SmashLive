import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Search, Users, UserPlus, UserCheck, MapPin, Loader2, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PlayerAPI, UserAPI } from '@/services/api';
import { AuthService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { cn, safeJsonParse } from '@/lib/utils';
import { showError, showSuccess } from '@/utils/toast';

const PAGE_SIZE = 24;

const PlayerGridSkeleton = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
    {Array.from({ length: 10 }).map((_, i) => (
      <div key={i} className="app-card p-5 space-y-4 animate-pulse">
        <div className="flex flex-col items-center gap-3">
          <div className="h-14 w-14 rounded-full bg-muted" />
          <div className="h-4 w-28 rounded bg-muted" />
          <div className="h-3 w-20 rounded bg-muted" />
        </div>
        <div className="h-9 rounded-xl bg-muted" />
      </div>
    ))}
  </div>
);

const Players = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('org') || searchParams.get('venue') || searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [sort, setSort] = useState<'rating' | 'matchesPlayed' | 'recent' | 'name'>('rating');
  const [followingOnly, setFollowingOnly] = useState(false);

  const [players, setPlayers] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState<Record<string, boolean>>({});
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  const abortRef = useRef<AbortController | null>(null);
  const myId = safeJsonParse<any>(localStorage.getItem('userProfile'), {})?._id || '';
  const isLoggedIn = AuthService.isLoggedIn() && Boolean(AuthService.getToken());

  // Debounce search input (280ms)
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 280);
    return () => window.clearTimeout(t);
  }, [query]);

  const fetchPlayers = useCallback(
    async (nextPage: number, append: boolean) => {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await PlayerAPI.discover(
          {
            search: debouncedQuery || undefined,
            sort,
            following: followingOnly || undefined,
            page: nextPage,
            limit: PAGE_SIZE,
          },
          ctrl.signal
        );
        const rows = Array.isArray(res?.data) ? res.data : [];
        setPlayers((prev) => (append ? [...prev, ...rows] : rows));
        setPage(nextPage);
        setTotal(res?.pagination?.total ?? rows.length);
        setHasMore(Boolean(res?.pagination?.hasMore));

        // Seed follow state directly from API payload when authenticated
        setFollowingMap((prev) => {
          const next = append ? { ...prev } : {};
          rows.forEach((p: any) => {
            if (typeof p.isFollowing === 'boolean') next[String(p._id)] = p.isFollowing;
          });
          return next;
        });
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        setError(e?.message || 'Unable to load players.');
      } finally {
        if (!ctrl.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQuery, sort, followingOnly]
  );

  useEffect(() => {
    fetchPlayers(1, false);
    return () => abortRef.current?.abort();
  }, [fetchPlayers]);

  const handleToggleFollow = async (e: React.MouseEvent, target: any) => {
    e.stopPropagation();
    e.preventDefault();

    if (!isLoggedIn) {
      navigate('/login', { state: { from: '/players' } });
      return;
    }

    const targetId = String(target._id);
    if (!targetId || followBusy[targetId] || targetId === String(myId)) return;

    const prevState = Boolean(followingMap[targetId]);
    // Optimistic UI update
    setFollowingMap((m) => ({ ...m, [targetId]: !prevState }));
    setFollowBusy((b) => ({ ...b, [targetId]: true }));

    try {
      const res = await UserAPI.toggleFollow(targetId);
      setFollowingMap((m) => ({ ...m, [targetId]: Boolean(res.following) }));
      if (followingOnly && !res.following) {
        setPlayers((list) => list.filter((item) => String(item._id) !== targetId));
        setTotal((t) => Math.max(0, t - 1));
      }
      showSuccess(res.following ? `Following ${target.name}` : `Unfollowed ${target.name}`);
    } catch (err: any) {
      // Rollback on failure
      setFollowingMap((m) => ({ ...m, [targetId]: prevState }));
      showError(err?.message || 'Could not update follow status.');
    } finally {
      setFollowBusy((b) => ({ ...b, [targetId]: false }));
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-32 md:pb-12">
      <Navbar />
      <main className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        {/* Header & Search */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-500" />
              <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Player Discovery</span>
            </div>
            <h1 className="text-3xl font-bold text-foreground tracking-tight leading-none">
              Players {total > 0 && <span className="text-base font-medium text-muted-foreground tabular-nums">({total})</span>}
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <input
                placeholder="Search name, username, Smash ID..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search players"
                className="w-full h-10 pl-10 pr-4 bg-card border border-border rounded-xl font-medium text-sm text-foreground placeholder:text-muted-foreground focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 outline-none transition-all"
              />
            </div>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as any)}
              aria-label="Sort players"
              className="h-10 px-3 rounded-xl bg-card border border-border text-xs font-semibold text-foreground outline-none focus:border-sky-500"
            >
              <option value="rating">Highest Rating</option>
              <option value="matchesPlayed">Most Active</option>
              <option value="recent">Newest Players</option>
              <option value="name">Name (A–Z)</option>
            </select>

            {isLoggedIn && (
              <button
                type="button"
                onClick={() => setFollowingOnly((v) => !v)}
                className={cn(
                  'h-10 px-3.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap',
                  followingOnly
                    ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white border-transparent'
                    : 'bg-card border-border text-foreground hover:bg-muted'
                )}
              >
                Following
              </button>
            )}
          </div>
        </div>

        {/* Error state */}
        {error && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
            <span className="text-xs text-rose-700 dark:text-rose-300">{error}</span>
            <Button variant="outline" size="sm" onClick={() => fetchPlayers(1, false)} className="h-8 text-xs gap-1">
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </Button>
          </div>
        )}

        {/* Responsive Player Card Grid: 1-2 mobile, 3 tablet, 4 desktop, 5 2xl */}
        {loading ? (
          <PlayerGridSkeleton />
        ) : players.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-border rounded-2xl bg-card space-y-2">
            <Users className="h-8 w-8 text-muted-foreground/40 mx-auto" />
            <p className="text-sm font-medium text-foreground">
              {followingOnly ? 'You are not following any players yet' : 'No players found'}
            </p>
            <p className="text-xs text-muted-foreground">
              {followingOnly ? 'Browse all players and tap Follow to track their journey.' : 'Try a different name, Smash ID, or filter.'}
            </p>
            {followingOnly && (
              <Button variant="outline" size="sm" onClick={() => setFollowingOnly(false)} className="mt-2 rounded-xl text-xs">
                Show All Players
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4">
              {players.map((p) => {
                const pid = String(p._id || '');
                const isSelf = myId && pid === String(myId);
                const isFollowing = Boolean(followingMap[pid]);
                const busy = Boolean(followBusy[pid]);
                const location = [p.club, p.state].filter(Boolean).join(' · ');

                return (
                  <article
                    key={pid}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/player/${p.smashId || pid}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/player/${p.smashId || pid}`);
                      }
                    }}
                    className="app-card p-5 flex flex-col justify-between gap-4 cursor-pointer hover:border-sky-500/50 hover:shadow-md transition-all group focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    <div className="flex flex-col items-center text-center gap-2.5">
                      {p.avatar ? (
                        <img
                          src={p.avatar}
                          alt={p.name}
                          loading="lazy"
                          className="h-16 w-16 rounded-full object-cover border-2 border-border group-hover:border-sky-500 transition-colors"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-bold text-xl uppercase group-hover:bg-sky-500 group-hover:text-white transition-colors">
                          {(p.name || '?')[0]}
                        </div>
                      )}

                      <div className="w-full min-w-0 space-y-0.5">
                        <h2 className="text-sm font-bold text-foreground truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                          {p.name}
                        </h2>
                        {location && (
                          <p className="text-[11px] text-muted-foreground truncate inline-flex items-center justify-center gap-1 max-w-full">
                            <MapPin className="h-3 w-3 shrink-0 text-sky-500" />
                            <span className="truncate">{location}</span>
                          </p>
                        )}
                      </div>

                      {/* Single primary stat: Smash Rating */}
                      <div className="pt-1">
                        <p className="text-2xl font-bold text-foreground font-mono tabular-nums leading-none">
                          {p.rankingPoints ?? 0}
                        </p>
                        <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Smash Rating</p>
                      </div>
                    </div>

                    {isSelf ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate('/player/me');
                        }}
                        className="w-full h-9 rounded-xl text-xs font-semibold"
                      >
                        View My Profile
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant={isFollowing ? 'outline' : 'default'}
                        disabled={busy}
                        onClick={(e) => handleToggleFollow(e, p)}
                        className={cn(
                          'w-full h-9 rounded-xl text-xs font-semibold gap-1.5',
                          !isFollowing && 'bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white'
                        )}
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isFollowing ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-500" /> Following
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" /> Follow
                          </>
                        )}
                      </Button>
                    )}
                  </article>
                );
              })}
            </div>

            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={() => fetchPlayers(page + 1, true)}
                  disabled={loadingMore}
                  className="h-10 px-6 rounded-xl text-xs font-semibold gap-2"
                >
                  {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Load More Players
                </Button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default Players;
