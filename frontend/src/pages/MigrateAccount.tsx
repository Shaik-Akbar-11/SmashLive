import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Mail, Lock, AlertCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthService } from '@/services/auth.service';
import { showSuccess } from '@/utils/toast';

const MIN_PASSWORD_LEN = 15;

/**
 * Legacy Email OTP Account Migration page.
 * Existing OTP-only players verify ownership via their registered email code,
 * then set a password OR link Google — preserving their exact MongoDB ID, Smash ID,
 * ratings, match history, and tournament entries.
 */
const MigrateAccount = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState<'email' | 'verify'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleCredential, setGoogleCredential] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!email.trim()) {
      setError('Enter the email registered with your SmashLive account.');
      return;
    }
    setLoading(true);
    try {
      await AuthService.sendOtp(email);
      setStep('verify');
      showSuccess('Verification code sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleMigrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit verification code from your email.');
      return;
    }
    if (!password && !googleCredential) {
      setError('Set a new password (15+ characters) or link your Google account.');
      return;
    }
    if (password && password.length < MIN_PASSWORD_LEN) {
      setError(`Password must be at least ${MIN_PASSWORD_LEN} characters long.`);
      return;
    }
    if (password && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const user = await AuthService.migrateLegacyAccount({
        email,
        otp: cleanOtp,
        ...(password ? { password } : {}),
        ...(googleCredential ? { googleCredential } : {}),
      });
      showSuccess('Account upgraded! Your Smash ID, ratings, and history are preserved.');
      navigate(user.onboardingComplete ? '/dashboard' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardLayout
      title="Upgrade existing account"
      subtitle="Keep your Smash ID, ratings, matches, and tournaments intact."
      maxWidth="md"
      footer={
        <Link to="/login" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-sky-500/25 bg-sky-500/10 p-3 text-xs text-sky-900 dark:text-sky-200">
        <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <p>
          Verify ownership with a one-time email code, then add a password or connect Google. No duplicate account is created.
        </p>
      </div>

      {step === 'email' ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mig-email" className="text-xs font-medium text-foreground">
              Registered email address
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                id="mig-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 pl-10 rounded-lg bg-background border-input text-sm"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-sm"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Send verification code
          </Button>
        </form>
      ) : (
        <form onSubmit={handleMigrate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mig-otp" className="text-xs font-medium text-foreground">
              6-digit verification code
            </Label>
            <Input
              id="mig-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="h-11 rounded-lg bg-background border-input text-center font-mono text-lg tracking-widest"
            />
            <p className="text-xs text-muted-foreground">
              Sent to <span className="font-medium text-foreground">{email.trim().toLowerCase()}</span>
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-foreground">Option 1: Link Google account</p>
            {googleCredential ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Google identity ready to link — click Complete Upgrade below.
              </div>
            ) : (
              <GoogleSignInButton
                text="continue_with"
                onCredential={(cred) => {
                  setGoogleCredential(cred);
                  setError(null);
                }}
                onError={(msg) => setError(msg)}
              />
            )}
          </div>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-border" />
            <span className="px-3 text-xs text-muted-foreground">and / or</span>
            <div className="flex-1 border-t border-border" />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-medium text-foreground">Option 2: Set a password</p>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="New passphrase (15+ characters)"
                className="h-11 pl-10 pr-10 rounded-lg bg-background border-input text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {password && (
              <Input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="h-11 rounded-lg bg-background border-input text-sm"
              />
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep('email')}
              className="h-11 rounded-lg text-xs font-semibold px-4"
            >
              Back
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-sm"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Complete upgrade
            </Button>
          </div>
        </form>
      )}
    </AuthCardLayout>
  );
};

export default MigrateAccount;
