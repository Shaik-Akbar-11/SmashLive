import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { DesktopSidebar } from './desktop/DesktopSidebar';
import { DesktopHeader } from './desktop/DesktopHeader';
import BottomNav from './BottomNav';
import { AppFooter } from './AppFooter';
import { isStandaloneRoute } from './navConfig';

interface AppShellProps {
  children: React.ReactNode;
}

/**
 * Dual-presentation shell:
 * - Mobile (< md): Original mobile app experience with Navbar (inside pages) + BottomNav.
 * - Desktop (>= md): Dedicated website shell with persistent left Sidebar + Top Header + wide canvas.
 *   No BottomNav is rendered on desktop.
 * - Standalone public/auth routes (/, /login, /onboarding, /register/*) render without the sidebar.
 */
export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const location = useLocation();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userName, setUserName] = useState('Athlete');
  const [userImage, setUserImage] = useState('');
  const [smashId, setSmashId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const syncAuth = () => {
      setIsLoggedIn(localStorage.getItem('isLoggedIn') === 'true');
      const saved = localStorage.getItem('userProfile');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setUserName(parsed.name || 'Athlete');
          setUserImage(parsed.avatar || parsed.image || '');
          setSmashId(parsed.smashId || parsed.smash_id || undefined);
        } catch {
          // ignore malformed storage
        }
      } else {
        setUserName('Athlete');
        setUserImage('');
        setSmashId(undefined);
      }
    };

    syncAuth();
    window.addEventListener('storage', syncAuth);
    return () => window.removeEventListener('storage', syncAuth);
  }, [location.pathname]);

  const standalone = isStandaloneRoute(location.pathname);

  if (standalone) {
    const isLanding = location.pathname === '/';
    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex-1 flex flex-col">{children}</div>
        {isLanding && <AppFooter isLoggedIn={isLoggedIn} />}
        {isLanding && <BottomNav />}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-background w-full">
      {/* Desktop persistent sidebar (hidden on mobile) */}
      <DesktopSidebar
        isLoggedIn={isLoggedIn}
        userName={userName}
        userImage={userImage}
        smashId={smashId}
      />

      {/* Right column: Desktop top header + page content + global footer */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <DesktopHeader
          isLoggedIn={isLoggedIn}
          userName={userName}
          userImage={userImage}
        />
        <div className="flex-1 min-w-0 flex flex-col relative z-0">{children}</div>
        <AppFooter isLoggedIn={isLoggedIn} />
      </div>

      {/* Mobile app bottom navigation (hidden on desktop via md:hidden) */}
      <BottomNav />
    </div>
  );
};

export default AppShell;
