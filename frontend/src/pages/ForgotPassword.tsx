import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { AuthService } from '@/services/auth.service';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await AuthService.forgotPassword(email);
      setDoneMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardLayout
      title="Forgot password"
      subtitle="We’ll email you a single-use link to reset your password."
      footer={
        <Link to="/login" className="font-semibold text-foreground hover:text-sky-600 dark:hover:text-sky-400 underline underline-offset-4">
          Back to sign in
        </Link>
      }
    >
      {doneMessage ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-sm text-foreground leading-relaxed">{doneMessage}</p>
          <p className="text-xs text-muted-foreground">
            Reset links expire in 30 minutes and can only be used once.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email" className="text-xs font-medium text-foreground">
              Email address
            </Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                id="forgot-email"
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
            Send reset link
          </Button>
        </form>
      )}
    </AuthCardLayout>
  );
};

export default ForgotPassword;
