import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, AlertCircle, Mail, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthService, AuthRequestError } from '@/services/auth.service';
import { useAuth } from '@/contexts/AuthContext';
import { showSuccess } from '@/utils/toast';

function getSafeRedirect(state: unknown): string {
  if (state && typeof state === 'object' && 'from' in state) {
    const raw = (state as { from?: unknown }).from;
    if (
      typeof raw === 'string' &&
      /^\/(?!\/)/.test(raw) &&
      !raw.startsWith('/login') &&
      raw !== '/register' &&
      !raw.startsWith('/register?') &&
      !raw.includes('\\')
    ) {
      return raw;
    }
  }
  return '/dashboard';
}

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { status: authStatus } = useAuth();
  const returnTo = useMemo(() => getSafeRedirect(location.state), [location.state]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [needsLink, setNeedsLink] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate(returnTo, { replace: true });
    }
  }, [authStatus, navigate, returnTo]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNeedsVerify(false);
    setNeedsLink(false);
    setResendMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const user = await AuthService.loginWithPassword(cleanEmail, password);
      showSuccess(`Welcome back, ${user.name}!`);
      navigate(user.onboardingComplete ? returnTo : '/onboarding', { replace: true });
    } catch (err) {
      if (err instanceof AuthRequestError) {
        setError(err.message);
        if (err.code === 'EMAIL_NOT_VERIFIED') setNeedsVerify(true);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    if (loading) return;
    setError(null);
    setNeedsLink(false);
    setNeedsVerify(false);
    setLoading(true);
    try {
      const user = await AuthService.loginWithGoogle(credential);
      showSuccess(user.isNewUser ? 'Welcome to SmashLive!' : `Welcome back, ${user.name}!`);
      navigate(user.isNewUser || !user.onboardingComplete ? '/onboarding' : returnTo, {
        replace: true,
      });
    } catch (err) {
      if (err instanceof AuthRequestError) {
        setError(err.message);
        if (err.code === 'GOOGLE_CONFLICT') setNeedsLink(true);
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    setResendMessage(null);
    try {
      const res = await AuthService.resendVerification(email);
      setResendMessage(res.message);
    } catch (err) {
      setResendMessage(err instanceof Error ? err.message : 'Unable to resend link.');
    }
  };

  return (
    <AuthCardLayout
      title="Welcome to SmashLive"
      subtitle="One account. Your entire badminton journey."
      footer={
        <div className="space-y-1.5">
          <p>
            New to SmashLive?{' '}
            <Link to="/register" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
              Create free account
            </Link>
          </p>
          <p>
            Used email OTP before?{' '}
            <Link to="/migrate-account" className="font-medium text-sky-600 dark:text-sky-400 hover:underline">
              Set a password or link Google
            </Link>
          </p>
        </div>
      }
    >
      <GoogleSignInButton
        text="continue_with"
        disabled={loading}
        onCredential={handleGoogleCredential}
        onError={(msg) => setError(msg)}
      />

      <div className="relative flex items-center py-0.5">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs text-muted-foreground">or</span>
        <div className="flex-1 border-t border-border" />
      </div>

      <form onSubmit={handlePasswordLogin} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="login-email" className="text-xs font-medium text-foreground">
            Email address
          </Label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="you@example.com"
              className="h-11 pl-10 rounded-xl bg-background border-[1.5px] border-input text-sm focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password" className="text-xs font-medium text-foreground">
              Password
            </Label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter your password"
              className="h-11 pl-10 pr-10 rounded-xl bg-background border-[1.5px] border-input text-sm focus-visible:border-sky-500 focus-visible:ring-4 focus-visible:ring-sky-500/20 focus-visible:ring-offset-0"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p>{error}</p>
              {needsVerify && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="font-semibold underline underline-offset-2"
                >
                  Resend verification email
                </button>
              )}
              {needsLink && (
                <Link
                  to="/migrate-account"
                  className="block font-semibold underline underline-offset-2"
                >
                  Verify email &amp; link Google securely →
                </Link>
              )}
            </div>
          </div>
        )}

        {resendMessage && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
            {resendMessage}
          </p>
        )}

        <Button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-xl bg-[#0B1F3A] hover:bg-sky-600 dark:bg-sky-500 dark:hover:bg-sky-400 text-white font-semibold text-sm transition-colors"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Signing in...
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>
    </AuthCardLayout>
  );
};

export default Login;
