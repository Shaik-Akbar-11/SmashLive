import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Briefcase, Trophy, Swords } from 'lucide-react';
import { cn } from '@/lib/utils';

const ITEMS = [
  { label: 'Overview', to: '/organizer', icon: Briefcase, exact: true },
  { label: 'Organized Tournaments', to: '/organizer/tournaments', icon: Trophy },
  { label: 'Organized Matches', to: '/organizer/matches', icon: Swords },
];

export const OrganizerTabs: React.FC = () => {
  const { pathname } = useLocation();
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar border-b border-border">
      {ITEMS.map((item) => {
        const active = item.exact
          ? pathname === item.to
          : pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 -mb-[1px] transition-colors',
              active
                ? 'border-sky-500 text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <item.icon className={cn('h-3.5 w-3.5', active ? 'text-sky-500' : 'text-muted-foreground')} />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
};

export default OrganizerTabs;
