import type React from 'react';
import {
  LayoutDashboard,
  Activity,
  Radio,
  ListOrdered,
  User,
  Trophy,
  Calendar,
  Users,
  History,
  Newspaper,
  Briefcase,
  Swords,
} from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  requiresAuth?: boolean;
  badge?: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * Mobile bottom navigation — strictly matches the 5 items from the mobile reference screenshots.
 */
export const MOBILE_BOTTOM_NAV: NavItem[] = [
  { label: 'Home', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Studio', path: '/organizer', icon: Activity },
  { label: 'Live', path: '/live-match/active', icon: Radio },
  { label: 'Ranks', path: '/rankings', icon: ListOrdered },
  { label: 'Profile', path: '/player/me', icon: User },
];

/**
 * Desktop sidebar navigation — separates Studio (organized events) from My Circuits (participating events).
 */
export const DESKTOP_NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, requiresAuth: true },
      { label: 'Live Matches', path: '/live-match/active', icon: Radio, badge: 'LIVE' },
      { label: 'Tournaments', path: '/tournaments', icon: Trophy },
      { label: 'Rankings', path: '/rankings', icon: ListOrdered },
      { label: 'My Circuits', path: '/my-circuits', icon: Calendar, requiresAuth: true },
    ],
  },
  {
    title: 'Studio',
    items: [
      { label: 'Organizer Hub', path: '/organizer', icon: Briefcase, requiresAuth: true },
      { label: 'My Tournaments', path: '/my-tournaments', icon: Trophy, requiresAuth: true },
      { label: 'My Matches', path: '/my-matches', icon: Swords, requiresAuth: true },
      { label: 'Match History', path: '/smashed', icon: History, requiresAuth: true },
    ],
  },
  {
    title: 'Community',
    items: [
      { label: 'Players', path: '/players', icon: Users },
      { label: 'News', path: '/news', icon: Newspaper },
    ],
  },
];

export const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Dashboard', subtitle: 'Overview & live activity' },
  '/live-match/active': { title: 'Live Matches', subtitle: 'Real-time & scheduled courts' },
  '/live-match/create': { title: 'New Match', subtitle: 'Setup a singles or doubles match' },
  '/rankings': { title: 'Rankings', subtitle: 'National, state & district leaderboards' },
  '/tournaments': { title: 'Tournaments', subtitle: 'Global circuits & registrations' },
  '/tournaments/create': { title: 'Create Tournament', subtitle: 'Launch a new circuit' },
  '/broadcast/center': { title: 'Broadcast Studio', subtitle: 'Match center & organizer controls' },
  '/broadcast/create': { title: 'Create Broadcast', subtitle: 'Start a live stream' },
  '/my-circuits': { title: 'My Circuits', subtitle: 'Your participating tournaments, matches & invites' },
  '/my-matches': { title: 'My Matches', subtitle: 'Matches you played in your career' },
  '/my-tournaments': { title: 'My Tournaments', subtitle: 'Tournaments you played in your career' },
  '/organizer': { title: 'Organizer Hub', subtitle: 'Tournaments & matches you organized' },
  '/organizer/tournaments': { title: 'Organizer Hub', subtitle: 'Tournaments you organized & conduct' },
  '/organizer/matches': { title: 'Organizer Hub', subtitle: 'Matches you organized & conduct' },
  '/players': { title: 'Players', subtitle: 'Discover & follow SmashLive athletes' },
  '/smashed': { title: 'Match History', subtitle: 'Completed matches & tournament archive' },
  '/news': { title: 'SmashPulse', subtitle: 'Platform updates & announcements' },
  '/player/me': { title: 'My Profile', subtitle: 'Stats, history & achievements' },
  '/player/edit': { title: 'Edit Profile', subtitle: 'Update your athlete details' },
  '/privacy': { title: 'Privacy Policy', subtitle: 'How SmashLive protects your data' },
  '/terms': { title: 'Terms of Use', subtitle: 'Platform usage & fair play guidelines' },
  '/support': { title: 'Help & Support', subtitle: 'FAQs, feedback & contact' },
};

export function isSubRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/tournament/') ||
    pathname === '/tournaments/create' ||
    pathname === '/live-match/create' ||
    pathname.startsWith('/scoring/') ||
    pathname === '/broadcast/create' ||
    (pathname.startsWith('/broadcast/') && pathname !== '/broadcast/center') ||
    pathname.startsWith('/match/') ||
    pathname === '/player/edit' ||
    (pathname.startsWith('/player/') && pathname !== '/player/me') ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/support'
  );
}

export function getRouteMeta(pathname: string): { title: string; subtitle: string } {
  if (ROUTE_META[pathname]) return ROUTE_META[pathname];
  if (pathname.startsWith('/tournament/')) return { title: 'Tournament', subtitle: 'Bracket, roster & matches' };
  if (pathname.startsWith('/broadcast/')) return { title: 'Live Broadcast', subtitle: 'Scoreboard & commentary' };
  if (pathname.startsWith('/scoring/')) return { title: 'Live Scoring', subtitle: 'Court umpire console' };
  if (pathname.startsWith('/match/')) return { title: 'Match Scorecard', subtitle: 'Point-by-point summary' };
  if (pathname.startsWith('/player/')) return { title: 'Player Profile', subtitle: 'Performance & match archive' };
  return { title: 'SmashLive', subtitle: 'Real-time badminton platform' };
}

export function isNavItemActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/dashboard') {
    return pathname === '/dashboard' || pathname === '/court';
  }
  if (itemPath === '/tournaments') {
    return pathname === '/tournaments' || pathname.startsWith('/tournament/');
  }
  if (itemPath === '/live-match/active') {
    return pathname === '/live-match/active' || pathname.startsWith('/broadcast/') && pathname !== '/broadcast/center' && pathname !== '/broadcast/create';
  }
  if (itemPath === '/broadcast/center') {
    return pathname === '/broadcast/center' || pathname === '/broadcast/create';
  }
  if (itemPath === '/organizer') {
    return pathname === '/organizer' || pathname.startsWith('/organizer/') || pathname === '/broadcast/center';
  }
  if (itemPath === '/my-tournaments') {
    return pathname === '/my-tournaments';
  }
  if (itemPath === '/player/me') {
    return pathname === '/player/me';
  }
  return pathname === itemPath;
}

/**
 * Shared routes that should NOT display the authenticated app sidebar shell on desktop.
 */
export function isStandaloneRoute(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/verify-email' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/migrate-account' ||
    pathname === '/onboarding' ||
    pathname.startsWith('/register/')
  );
}
