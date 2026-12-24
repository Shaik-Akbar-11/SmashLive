import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowUpRight, ShieldCheck } from 'lucide-react';
import Logo from './Logo';

interface AppFooterProps {
  isLoggedIn?: boolean;
}

const PLATFORM_LINKS = [
  { label: 'Live Matches', to: '/live-match/active' },
  { label: 'Tournaments', to: '/tournaments' },
  { label: 'Rankings', to: '/rankings' },
  { label: 'Players', to: '/players' },
  { label: 'Match History', to: '/smashed' },
];

const ORGANIZER_LINKS = [
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Broadcast Studio', to: '/broadcast/center' },
  { label: 'Start a Match', to: '/live-match/create' },
  { label: 'Create Tournament', to: '/tournaments/create' },
  { label: 'News & Updates', to: '/news' },
];

const SUPPORT_LINKS = [
  { label: 'Help & Support', to: '/support' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Use', to: '/terms' },
];

export const AppFooter: React.FC<AppFooterProps> = () => {
  return (
    <footer className="w-full shrink-0 bg-[#0B1F3A] dark:bg-[#071528] text-slate-300 border-t border-white/10 mt-auto">
      <div className="w-full px-5 sm:px-8 lg:px-10 xl:px-12 pt-10 pb-24 md:pb-8 space-y-8">
        {/* Main multi-column grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Brand column */}
          <div className="sm:col-span-2 lg:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3 w-fit group">
              <Logo className="h-10 w-10 shrink-0" />
              <div className="leading-none">
                <span className="text-xl font-black tracking-tight uppercase text-white group-hover:text-sky-400 transition-colors">
                  Smash<span className="text-sky-400">Live</span>
                </span>
                <p className="text-[11px] font-semibold text-sky-300/90 mt-1">
                  Every Match. Every Player. Every Smash.
                </p>
              </div>
            </Link>

            <p className="text-sm text-slate-300/85 leading-relaxed max-w-md">
              The digital home of badminton. Real-time live scoring, tournaments, draws,
              verified rankings, player careers, and shareable match cards.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-400/30 px-3 py-1 text-xs font-semibold text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Free to use · No ads
              </span>
              <a
                href="mailto:smashliveoff@gmail.com?subject=SmashLive%20Feedback"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-sky-400 transition-colors"
              >
                <Mail className="h-3.5 w-3.5 text-sky-400" />
                smashliveoff@gmail.com
              </a>
            </div>
          </div>

          {/* Platform column */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white">
              Platform
            </h3>
            <ul className="space-y-2.5">
              {PLATFORM_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-sm text-slate-300/85 hover:text-sky-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Organizers column */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white">
              Play &amp; Organize
            </h3>
            <ul className="space-y-2.5">
              {ORGANIZER_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-sm text-slate-300/85 hover:text-sky-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Legal column */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-white">
              Support &amp; Legal
            </h3>
            <ul className="space-y-2.5">
              {SUPPORT_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-sm text-slate-300/85 hover:text-sky-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <a
                  href="mailto:smashliveoff@gmail.com?subject=SmashLive%20Support"
                  className="inline-flex items-center gap-1 text-sm text-sky-300 hover:text-sky-200 font-semibold transition-colors"
                >
                  Send Feedback
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} SmashLive. All rights reserved.</p>
          <p>Built for badminton players, referees, organizers &amp; clubs.</p>
        </div>
      </div>
    </footer>
  );
};

export default AppFooter;
