import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X, Trophy, Zap, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NotificationItem {
  id: string;
  message: string;
  time: Date;
  read: boolean;
  type: 'match_reminder' | 'match_started' | 'match_completed' | 'score' | 'tournament_next_match';
  link?: string;
}

const getStorageKey = (): string => {
  try {
    const profile = JSON.parse(localStorage.getItem('userProfile') || 'null');
    const uid = profile?._id || profile?.id;
    return uid ? `smashlive_notifications:${uid}` : 'smashlive_notifications:anon';
  } catch {
    return 'smashlive_notifications:anon';
  }
};

const loadStored = (): NotificationItem[] => {
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((n: any) => ({ ...n, time: new Date(n.time) }))
      : [];
  } catch {
    return [];
  }
};

const saveStored = (notifs: NotificationItem[]) => {
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(notifs));
  } catch {
    // ignore storage errors
  }
};

const iconForType = (type: NotificationItem['type']) => {
  if (type === 'match_reminder') return <Clock className="h-3.5 w-3.5 text-amber-500" />;
  if (type === 'match_completed') return <Trophy className="h-3.5 w-3.5 text-yellow-500" />;
  if (type === 'tournament_next_match') return <Trophy className="h-3.5 w-3.5 text-sky-500" />;
  return <Zap className="h-3.5 w-3.5 text-sky-500" />;
};

const timeAgo = (d: Date) => {
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
};

export const NotificationBell: React.FC = () => {
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(loadStored);
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);

  const unread = notifications.filter((n) => !n.read).length;

  const addNotification = (msg: string, type: NotificationItem['type'], link?: string) => {
    setNotifications((prev) => {
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const next = [
        {
          id,
          message: msg,
          time: new Date(),
          read: false,
          type,
          link,
        },
        ...prev,
      ].slice(0, 20);
      saveStored(next);
      return next;
    });
  };

  const markAllRead = () => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      saveStored(next);
      return next;
    });
  };

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.message) return;
      addNotification(detail.message, detail.type || 'match_started', detail.link);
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

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => {
          setShowNotifs((v) => !v);
          if (!showNotifs) markAllRead();
        }}
        className="relative p-2 text-foreground/60 hover:bg-muted rounded-full transition-all"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-red-500 rounded-full border-2 border-background" />
        )}
      </button>

      {showNotifs && (
        <div className="fixed left-2 right-2 top-[60px] w-auto sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:w-80 bg-card rounded-2xl shadow-2xl border border-border z-[130] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <span className="text-[10px] font-black text-foreground uppercase tracking-widest">
              Notifications
            </span>
            <button onClick={() => setShowNotifs(false)} aria-label="Close notifications">
              <X className="h-4 w-4 text-muted-foreground" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="py-8 text-center">
              <Bell className="h-6 w-6 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-[10px] font-black text-muted-foreground uppercase italic">
                No notifications yet
              </p>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (n.link) {
                      setShowNotifs(false);
                      navigate(n.link);
                    }
                  }}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors',
                    !n.read && 'bg-sky-50/50 dark:bg-sky-900/20',
                    n.link ? 'cursor-pointer hover:bg-muted' : 'cursor-default'
                  )}
                >
                  <div className="mt-0.5 shrink-0">{iconForType(n.type)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold text-foreground leading-tight">{n.message}</p>
                    <p className="text-[9px] font-black text-muted-foreground uppercase mt-1">
                      {timeAgo(n.time)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
