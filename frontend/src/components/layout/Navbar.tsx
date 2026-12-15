import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, X, Trophy, Zap, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Logo from './Logo';
import { ThemeToggle } from './ThemeToggle';

interface Notification {
  id: string;
  message: string;
  time: Date;
  read: boolean;
  type: 'match_reminder' | 'match_started' | 'match_completed' | 'score' | 'tournament_next_match';
  link?: string;
}

const STORAGE_KEY = 'smashlive_notifications';

const loadStored = (): Notification[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw).map((n: any) => ({ ...n, time: new Date(n.time) }));
  } catch { return []; }
};

const saveStored = (notifs: Notification[]) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(notifs)); } catch {}
};

const Navbar = () => {
  const [isScrolled, setIsScrolled]     = useState(false);
  const [isLoggedIn, setIsLoggedIn]     = useState(false);
  const [userName, setUserName]         = useState("Athlete");
  const [userImage, setUserImage]       = useState("");
  const [showNotifs, setShowNotifs]     = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>(loadStored);
  const location = useLocation();
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);

  const unread = notifications.filter(n => !n.read).length;

  const updateNotifs = (next: Notification[]) => {
    setNotifications(next);
    saveStored(next);
  };

  const addNotification = (msg: string, type: Notification['type'], link?: string) => {
    setNotifications(prev => {
      const next = [{
        id: String(Date.now()),
        message: msg,
        time: new Date(),
        read: false,
        type,
        link,
      }, ...prev].slice(0, 20);
      saveStored(next);
      return next;
    });
  };

  const markAllRead = () => {
    setNotifications(prev => {
      const next = prev.map(n => ({ ...n, read: true }));
      saveStored(next);
      return next;
    });
  };

  // Listen for in-app notification events from use-notifications
  useEffect(() => {
    const handler = (e: any) => {
      addNotification(e.detail.message, e.detail.type || 'match_started', e.detail.link);
    };
    window.addEventListener('smashlive:notification', handler);
    return () => window.removeEventListener('smashlive:notification', handler);
  }, []);

  // Close panel when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const checkAuth = () => {
    const authStatus = localStorage.getItem('isLoggedIn') === 'true';
    setIsLoggedIn(authStatus);
    const saved = localStorage.getItem('userProfile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setUserName(parsed.name || "Athlete");
        setUserImage(parsed.avatar || parsed.image || "");
      } catch (e) { console.error("Profile error"); }
    }
  };

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    checkAuth();
    window.addEventListener('storage', checkAuth);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('storage', checkAuth);
    };
  }, [location.pathname]);

  const iconForType = (type: Notification['type']) => {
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

  return (
    <nav className={cn(
      "sticky top-0 z-[100] w-full h-[56px] flex items-center transition-all px-4 border-b",
      isScrolled
        ? "bg-background/95 backdrop-blur-md border-border shadow-sm"
        : "bg-background border-transparent"
    )}>
      <div className="w-full flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <Logo className="h-8 w-8" />
          <span className="text-[18px] font-black tracking-tighter text-foreground uppercase">
            Smash<span className="text-sky-500">Live</span>
          </span>
        </Link>

        <div className="flex items-center gap-1">
          {/* Theme toggle */}
          <ThemeToggle />

          {/* Notification bell */}
          <div className="relative" ref={panelRef}>
            <button
              onClick={() => { setShowNotifs(v => !v); if (!showNotifs) markAllRead(); }}
              className="relative p-2 text-foreground/60 hover:bg-muted rounded-full transition-all"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-red-500 rounded-full border-2 border-background" />
              )}
            </button>

            {/* Notification panel */}
            {showNotifs && (
              <div className="absolute right-0 top-10 w-80 bg-card rounded-2xl shadow-2xl border border-border z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                  <span className="text-[10px] font-black text-foreground uppercase tracking-widest">Notifications</span>
                  <button onClick={() => setShowNotifs(false)}>
                    <X className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>

                {notifications.length === 0 ? (
                  <div className="py-8 text-center">
                    <Bell className="h-6 w-6 text-muted-foreground/30 mx-auto mb-2" />
                    <p className="text-[10px] font-black text-muted-foreground uppercase italic">No notifications yet</p>
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.map(n => (
                      <div
                        key={n.id}
                        onClick={() => { if (n.link) { setShowNotifs(false); navigate(n.link); } }}
                        className={cn(
                          'flex items-start gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors',
                          !n.read && 'bg-sky-50/50 dark:bg-sky-900/20',
                          n.link ? 'cursor-pointer hover:bg-muted' : 'cursor-default'
                        )}
                      >
                        <div className="mt-0.5 shrink-0">{iconForType(n.type)}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-bold text-foreground leading-tight">{n.message}</p>
                          <p className="text-[9px] font-black text-muted-foreground uppercase mt-1">{timeAgo(n.time)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {isLoggedIn ? (
            <Link to="/player/me">
              <Avatar className="h-8 w-8 border-2 border-border shadow-sm">
                <AvatarImage src={userImage} />
                <AvatarFallback className="text-[10px] font-black bg-muted text-foreground">
                  {userName.split(' ').map(n => n[0]).join('').toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </Link>
          ) : (
            <Link to="/login" className="text-[12px] font-black text-foreground uppercase tracking-wider bg-muted px-4 py-2 rounded-lg hover:bg-muted/80 transition-colors">
              Login
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
