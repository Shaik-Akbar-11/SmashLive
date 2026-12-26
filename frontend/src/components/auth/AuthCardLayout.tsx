import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import Logo from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { cn } from '@/lib/utils';
import badmintonHero from '@/assets/badminton-login-hero.jpg';

const BENEFITS = [
  'Follow live matches.',
  'Compete in tournaments.',
  'Build your badminton career.',
];

interface AuthCardLayoutProps {
  title: string;
  subtitle?: string;
  maxWidth?: 'sm' | 'md';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Approved SmashLive split-screen authentication layout (52/48 desktop split
 * with badminton stadium photography + compact branded mobile header + borderless right panel).
 */
export const AuthCardLayout: React.FC<AuthCardLayoutProps> = ({
  title,
  subtitle,
  maxWidth = 'sm',
  children,
  footer,
}) => (
  <div className="min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col lg:flex-row bg-background text-foreground overflow-x-hidden lg:overflow-hidden">
    {/* ── Mobile Compact Branded Header (< lg) ─────────────────────────── */}
    <header className="lg:hidden relative h-40 w-full overflow-hidden shrink-0 bg-[#0B1F3A]">
      <img
        src={badmintonHero}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-[#0B1F3A]/75" />
      <div className="relative z-10 h-full flex flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl"
            aria-label="SmashLive home"
          >
            <Logo className="h-9 w-9" />
            <span className="text-lg font-black tracking-tight uppercase text-white">
              Smash<span className="text-sky-400">Live</span>
            </span>
          </Link>
          <div className="bg-white/90 dark:bg-slate-900/80 rounded-full shadow-sm">
            <ThemeToggle />
          </div>
        </div>
        <div>
          <p className="text-lg font-bold text-white leading-tight tracking-tight">
            The digital home of badminton.
          </p>
          <p className="text-xs font-medium text-sky-300 mt-0.5">
            Every Match. Every Player. Every Smash.
          </p>
        </div>
      </div>
    </header>

    {/* ── Desktop Left Panel (~52% width): Editorial Photography ───────── */}
    <aside className="hidden lg:flex lg:w-[52%] xl:w-[54%] relative bg-[#0B1F3A] text-white flex-col justify-between p-8 xl:p-12 overflow-hidden h-[100dvh]">
      <img
        src={badmintonHero}
        alt="Indoor badminton stadium court with shuttlecock and net"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#0B1F3A]/85 via-[#0B1F3A]/70 to-[#0B1F3A]/90"
      />

      {/* Top: Original SmashLive logo */}
      <div className="relative z-10">
        <Link
          to="/"
          className="inline-flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl"
        >
          <Logo className="h-10 w-10" />
          <span className="text-2xl font-black tracking-tight uppercase text-white">
            Smash<span className="text-sky-400">Live</span>
          </span>
        </Link>
      </div>

      {/* Middle: Strong editorial headline & concise benefits */}
      <div className="relative z-10 max-w-lg space-y-5 my-auto py-4">
        <div className="space-y-3">
          <h2 className="text-4xl xl:text-[50px] font-bold tracking-tight leading-[1.06] text-white">
            Your game.
            <br />
            Your journey.
            <br />
            <span className="text-sky-400">Your legacy.</span>
          </h2>
          <p className="text-lg xl:text-xl font-medium text-slate-200 leading-snug">
            The digital home of badminton.
          </p>
        </div>

        <ul className="space-y-3 pt-2">
          {BENEFITS.map((item) => (
            <li key={item} className="flex items-center gap-3 text-sm xl:text-base font-medium text-slate-100">
              <span className="h-6 w-6 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Check className="h-3.5 w-3.5 text-sky-300" />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>

      {/* Bottom: Brand tagline */}
      <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/15 pt-5 text-xs font-medium text-slate-300">
        <span>Every Match. Every Player. Every Smash.</span>
        <span className="text-slate-400">Free to use</span>
      </div>
    </aside>

    {/* ── Right Panel (~48% width): Spacious Borderless Auth Area ──────── */}
    <main className="flex-1 lg:w-[48%] xl:w-[46%] flex flex-col justify-between bg-background lg:h-[100dvh] lg:overflow-y-auto">
      {/* Desktop Top Bar */}
      <div className="hidden lg:flex items-center justify-between px-8 xl:px-12 pt-4 shrink-0">
        <Link
          to="/"
          className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Back to Home
        </Link>
        <ThemeToggle />
      </div>

      {/* Centered Form Area — fitted to desktop viewport without scroll */}
      <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-6 lg:py-3">
        <div
          className={cn(
            'w-full flex flex-col justify-center space-y-4',
            maxWidth === 'sm' ? 'max-w-[420px]' : 'max-w-[460px]'
          )}
        >
          {/* Brand icon + Heading */}
          <div className="space-y-2">
            <div className="hidden lg:block">
              <Logo className="h-9 w-9" />
            </div>
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="text-sm text-muted-foreground leading-snug">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-3.5">{children}</div>

          {footer && (
            <div className="text-xs text-muted-foreground pt-2.5 border-t border-border">
              {footer}
            </div>
          )}

          {/* Legal notice */}
          <p className="text-[11px] text-muted-foreground leading-snug">
            By continuing, you agree to SmashLive’s{' '}
            <Link to="/terms" className="font-semibold text-foreground underline underline-offset-4 hover:text-sky-500">
              Terms of Use
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-semibold text-foreground underline underline-offset-4 hover:text-sky-500">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>

      {/* Bottom Footer */}
      <footer className="px-6 sm:px-10 xl:px-12 pb-4 pt-1 flex items-center justify-between text-xs text-muted-foreground shrink-0">
        <Link to="/" className="lg:hidden font-medium hover:text-foreground transition-colors">
          ← Back to Home
        </Link>
        <span className="hidden lg:inline font-medium">SmashLive</span>
        <Link to="/support" className="font-medium hover:text-foreground transition-colors">
          Need help?
        </Link>
      </footer>
    </main>
  </div>
);

export default AuthCardLayout;
