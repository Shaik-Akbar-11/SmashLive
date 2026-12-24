import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { MOBILE_BOTTOM_NAV, isNavItemActive } from './navConfig';

const BottomNav = () => {
  const location = useLocation();
  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';

  if (!isLoggedIn) return null;

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-[100] bg-background/95 backdrop-blur-lg border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
      <div className="flex items-center justify-around h-[68px] px-2 max-w-lg mx-auto">
        {MOBILE_BOTTOM_NAV.map((item) => {
          const isActive = isNavItemActive(location.pathname, item.path);
          return (
            <Link
              key={item.label}
              to={item.path}
              className="flex flex-col items-center justify-center flex-1 h-full gap-1 transition-all active-press"
            >
              <div
                className={cn(
                  'p-2 rounded-xl transition-all duration-300',
                  isActive
                    ? 'bg-[#0B1F3A] dark:bg-sky-500 text-sky-400 dark:text-white scale-110 shadow-lg'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                <item.icon className={cn('h-5 w-5', isActive ? 'stroke-[2.5px]' : 'stroke-[2px]')} />
              </div>
              <span
                className={cn(
                  'text-[9px] font-black uppercase tracking-widest',
                  isActive ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
      {/* Dynamic Island / Home Bar spacing */}
      <div className="h-safe-bottom bg-background" />
    </div>
  );
};

export default BottomNav;