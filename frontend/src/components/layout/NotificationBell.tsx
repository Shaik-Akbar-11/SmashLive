import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, Trophy, Zap, Clock, UserPlus, CheckCheck, Users, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NotificationAPI } from '@/services/api';
import { AuthService } from '@/services/auth.service';

export interface NotificationItem {
  _id: string;
  type: string;
  title?: string;
  message: string;
  link?: string;
  metadata?: {
    opponents?: Array<{ userId?: string; name: string; smashId?: string }>;
    tournamentId?: string;
    matchId?: string;
    invitationId?: string;
    followerId?: string;
    followerSmashId?: string;
  };
  readAt?: string | null;
  createdAt: string;
}

const iconForType = (type: string) => {
  if (type === 'new_follower') return <UserPlus className="h-4 w-4 text-sky-500" />;
  if (type === 'followed_player_activity') return <Users className="h-4 w-4 text-indigo-500" />;
  if (type === 'match_reminder' || type === 'reschedule_requested') return <Clock className="h-4 w-4 text-amber-500" />;
  if (type === 'result_dispute' || type === 'registration_rejected' || type === 'match_cancelled') {
    return <AlertTriangle className="h-4 w-4 text-rose-500" />;
  }
  if (
    type === 'draw_published' ||
    type === 'next_round_qualified' ||
    type === 'opponent_confirmed' ||
    type === 'tournament_completed' ||
    type === 'registration_approved' ||
    type === 'walkover_declared'
  ) {
    return <Trophy className="h-4 w-4 text-amber-500" />;
  }
  return <Zap className="h-4 w-4 text-sky-500" />;
};

const timeAgo = (iso: string) => {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};

export const NotificationBell: React.FC = () => {
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);

  const isAuth = AuthService.isLoggedIn() && Boolean(AuthService.getToken());

  const loadNotifications = useCallback(async () => {
    if (!AuthService.isLoggedIn() || !AuthService.getToken()) return;
    setLoading(true);
    try {
      const res = await NotificationAPI.list(false, 1, 25);
      setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
      setUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : 0);
    } catch {
      // Keep previous list on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuth) loadNotifications();
  }, [isAuth, loadNotifications]);

  // Listen for real-time private notifications from useNotifications hook
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.message) return;
      const item: NotificationItem = {
        _id: detail._id || `rt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: detail.type || 'match_scheduled',
        title: detail.title,
        message: detail.message,
        link: detail.link,
        metadata: detail.metadata || {},
        readAt: null,
        createdAt: detail.createdAt || new Date().toISOString(),
      };
      setNotifications((prev) => {
        if (prev.some((p) => p._id === item._id)) return prev;
        return [item, ...prev].slice(0, 30);
      });
      setUnreadCount((c) => c + 1);
    };
    window.addEventListener('smashlive:notification', handler);
    return () => window.removeEventListener('smashlive:notification', handler);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
    setUnreadCount(0);
    if (isAuth) {
      await NotificationAPI.markAllRead().catch(() => {});
    }
  };

  const handleItemClick = async (n: NotificationItem) => {
    if (!n.readAt) {
      setNotifications((prev) => prev.map((item) => (item._id === n._id ? { ...item, readAt: new Date().toISOString() } : item)));
      setUnreadCount((c) => Math.max(0, c - 1));
      if (isAuth && !n._id.startsWith('rt-')) {
        NotificationAPI.markRead(n._id).catch(() => {});
      }
    }
    // Always resolve match invitations via stable invitationId so already-sent notifications survive token resends
    const targetLink =
      n.type === 'match_invitation' && n.metadata?.invitationId
        ? `/invitations/${n.metadata.invitationId}`
        : n.link;
    if (targetLink) {
      setShowNotifs(false);
      navigate(targetLink);
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          const next = !showNotifs;
          setShowNotifs(next);
          if (next && isAuth) loadNotifications();
        }}
        className="relative p-2 text-foreground/70 hover:bg-muted rounded-full transition-colors"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-background tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {showNotifs && (
        <div className="fixed left-2 right-2 top-[60px] w-auto sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:w-96 bg-card rounded-2xl shadow-xl border border-border z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border gap-2">
            <span className="text-xs font-semibold text-foreground">
              Notifications {unreadCount > 0 && <span className="text-sky-600 dark:text-sky-400">({unreadCount})</span>}
            </span>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 px-2 py-1 rounded-lg flex items-center gap-1"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNotifs(false)}
                aria-label="Close notifications"
                className="p-1 rounded-lg hover:bg-muted transition-colors"
              >
                <X className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
          </div>

          {!isAuth ? (
            <div className="py-8 px-4 text-center space-y-2">
              <Bell className="h-6 w-6 text-muted-foreground/50 mx-auto" />
              <p className="text-xs text-muted-foreground">Sign in to receive draw, match, and follower notifications.</p>
              <button
                type="button"
                onClick={() => { setShowNotifs(false); navigate('/login'); }}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Sign in →
              </button>
            </div>
          ) : loading && notifications.length === 0 ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-muted animate-pulse" />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-10 text-center">
              <Bell className="h-6 w-6 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-xs font-medium text-muted-foreground">No notifications yet</p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              {notifications.map((n) => {
                const opponents = Array.isArray(n.metadata?.opponents) ? n.metadata!.opponents! : [];
                const tId = n.metadata?.tournamentId;
                return (
                  <div
                    key={n._id}
                    onClick={() => handleItemClick(n)}
                    className={cn(
                      'flex items-start gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors cursor-pointer hover:bg-muted/60',
                      !n.readAt && 'bg-sky-500/10'
                    )}
                  >
                    <div className="mt-0.5 shrink-0">{iconForType(n.type)}</div>
                    <div className="flex-1 min-w-0 space-y-1">
                      {n.title && (
                        <p className="text-xs font-bold text-foreground leading-tight">{n.title}</p>
                      )}
                      <p className="text-xs text-muted-foreground leading-snug">{n.message}</p>

                      {/* Quick Opponent Profile & Bracket action chips */}
                      {(opponents.length > 0 || tId) && (
                        <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                          {opponents.map((opp, idx) => {
                            const profileKey = opp.smashId || opp.userId;
                            if (!profileKey) return null;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setShowNotifs(false);
                                  navigate(`/player/${profileKey}`);
                                }}
                                className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-background border border-border text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
                              >
                                {opp.name} profile
                              </button>
                            );
                          })}
                          {tId && (
                            <button
                              type="button"
                              onClick={() => {
                                setShowNotifs(false);
                                navigate(`/tournament/${tId}`);
                              }}
                              className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-background border border-border text-foreground hover:bg-muted"
                            >
                              Bracket
                            </button>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-muted-foreground/80 tabular-nums">{timeAgo(n.createdAt)}</p>
                    </div>
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-sky-500 shrink-0 mt-1.5" />}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
