import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Radio, Plus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import GlobalSearch from '@/components/dashboard/GlobalSearch';
import { ThemeToggle } from '../ThemeToggle';
import { NotificationBell } from '../NotificationBell';
import { getRouteMeta, isSubRoute } from '../navConfig';
import { BackButton } from '../BackButton';

interface DesktopHeaderProps {
  isLoggedIn: boolean;
  userName: string;
  userImage: string;
}

export const DesktopHeader: React.FC<DesktopHeaderProps> = ({
  isLoggedIn,
  userName,
  userImage,
}) => {
  const location = useLocation();
  const meta = getRouteMeta(location.pathname);
  const showBack = isSubRoute(location.pathname);
  const initials = userName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'A';

  return (
    <header className="hidden md:flex sticky top-0 z-[60] h-[76px] shrink-0 items-center justify-between gap-6 px-6 lg:px-8 xl:px-10 border-b border-border bg-background shadow-sm">
      {/* Left: Smart back button (sub-pages) + Page title & context */}
      <div className="min-w-0 shrink-0 py-1 flex items-center gap-3">
        {showBack && <BackButton iconOnly className="h-10 w-10" />}
        <div className="min-w-0">
          <h1 className="text-2xl font-black tracking-tight text-foreground uppercase italic leading-tight pr-1">
            {meta.title}
          </h1>
          <p className="text-[13px] font-medium text-muted-foreground mt-0.5 truncate">
            {meta.subtitle}
          </p>
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="min-w-0 flex-1 max-w-2xl hidden lg:block">
        <GlobalSearch compact />
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <Link
          to="/live-match/active"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-border bg-card hover:bg-muted transition-colors text-xs font-black uppercase tracking-wider text-foreground"
        >
          <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
          <Radio className="h-3.5 w-3.5 text-red-500 hidden xl:block" />
          Live Feed
        </Link>

        {isLoggedIn && (
          <Link to="/tournaments/create" className="hidden xl:block">
            <Button
              size="sm"
              variant="outline"
              className="h-9 rounded-xl font-black text-xs uppercase tracking-wider gap-1.5 border-border"
            >
              <Plus className="h-3.5 w-3.5 text-sky-500" />
              New Tourney
            </Button>
          </Link>
        )}

        <div className="h-5 w-px bg-border mx-1" />

        <ThemeToggle />
        <NotificationBell />

        {isLoggedIn ? (
          <Link
            to="/player/me"
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-muted transition-colors"
          >
            <Avatar className="h-8 w-8 border border-border">
              <AvatarImage src={userImage} />
              <AvatarFallback className="text-[10px] font-black bg-[#0B1F3A] text-sky-400">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground hidden xl:inline max-w-[120px] truncate">
              {userName.split(' ')[0]}
            </span>
          </Link>
        ) : (
          <Link to="/login">
            <Button size="sm" className="h-9 px-4 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white font-black text-xs uppercase tracking-wider">
              Login
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
};

export default DesktopHeader;
