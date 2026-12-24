import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  LogIn,
  Radio,
  Swords,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { AuthService } from '@/services/auth.service';
import Logo from '../Logo';
import { DESKTOP_NAV_SECTIONS, isNavItemActive } from '../navConfig';

interface DesktopSidebarProps {
  isLoggedIn: boolean;
  userName: string;
  userImage: string;
  smashId?: string;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  isLoggedIn,
  userName,
  userImage,
  smashId,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);

  const initials = userName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'A';

  const handleLogout = async () => {
    await AuthService.logoutAsync();
    navigate('/login');
  };

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col sticky top-0 h-screen shrink-0 border-r border-border bg-card transition-[width] duration-200 z-40 select-none',
        collapsed ? 'w-[76px]' : 'w-[256px]'
      )}
    >
      {/* Brand header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-border shrink-0">
        <Link
          to={isLoggedIn ? '/dashboard' : '/'}
          className={cn('flex items-center gap-2.5 overflow-hidden', collapsed && 'justify-center w-full')}
        >
          <Logo className="h-9 w-9 shrink-0" />
          {!collapsed && (
            <div className="leading-none">
              <span className="text-[19px] font-black tracking-tighter text-foreground uppercase">
                Smash<span className="text-sky-500">Live</span>
              </span>
              <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-[0.22em] mt-0.5">
                Pro Platform
              </p>
            </div>
          )}
        </Link>

        {!collapsed && (
          <button
            onClick={() => setCollapsed(true)}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Expand toggle when collapsed */}
      {collapsed && (
        <div className="px-3 pt-3 flex justify-center">
          <button
            onClick={() => setCollapsed(false)}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick primary action */}
      {isLoggedIn && (
        <div className={cn('px-3 pt-4 pb-2', collapsed && 'px-2')}>
          <Button
            onClick={() => navigate('/live-match/create')}
            className={cn(
              'w-full bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 dark:hover:bg-sky-400 text-white rounded-xl font-black uppercase tracking-wider shadow-sm transition-all',
              collapsed ? 'h-10 px-0' : 'h-10 text-[11px] gap-2'
            )}
            title="Start New Match"
          >
            <Swords className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Start Match</span>}
          </Button>
        </div>
      )}

      {/* Navigation sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5 no-scrollbar">
        {DESKTOP_NAV_SECTIONS.map((section) => {
          const visibleItems = section.items.filter(
            (item) => !item.requiresAuth || isLoggedIn
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.title} className="space-y-1">
              {!collapsed && (
                <p className="px-3 pb-1 text-[11px] font-black uppercase tracking-[0.16em] text-muted-foreground">
                  {section.title}
                </p>
              )}
              {visibleItems.map((item) => {
                const active = isNavItemActive(location.pathname, item.path);
                return (
                  <Link
                    key={item.path + item.label}
                    to={item.path}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-xl transition-all group',
                      collapsed ? 'justify-center h-10 w-10 mx-auto' : 'px-3 py-2.5',
                      active
                        ? 'bg-[#0B1F3A] dark:bg-sky-500 text-white shadow-md'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <item.icon
                      className={cn(
                        'h-[18px] w-[18px] shrink-0 transition-colors',
                        active
                          ? 'text-sky-400 dark:text-white'
                          : 'text-muted-foreground group-hover:text-foreground'
                      )}
                    />
                    {!collapsed && (
                      <>
                        <span className="text-[13px] font-bold tracking-tight flex-1 truncate">
                          {item.label}
                        </span>
                        {item.badge === 'LIVE' && (
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider',
                              active
                                ? 'bg-red-500/90 text-white'
                                : 'bg-red-500/10 text-red-500'
                            )}
                          >
                            <Radio className="h-2.5 w-2.5 animate-pulse" />
                            Live
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer user / auth card */}
      <div className="p-3 border-t border-border shrink-0">
        {isLoggedIn ? (
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl bg-muted/60 p-2',
              collapsed && 'flex-col gap-2'
            )}
          >
            <Link
              to="/player/me"
              className="flex items-center gap-2.5 flex-1 min-w-0 group"
              title="View Profile"
            >
              <Avatar className="h-9 w-9 border-2 border-background shadow-sm shrink-0">
                <AvatarImage src={userImage} />
                <AvatarFallback className="text-[11px] font-black bg-[#0B1F3A] text-sky-400">
                  {initials}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-foreground truncate group-hover:text-sky-500 transition-colors">
                    {userName}
                  </p>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase truncate">
                    {smashId || 'Athlete'}
                  </p>
                </div>
              )}
            </Link>
            <button
              onClick={handleLogout}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
              title="Sign Out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Button
            onClick={() => navigate('/login')}
            className={cn(
              'w-full bg-[#0B1F3A] dark:bg-sky-500 hover:bg-sky-600 text-white rounded-xl font-black uppercase tracking-wider',
              collapsed ? 'h-10 px-0' : 'h-10 text-[11px] gap-2'
            )}
          >
            <LogIn className="h-4 w-4" />
            {!collapsed && <span>Sign In</span>}
          </Button>
        )}
      </div>
    </aside>
  );
};

export default DesktopSidebar;
