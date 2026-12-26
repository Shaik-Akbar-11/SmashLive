import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthService, type UserProfile, type ActiveSession } from '@/services/auth.service';
import { NotificationAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import {
  ShieldCheck,
  Bell,
  Mail,
  Lock,
  Laptop,
  LogOut,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

const MIN_PASSWORD_LEN = 8;

const AccountSecurity = () => {
  const navigate = useNavigate();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmUnlinkGoogle, setConfirmUnlinkGoogle] = useState(false);
  const [notifPrefs, setNotifPrefs] = useState({
    inApp: true,
    tournaments: true,
    matches: true,
    followers: true,
    followedActivity: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [me, activeSessions, prefsRes] = await Promise.all([
        AuthService.getMe(),
        AuthService.listSessions().catch(() => []),
        NotificationAPI.getPreferences().catch(() => null),
      ]);
      setUser(me);
      setSessions(activeSessions);
      if (prefsRes?.preferences) setNotifPrefs(prefsRes.preferences);
    } catch {
      showError('Unable to load account security details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !user) return;
    if (user.hasPassword && !currentPassword) {
      showError('Enter your current password.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LEN) {
      showError(`New password must be at least ${MIN_PASSWORD_LEN} characters long.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      showError('New passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const updated = await AuthService.changePassword(
        user.hasPassword ? currentPassword : undefined,
        newPassword
      );
      setUser(updated);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showSuccess(user.hasPassword ? 'Password updated!' : 'Password set successfully!');
      load();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGoogle = async (credential: string) => {
    setBusy(true);
    try {
      const updated = await AuthService.linkGoogle(credential);
      setUser(updated);
      showSuccess('Google account connected!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not link Google account.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkGoogle = async () => {
    setBusy(true);
    try {
      const updated = await AuthService.unlinkGoogle();
      setUser(updated);
      showSuccess('Google account disconnected.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not disconnect Google account.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setBusy(true);
    try {
      await AuthService.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      showSuccess('Session revoked.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not revoke session.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="py-24 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24 md:pb-12">
      <Navbar />
      <main className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-sky-500" />
            <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">Account &amp; Security</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Security Settings</h1>
          <p className="text-sm text-muted-foreground">
            Manage your sign-in methods, password, and active device sessions.
          </p>
        </div>

        {/* Email status */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
                <Mail className="h-5 w-5 text-sky-500" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Registered email</p>
                <p className="text-sm font-semibold text-foreground truncate">{user?.email || '—'}</p>
              </div>
            </div>
            {user?.emailVerified ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-none gap-1 font-medium text-xs">
                <CheckCircle2 className="h-3.5 w-3.5" /> Verified
              </Badge>
            ) : (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none gap-1 font-medium text-xs">
                <AlertCircle className="h-3.5 w-3.5" /> Unverified
              </Badge>
            )}
          </div>
        </section>

        {/* Google connection */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Google account</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {user?.hasGoogle
                  ? `Connected as ${user.googleEmail || user.email}.`
                  : 'Connect Google for one-tap sign-in without losing your player history.'}
              </p>
            </div>
            {user?.hasGoogle && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmUnlinkGoogle(true)}
                className="h-9 rounded-lg text-xs font-semibold border-border"
              >
                Disconnect
              </Button>
            )}
          </div>

          {!user?.hasGoogle && (
            <div className="max-w-sm">
              <GoogleSignInButton
                text="continue_with"
                disabled={busy}
                onCredential={handleLinkGoogle}
                onError={(msg) => showError(msg)}
              />
            </div>
          )}
        </section>

        {/* Password management */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-foreground">
                {user?.hasPassword ? 'Change password' : 'Set a password'}
              </h2>
            </div>
            <Badge variant="secondary" className="text-xs font-medium">
              {user?.hasPassword ? 'Password enabled' : 'Not set'}
            </Badge>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-3.5 max-w-md">
            {user?.hasPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="sec-cur-pw" className="text-xs font-medium text-muted-foreground">
                  Current password
                </Label>
                <Input
                  id="sec-cur-pw"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-11 rounded-lg bg-background border-input text-sm"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="sec-new-pw" className="text-xs font-medium text-muted-foreground">
                  New password
                </Label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {newPassword.length}/{MIN_PASSWORD_LEN}+ chars
                </span>
              </div>
              <div className="relative">
                <Input
                  id="sec-new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="h-11 pr-10 rounded-lg bg-background border-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((s) => !s)}
                  aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sec-conf-pw" className="text-xs font-medium text-muted-foreground">
                Confirm new password
              </Label>
              <Input
                id="sec-conf-pw"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-11 rounded-lg bg-background border-input text-sm"
              />
            </div>

            <Button
              type="submit"
              disabled={busy}
              className="h-10 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 text-white font-semibold text-xs px-5"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {user?.hasPassword ? 'Update password' : 'Set password'}
            </Button>
          </form>
        </section>

        {/* Active sessions */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <Laptop className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-foreground">Active sessions</h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setConfirmLogoutAll(true)}
              className="h-9 rounded-lg text-xs font-semibold gap-1.5 border-border"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out all devices
            </Button>
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active session records found.</p>
          ) : (
            <div className="divide-y divide-border">
              {sessions.map((s) => (
                <div key={s._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-semibold text-foreground truncate max-w-md">
                        {s.userAgent || 'Browser session'}
                      </p>
                      {s.isCurrent && (
                        <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-none text-xs font-medium">
                          This device
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Last active {new Date(s.lastUsedAt).toLocaleString()}
                      {s.ip ? ` · ${s.ip}` : ''}
                    </p>
                  </div>
                  {!s.isCurrent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => handleRevokeSession(s._id)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10"
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notification preferences */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Bell className="h-4 w-4 text-sky-500" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">Notification preferences</h2>
              <p className="text-xs text-muted-foreground">Choose which real-time and in-app alerts you receive.</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {([
              { key: 'inApp', label: 'All in-app notifications', desc: 'Master switch for real-time bell alerts' },
              { key: 'tournaments', label: 'Tournament draws & rounds', desc: 'Draws, next opponents, approvals & announcements' },
              { key: 'matches', label: 'Matches & invitations', desc: 'Invites, schedules, reminders & result disputes' },
              { key: 'followers', label: 'New followers', desc: 'Alert when a player starts following you' },
              { key: 'followedActivity', label: 'Followed player activity', desc: 'Public matches & tournaments of players you follow' },
            ] as const).map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/30 p-3.5 cursor-pointer hover:bg-muted/50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={notifPrefs[item.key]}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setNotifPrefs((prev) => ({ ...prev, [item.key]: checked }));
                    try {
                      await NotificationAPI.updatePreferences({ [item.key]: checked });
                    } catch {
                      setNotifPrefs((prev) => ({ ...prev, [item.key]: !checked }));
                      showError('Could not save notification preference.');
                    }
                  }}
                  className="mt-0.5 h-4 w-4 accent-sky-500 shrink-0"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Danger zone */}
        <section className="bg-card border border-red-500/30 rounded-2xl p-6 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Delete account</h2>
            <p className="text-xs text-muted-foreground">
              Permanently removes your personal contact details, credentials, and active sessions.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
            className="h-10 rounded-lg text-xs font-semibold gap-2 border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </Button>
        </section>
      </main>

      <ConfirmDialog
        open={confirmUnlinkGoogle}
        onOpenChange={setConfirmUnlinkGoogle}
        title="Disconnect Google account?"
        description="You will still be able to sign in with your email and password."
        confirmLabel="Disconnect"
        onConfirm={handleUnlinkGoogle}
      />

      <ConfirmDialog
        open={confirmLogoutAll}
        onOpenChange={setConfirmLogoutAll}
        title="Sign out from all devices?"
        description="Every active browser and phone session will be revoked immediately."
        confirmLabel="Sign out all"
        destructive
        onConfirm={async () => {
          setBusy(true);
          try {
            await AuthService.logoutAllAsync();
            showSuccess('Signed out from all devices.');
            navigate('/login', { replace: true });
          } catch (err) {
            showError(err instanceof Error ? err.message : 'Unable to sign out everywhere.');
          } finally {
            setBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Permanently delete your account?"
        description="Your personal contact details, password, Google link, and active sessions will be removed immediately. This cannot be undone."
        confirmLabel="Delete Account"
        destructive
        onConfirm={async () => {
          setBusy(true);
          try {
            await AuthService.deleteAccount();
            showSuccess('Account deleted.');
            navigate('/', { replace: true });
          } catch (err) {
            showError(err instanceof Error ? err.message : 'Failed to delete account.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
};

export default AccountSecurity;
