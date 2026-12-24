import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Logo from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { NotificationBell } from './NotificationBell';
import { isStandaloneRoute } from './navConfig';
import GlobalSearch from '@/components/dashboard/GlobalSearch';

const DESKTOP_PUBLIC_LINKS = [
  { label: 'Live Matches', path: '/live-match/active' },
  { label: 'Tournaments', path: '/tournaments' },
  { label: 'Rankings', path: '/rankings' },
  { label: 'Players', path: '/players' },
  { label: 'News', path: '/news' },
];

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('Athlete');
  const [userImage, setUserImage] = useState('');
  const location = useLocation();
  const isStandalone = isStandaloneRoute(location.pathname);

  const checkAuth = () => {
    const authStatus = localStorage.getItem('isLoggedIn') === 'true';
    setIsLoggedIn(authStatus);
    const saved = localStorage.getItem('userProfile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setUserName(parsed.name || 'Athlete');
        setUserImage(parsed.avatar || parsed.image || '');
      } catch {
        setUserName('Athlete');
        setUserImage('');
      }
    } else {
      setUserName('Athlete');
      setUserImage('');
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

  return (
    <nav
      className={cn(
        'sticky top-0 z-[100] w-full h-[56px] md:h-[72px] flex items-center transition-all px-4 md:px-6 lg:px-8 border-b',
        !isStandalone && 'md:hidden',
        isScrolled
          ? 'bg-background/95 backdrop-blur-md border-border shadow-sm'
          : 'bg-background border-border/60'
      )}
    >
      <div className="w-full flex items-center justify-between gap-3 lg:gap-6">
        <Link to="/" title="SmashLive Home" className="flex items-center gap-2.5 group shrink-0">
          <Logo className="h-8 w-8 md:h-9 md:w-9" />
          <span className="text-[18px] md:text-[21px] font-black tracking-tighter text-foreground uppercase">
            Smash<span className="text-sky-500">Live</span>
          </span>
        </Link>

        {/* Desktop navigation links + search on standalone public landing header */}
        {isStandalone && (
          <>
            <div className="hidden md:flex items-center gap-1 lg:gap-2 shrink-0">
              {DESKTOP_PUBLIC_LINKS.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className="px-3 lg:px-4 py-2 rounded-lg text-[15px] font-bold text-foreground/75 hover:text-foreground hover:bg-muted transition-colors whitespace-nowrap"
                >
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="hidden xl:block flex-1 max-w-md min-w-[240px]">
              <GlobalSearch compact />
            </div>
          </>
        )}

        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <ThemeToggle />
          <NotificationBell />

          {isLoggedIn ? (
            <div className="flex items-center gap-2">
              {isStandalone && (
                <Link
                  to="/dashboard"
                  className="hidden md:inline-flex items-center text-sm font-black uppercase tracking-wider bg-[#0B1F3A] dark:bg-sky-500 text-white px-5 py-2.5 rounded-xl hover:bg-sky-600 transition-colors whitespace-nowrap"
                >
                  Open Dashboard
                </Link>
              )}
              <Link to="/player/me">
                <Avatar className="h-9 w-9 border-2 border-border shadow-sm">
                  <AvatarImage src={userImage} />
                  <AvatarFallback className="text-xs font-black bg-muted text-foreground">
                    {userName
                      .split(' ')
                      .filter(Boolean)
                      .map((n) => n[0])
                      .join('')
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </Link>
            </div>
          ) : (
            <Link
              to="/login"
              className="text-xs md:text-sm font-black text-white uppercase tracking-wider bg-[#0B1F3A] dark:bg-sky-500 px-4 md:px-5 py-2 md:py-2.5 rounded-xl hover:bg-sky-600 transition-colors whitespace-nowrap"
            >
              Login
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
