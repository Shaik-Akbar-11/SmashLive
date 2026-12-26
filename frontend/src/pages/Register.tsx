import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, Mail, Lock, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthService } from '@/services/auth.service';
import { useAuth } from '@/contexts/AuthContext';
import { showSuccess } from '@/utils/toast';

const MIN_PASSWORD_LEN = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Register = () => {
  const navigate = useNavigate();
  const { status: authStatus } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (authStatus === 'authenticated') {
      navigate('/dashboard', { replace: true });
    }
  }, [authStatus, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!EMAIL_RE.test(email.trim().toLowerCase())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < MIN_PASSWORD_LEN) {
      setError(`Password must be at least ${MIN_PASSWORD_LEN} characters long.`);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Use and Privacy Policy to continue.');
      return;
    }

    setLoading(true);
    try {
      const res = await AuthService.registerWithPassword({
        name,
        email,
        password,
        acceptedTerms: true,
      });
      setSubmittedMsg(res.message);
      showSuccess('Check your email to verify your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const user = await AuthService.loginWithGoogle(credential);
      showSuccess(user.isNewUser ? 'Welcome to SmashLive!' : `Welcome back, ${user.name}!`);
      navigate(user.isNewUser || !user.onboardingComplete ? '/onboarding' : '/dashboard', {
        replace: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setLoading(false);
    }
  };

  if (submittedMsg) {
    return (
      <AuthCardLayout
        title="Verify your email"
        subtitle="One quick step before entering the court."
        maxWidth="md"
        footer={
          <Link to="/login" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
            Back to sign in
          </Link>
        }
      >
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm text-foreground leading-relaxed">{submittedMsg}</p>
          <p className="text-xs text-muted-foreground">
            Sent to <span className="font-medium text-foreground">{email.trim().toLowerCase()}</span>. Check your spam folder if you don’t see it within a minute.
          </p>
          <Button asChild variant="outline" className="w-full h-11 rounded-lg text-sm font-semibold">
            <Link to="/verify-email">Didn’t receive it? Resend link</Link>
          </Button>
        </div>
      </AuthCardLayout>
    );
  }

  return (
    <AuthCardLayout
      title="Create your account"
      subtitle="Free forever for players, coaches, and organizers"
      maxWidth="md"
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
            Sign in
          </Link>
        </p>
      }
    >
      <GoogleSignInButton
        text="signup_with"
        disabled={loading}
        onCredential={handleGoogleCredential}
        onError={(msg) => setError(msg)}
      />

      <div className="relative flex items-center py-0.5">
        <div className="flex-1 border-t border-border" />
        <span className="px-3 text-xs text-muted-foreground">or register with email</span>
        <div className="flex-1 border-t border-border" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reg-name" className="text-xs font-medium text-foreground">
            Full name
          </Label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="reg-name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="h-11 pl-10 rounded-lg bg-background border-input text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-email" className="text-xs font-medium text-foreground">
            Email address
          </Label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 pl-10 rounded-lg bg-background border-input text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="reg-password" className="text-xs font-medium text-foreground">
              Password
            </Label>
            <span
              className={
                password.length >= MIN_PASSWORD_LEN
                  ? 'text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums'
                  : 'text-xs text-muted-foreground tabular-nums'
              }
            >
              {password.length}/{MIN_PASSWORD_LEN}+ chars
            </span>
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              id="reg-password"
              name="new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="h-11 pl-10 pr-10 rounded-lg bg-background border-input text-sm"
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
          <p className="text-xs text-muted-foreground">
            Minimum 8 characters.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-confirm" className="text-xs font-medium text-foreground">
            Confirm password
          </Label>
          <Input
            id="reg-confirm"
            name="confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your password"
            className="h-11 rounded-lg bg-background border-input text-sm"
          />
        </div>

        <label className="flex items-start gap-2.5 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-sky-500 rounded shrink-0"
          />
          <span className="text-xs text-muted-foreground leading-snug">
            I agree to SmashLive’s{' '}
            <Link to="/terms" className="font-medium text-foreground underline underline-offset-2">
              Terms of Use
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-medium text-foreground underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p>{error}</p>
              {error.toLowerCase().includes('eligible') && (
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-semibold underline underline-offset-2 text-foreground">
                  <Link to="/login">Sign in</Link>
                  <Link to="/migrate-account">Upgrade old OTP account</Link>
                  <Link to="/verify-email">Resend verification</Link>
                  <Link to="/forgot-password">Forgot password</Link>
                </div>
              )}
            </div>
          </div>
        )}

        <Button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-lg bg-[#0B1F3A] hover:bg-[#132d52] dark:bg-sky-500 dark:hover:bg-sky-600 text-white font-semibold text-sm"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Creating account...
            </>
          ) : (
            'Create free account'
          )}
        </Button>
      </form>
    </AuthCardLayout>
  );
};

export default Register;
