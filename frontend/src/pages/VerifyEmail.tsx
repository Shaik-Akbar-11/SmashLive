import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, CheckCircle2, AlertCircle, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { AuthService } from '@/services/auth.service';

const VerifyEmail = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') || '';

  const [status, setStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'idle'
  );
  const [message, setMessage] = useState<string>('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);

  const [verifiedDest, setVerifiedDest] = useState<'/onboarding' | '/dashboard'>('/onboarding');

  useEffect(() => {
    if (!token) return;
    let active = true;
    setStatus('verifying');
    AuthService.verifyEmail(token)
      .then((res) => {
        if (!active) return;
        setStatus('success');
        setMessage(res.message);
        const dest: '/onboarding' | '/dashboard' = res.onboardingComplete ? '/dashboard' : '/onboarding';
        setVerifiedDest(dest);
        if (res.token) {
          window.setTimeout(() => {
            if (active) navigate(dest, { replace: true });
          }, 900);
        }
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Verification link is invalid or expired.');
      });
    return () => {
      active = false;
    };
  }, [token, navigate]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || !email.trim()) return;
    setSending(true);
    try {
      const res = await AuthService.resendVerification(email);
      setMessage(res.message);
      setStatus('idle');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
      setStatus('error');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthCardLayout
      title={status === 'success' ? 'Email verified' : 'Verify your email'}
      subtitle={
        status === 'verifying'
          ? 'Confirming your email address...'
          : status === 'success'
            ? 'Your account is ready to use.'
            : 'Request a fresh verification link if yours expired.'
      }
      footer={
        <Link to="/login" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
          Go to sign in
        </Link>
      }
    >
      {status === 'verifying' && (
        <div className="py-6 flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
          <p className="text-xs text-muted-foreground">Verifying link...</p>
        </div>
      )}

      {status === 'success' && (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm text-foreground">{message}</p>
          <Button asChild className="w-full h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-sm">
            <Link to={verifiedDest}>
              {verifiedDest === '/onboarding' ? 'Continue to profile setup' : 'Go to dashboard'}
            </Link>
          </Button>
        </div>
      )}

      {(status === 'idle' || status === 'error') && (
        <form onSubmit={handleResend} className="space-y-4">
          {message && (
            <div
              role="alert"
              className={
                status === 'error'
                  ? 'rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300'
                  : 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300'
              }
            >
              {status === 'error' && <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
              <span>{message}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="verify-email" className="text-xs font-medium text-foreground">
              Email address
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                id="verify-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 pl-10 rounded-lg bg-background border-input text-sm"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={sending || !email.trim()}
            className="w-full h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-sm"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Send verification link
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
};

export default VerifyEmail;
