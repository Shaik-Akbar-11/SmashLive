import React from 'react';
import { cn } from '@/lib/utils';
import smashliveIcon from '@/assets/smashlive-app-icon.png';

const Logo = ({ className = 'h-10 w-10' }: { className?: string }) => {
  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-2xl bg-[#000000] shadow-md shadow-sky-500/10 select-none',
        className
      )}
    >
      <img
        src={smashliveIcon}
        alt="SmashLive"
        className="h-full w-full object-cover"
        draggable={false}
      />
    </div>
  );
};

export default Logo;
