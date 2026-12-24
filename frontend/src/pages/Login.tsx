import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Mail,
  Loader2,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  ServerCrash,
  RefreshCw,
  Check,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Logo from '@/components/layout/Logo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { AuthService } from '@/services/auth.service';
import { showError, showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import badmintonHero from '@/assets/badminton-login-hero.jpg';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SEC = 60;
const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5001/api').replace(/\/api\/?$/, '');

const BENEFITS = [
  'Follow live matches.',
  'Compete in tournaments.',
  'Build your badminton career.',
];

/** Strictly allow relative internal paths to prevent open-redirect vulnerabilities. */
function getSafeRedirect(state: unknown): string {
  if (state && typeof state === 'object' && 'from' in state) {
    const raw = (state as { from?: unknown }).from;
    if (
      typeof raw === 'string' &&
      /^\/(?!\/)/.test(raw) &&
      !raw.startsWith('/login') &&
      !raw.includes('\\')
    ) {
      return raw;
    }
  }
  return '/dashboard';
}

function isColdStart(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes('starting up') ||
    m.includes('taking too long') ||
    m.includes('unable to reach') ||
    m.includes('timed out')
  );
}

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  const returnTo = useMemo(() => getSafeRedirect(location.state), [location.state]);

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [isLoading, setIsLoading] = useState(false);
  const [coldStart, setColdStart] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (AuthService.isLoggedIn() && AuthService.getToken()) {
      navigate(returnTo, { replace: true });
    }
  }, [navigate, returnTo]);

  useEffect(() => {
    fetch(`${API_BASE}/health`).catch(() => {});
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (step === 'otp') {
      window.setTimeout(() => otpRefs.current[0]?.focus(), 60);
    } else {
      window.setTimeout(() => emailInputRef.current?.focus(), 60);
    }
  }, [step]);

  const normalizedEmail = email.trim().toLowerCase();

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isLoading) return;
    setInlineError(null);

    if (!EMAIL_RE.test(normalizedEmail)) {
      setInlineError('Please enter a valid email address.');
      emailInputRef.current?.focus();
      return;
    }

    setIsLoading(true);
    try {
      await AuthService.sendOtp(normalizedEmail);
      setColdStart(false);

      if (import.meta.env.DEV && import.meta.env.VITE_BYPASS_OTP === 'true') {
        const result = await AuthService.verifyOtpUnified(normalizedEmail, '000000');
        AuthService.setLocalSession(result);
        showSuccess(result.isNewUser ? 'Welcome to SmashLive!' : `Welcome back, ${result.name}!`);
        navigate(result.isNewUser || !result.onboardingComplete ? '/onboarding' : returnTo, {
          replace: true,
        });
        return;
      }

      setOtp(Array(OTP_LENGTH).fill(''));
      setResendSeconds(RESEND_COOLDOWN_SEC);
      setStep('otp');
      showSuccess(`Verification code sent to ${normalizedEmail}`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Unable to send verification code. Please try again.';
      setColdStart(isColdStart(msg));
      setInlineError(msg);
      showError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isLoading) return;
    setInlineError(null);

    const code = otp.join('');
    if (code.length < OTP_LENGTH) {
      setInlineError('Please enter all 6 digits of your verification code.');
      const firstEmpty = otp.findIndex((d) => !d);
      if (firstEmpty >= 0) otpRefs.current[firstEmpty]?.focus();
      return;
    }

    setIsLoading(true);
    try {
      const result = await AuthService.verifyOtpUnified(normalizedEmail, code);
      AuthService.setLocalSession(result);
      setColdStart(false);

      if (result.isNewUser || !result.onboardingComplete) {
        showSuccess('Account verified! Let’s complete your player profile.');
        navigate('/onboarding', { replace: true });
      } else {
        showSuccess(`Welcome back, ${result.name}!`);
        navigate(returnTo, { replace: true });
      }
    } catch (err: unknown) {
      const raw =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Invalid or expired verification code.';
      setColdStart(isColdStart(raw));
      setInlineError(raw);
      showError(raw);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');
    setInlineError(null);

    if (!digitsOnly) {
      const next = [...otp];
      next[index] = '';
      setOtp(next);
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otp];
      for (let i = 0; i < OTP_LENGTH && index + i < OTP_LENGTH; i++) {
        next[index + i] = digitsOnly[i] || '';
      }
      setOtp(next);
      otpRefs.current[Math.min(index + digitsOnly.length, OTP_LENGTH - 1)]?.focus();
      return;
    }

    const next = [...otp];
    next[index] = digitsOnly.slice(-1);
    setOtp(next);
    if (index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    setInlineError(null);
    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtp(next);
    otpRefs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleResend = async () => {
    if (isLoading || resendSeconds > 0) return;
    setInlineError(null);
    setOtp(Array(OTP_LENGTH).fill(''));
    setIsLoading(true);
    try {
      await AuthService.sendOtp(normalizedEmail);
      setColdStart(false);
      setResendSeconds(RESEND_COOLDOWN_SEC);
      showSuccess(`New code sent to ${normalizedEmail}`);
      otpRefs.current[0]?.focus();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Unable to resend code. Please try again.';
      setColdStart(isColdStart(msg));
      setInlineError(msg);
      showError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('email');
    setOtp(Array(OTP_LENGTH).fill(''));
    setInlineError(null);
    setColdStart(false);
  };

  const transition = shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' as const };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row bg-background text-foreground overflow-x-hidden">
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
      <aside className="hidden lg:flex lg:w-[52%] xl:w-[54%] relative bg-[#0B1F3A] text-white flex-col justify-between p-10 xl:p-14 overflow-hidden min-h-[100dvh]">
        <img
          src={badmintonHero}
          alt="Indoor badminton stadium court with shuttlecock and net"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Clean dark navy overlay for effortless white-text legibility */}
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
        <div className="relative z-10 max-w-lg space-y-7 my-auto py-8">
          <div className="space-y-4">
            <h1 className="text-4xl xl:text-[52px] font-bold tracking-tight leading-[1.08] text-white">
              Your game.
              <br />
              Your journey.
              <br />
              <span className="text-sky-400">Your legacy.</span>
            </h1>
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
      <main className="flex-1 lg:w-[48%] xl:w-[46%] flex flex-col justify-between bg-background lg:min-h-[100dvh]">
        {/* Desktop Top Bar */}
        <div className="hidden lg:flex items-center justify-between px-10 xl:px-12 pt-6">
          <Link
            to="/"
            className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            ← Back to Home
          </Link>
          <ThemeToggle />
        </div>

        {/* Centered Spacious Form Area (no outer generic card border) */}
        <div className="flex-1 flex items-center justify-center px-6 sm:px-10 py-8 lg:py-10">
          <div className="w-full max-w-[440px] min-h-[380px] flex flex-col justify-center space-y-6">
            {/* Brand icon + Heading */}
            <div className="space-y-3">
              <div className="hidden lg:block">
                <Logo className="h-11 w-11" />
              </div>

              {step === 'email' ? (
                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    Welcome to SmashLive
                  </h2>
                  <p className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                    One account. Your entire badminton journey.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                    Check your email
                  </h2>
                  <p className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
                    We sent a 6-digit verification code to{' '}
                    <span className="font-semibold text-foreground break-all">{normalizedEmail}</span>.
                  </p>
                </div>
              )}
            </div>

            {/* Step content (fixed min-height prevents layout shift) */}
            <div className="min-h-[250px]">
              <AnimatePresence mode="wait">
                {step === 'email' ? (
                  <motion.form
                    key="email-step"
                    onSubmit={handleSendOtp}
                    noValidate
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={transition}
                    className="space-y-5"
                  >
                    <div className="space-y-2">
                      <Label htmlFor="login-email" className="text-sm font-semibold text-foreground">
                        Email address
                      </Label>
                      <div className="relative">
                        <Mail
                          aria-hidden="true"
                          className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none"
                        />
                        <Input
                          ref={emailInputRef}
                          id="login-email"
                          name="email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (inlineError) setInlineError(null);
                          }}
                          placeholder="you@example.com"
                          aria-invalid={Boolean(inlineError)}
                          aria-describedby={inlineError ? 'login-email-error' : undefined}
                          className={cn(
                            'h-[50px] pl-11 pr-4 rounded-xl bg-background border-[1.5px] border-input text-[15px] font-medium text-foreground placeholder:text-muted-foreground focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0',
                            inlineError && 'border-red-500 focus-visible:border-red-500 focus-visible:ring-red-500/20'
                          )}
                        />
                      </div>
                    </div>

                    {inlineError && (
                      <div
                        id="login-email-error"
                        role="alert"
                        className={cn(
                          'flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium leading-snug',
                          coldStart
                            ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                            : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                        )}
                      >
                        {coldStart ? (
                          <ServerCrash className="h-4 w-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        )}
                        <span>{inlineError}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-[50px] rounded-xl bg-[#0B1F3A] hover:bg-sky-600 dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-semibold text-[15px] gap-2 transition-colors"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Sending verification code...
                        </>
                      ) : coldStart ? (
                        <>
                          <RefreshCw className="h-4 w-4" />
                          Try again
                        </>
                      ) : (
                        <>
                          Continue with email
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>

                    <div className="space-y-2 pt-1 text-xs text-muted-foreground leading-relaxed">
                      <p className="flex items-start gap-2">
                        <ShieldCheck className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
                        <span>
                          Secure passwordless sign-in. We’ll email you a 6-digit code valid for 10 minutes.
                        </span>
                      </p>
                      <p className="pl-6">
                        New to SmashLive? Your free player account is created automatically after verification.
                      </p>
                    </div>
                  </motion.form>
                ) : (
                  <motion.form
                    key="otp-step"
                    onSubmit={handleVerify}
                    noValidate
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={transition}
                    className="space-y-5"
                  >
                    <fieldset className="space-y-2.5">
                      <legend className="text-sm font-semibold text-foreground">
                        Verification code
                      </legend>
                      <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                        {otp.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => {
                              otpRefs.current[i] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete={i === 0 ? 'one-time-code' : 'off'}
                            aria-label={`Verification digit ${i + 1} of ${OTP_LENGTH}`}
                            maxLength={OTP_LENGTH}
                            value={digit}
                            onChange={(e) => handleOtpChange(i, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(i, e)}
                            onPaste={handleOtpPaste}
                            disabled={isLoading}
                            className={cn(
                              'w-full h-[52px] rounded-xl border-[1.5px] bg-background text-center text-xl font-bold font-mono text-foreground outline-none transition-all disabled:opacity-60',
                              digit ? 'border-sky-500' : 'border-input',
                              'focus:border-sky-500 focus:ring-4 focus:ring-sky-500/20',
                              inlineError && 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                            )}
                          />
                        ))}
                      </div>
                    </fieldset>

                    {inlineError && (
                      <div
                        role="alert"
                        className={cn(
                          'flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium leading-snug',
                          coldStart
                            ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                            : 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                        )}
                      >
                        {coldStart ? (
                          <ServerCrash className="h-4 w-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        )}
                        <span>{inlineError}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={isLoading || otp.join('').length < OTP_LENGTH}
                      className="w-full h-[50px] rounded-xl bg-[#0B1F3A] hover:bg-sky-600 dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-semibold text-[15px] gap-2 transition-colors disabled:opacity-60"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying...
                        </>
                      ) : (
                        <>
                          Verify and Continue
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>

                    <div className="flex items-center justify-between gap-3 pt-1 text-sm">
                      <button
                        type="button"
                        onClick={handleChangeEmail}
                        disabled={isLoading}
                        className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Change email
                      </button>

                      <button
                        type="button"
                        onClick={handleResend}
                        disabled={isLoading || resendSeconds > 0}
                        className="font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:text-muted-foreground disabled:no-underline disabled:cursor-not-allowed transition-colors"
                      >
                        {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'}
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            {/* Legal Notice */}
            <p className="text-xs text-muted-foreground leading-relaxed pt-2 border-t border-border">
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
        <footer className="px-6 sm:px-10 xl:px-12 pb-6 pt-2 flex items-center justify-between text-xs text-muted-foreground">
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
};

export default Login;
