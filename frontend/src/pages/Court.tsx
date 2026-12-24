import React, { useState, useEffect, useCallback } from 'react';
import Navbar from '@/components/layout/Navbar';
import CourtMobileView from '@/components/dashboard/CourtMobileView';
import CourtDesktopView from '@/components/dashboard/CourtDesktopView';
import { MatchAPI, TournamentAPI, AnalyticsAPI, UserAPI } from '@/services/api';
import { AuthService } from '@/services/auth.service';
import { useSocketEvent } from '@/hooks/use-socket';
import { computeLevelProgress, type SiteStats } from '@/features/dashboard/court.types';

/**
 * Court (Dashboard route: /dashboard)
 * Owns all shared data fetching, authentication sync, and real-time Socket.IO listeners.
 * Delegates rendering to two separate presentation layers:
 *   - CourtMobileView (< md): screenshot-matched mobile app UI
 *   - CourtDesktopView (>= md): dedicated wide desktop website dashboard
 */
const Court = () => {
  const [matches, setMatches] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);
  const [recentResults, setRecentResults] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [userRank, setUserRank] = useState<number | null>(null);
  const [siteStats, setSiteStats] = useState<SiteStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);

    // 1. Seed UI immediately from localStorage
    const saved = localStorage.getItem('userProfile');
    let prof = saved ? JSON.parse(saved) : null;
    if (prof) setProfile(prof);

    // 2. Fetch fresh profile from backend and sync localStorage
    try {
      const fresh = await AuthService.getProfile();
      if (fresh) {
        const token = AuthService.getToken();
        const merged = { ...fresh, token: token || (prof?.token ?? '') };
        AuthService.setLocalSession(merged as any);
        setProfile(merged);
        prof = merged;
      }
    } catch {
      // backend unreachable — use localStorage copy
    }

    try {
      const [activeMatches, activeTourneys, analytics, completedMatches] = await Promise.all([
        MatchAPI.getAll('live'),
        TournamentAPI.getAll(),
        AnalyticsAPI.getStats(),
        MatchAPI.getAll('completed').catch(() => []),
      ]);

      // Merge with local matches — only truly live ones created in last 24h
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const localMatches = JSON.parse(localStorage.getItem('cache_matches_live') || '[]').filter(
        (m: any) =>
          m.status === 'live' &&
          !m.winner &&
          !m.matchCompleted &&
          new Date(m.createdAt || 0).getTime() > oneDayAgo
      );
      const backendIds = new Set(activeMatches.map((m: any) => m._id || m.id));
      const merged = [
        ...activeMatches,
        ...localMatches.filter((m: any) => !backendIds.has(m.id)),
      ];

      setMatches(merged.slice(0, 6));
      setTournaments(activeTourneys.slice(0, 5));
      setRecentResults((completedMatches || []).slice(0, 5));
      setSiteStats(analytics);

      // Fetch own stats if logged in
      if (prof?._id || prof?.id) {
        try {
          const s = await UserAPI.getStats(prof._id || prof.id);
          setStats(s.stats);
          try {
            const rankings = await UserAPI.getRankings('world');
            const idx = rankings.findIndex(
              (u: any) => String(u._id) === String(prof._id || prof.id)
            );
            if (idx !== -1) setUserRank(idx + 1);
          } catch {
            // rank fetch best-effort
          }
        } catch {
          // stats fetch best-effort
        }
      }
    } catch {
      // offline — keep seeded/empty state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Real-time score updates on dashboard match cards & table
  useSocketEvent('feed:score_update', (payload) => {
    setMatches((prev) =>
      prev.map((m) =>
        (m._id || m.id) === payload.matchId
          ? { ...m, current_score: payload.current_score }
          : m
      )
    );
  });

  useSocketEvent('feed:match_created', () => {
    fetchData();
  });

  useSocketEvent('feed:match_completed', (match: any) => {
    const id = match._id || match.id;
    const cached = JSON.parse(localStorage.getItem('cache_matches_live') || '[]');
    localStorage.setItem(
      'cache_matches_live',
      JSON.stringify(cached.filter((m: any) => m.id !== id && m._id !== id))
    );
    fetchData();
  });

  const rating = stats?.rankingPoints ?? profile?.rankingPoints ?? 0;
  const { level, xp } = computeLevelProgress(rating);

  const viewProps = {
    profile,
    stats,
    userRank,
    siteStats,
    matches,
    tournaments,
    recentResults,
    loading,
    rating,
    level,
    xp,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <CourtMobileView {...viewProps} />
      <CourtDesktopView {...viewProps} />
    </div>
  );
};

export default Court;
