import React, { useState, useEffect, useRef } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronLeft, Save, Zap, Loader2, Camera, Download, Trash2, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSmartBack } from '@/hooks/use-smart-back';
import { showSuccess, showError } from '@/utils/toast';
import { AuthService } from '@/services/auth.service';
import { safeJsonParse } from '@/lib/utils';
import { INDIAN_STATES, STATE_DISTRICTS } from '@/data/locations';
import EntitySearch from '@/components/ui/EntitySearch';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const LEVELS = ['beginner', 'intermediate', 'advanced', 'professional'];
const CATEGORIES = ["Men's Singles", "Women's Singles", "Men's Doubles", "Women's Doubles", "Mixed Doubles"];

const EditProfile = () => {
  const navigate = useNavigate();
  const goBack   = useSmartBack('/player/me');
  const [loading, setLoading] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [avatar, setAvatar] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name:              '',
    gender:            '',
    state:             '',
    district:          '',
    age:               '',
    playingLevel:      '',
    preferredCategory: '',
    club:              '',
    university:        '',
  });

  useEffect(() => {
    const saved = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
    setAvatar(saved.avatar || '');
    setIsPublic(saved.isPublic !== false);
    setForm({
      name:              saved.name              || '',
      gender:            saved.gender            || '',
      state:             saved.state             || '',
      district:          saved.district          || '',
      age:               saved.age               ? String(saved.age) : '',
      playingLevel:      saved.playingLevel      || '',
      preferredCategory: saved.preferredCategory || '',
      club:              saved.club              || '',
      university:        saved.university        || '',
    });
  }, []);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim()) { showError('Name is required'); return; }
    setLoading(true);
    const update = {
      name:              form.name,
      gender:            form.gender,
      state:             form.state,
      district:          form.district,
      age:               form.age ? parseInt(form.age) : undefined,
      playingLevel:      form.playingLevel,
      preferredCategory: form.preferredCategory,
      club:              form.club,
      university:        form.university,
      avatar:            avatar,
      isPublic,
    };

    try {
      const updated = await AuthService.updateProfile(update);
      const current = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
      AuthService.setLocalSession({ ...current, ...update, ...(updated || {}) });
      showSuccess('Profile updated!');
      navigate('/player/me');
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : 'Failed to update profile. Please try again.';
      showError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
        <div className="flex items-center justify-between">
          <button onClick={goBack} aria-label="Back" className="p-2 -ml-2 text-muted-foreground hover:text-foreground md:hidden">
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Edit Profile</h1>
          <Button onClick={handleSave} disabled={loading} className="h-10 bg-[#0B1F3A] dark:bg-sky-500 text-white px-5 rounded-xl font-semibold text-xs hover:bg-[#132d52] dark:hover:bg-sky-600">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>}
          </Button>
        </div>

        <div className="bg-card rounded-2xl p-6 border border-border space-y-5">

          {/* Avatar upload */}
          <div className="flex items-center gap-4 pb-4 border-b border-border">
            <div className="relative shrink-0">
              <div className="h-16 w-16 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-bold text-2xl uppercase overflow-hidden">
                {avatar
                  ? <img src={avatar} alt="Profile avatar" className="w-full h-full object-cover" />
                  : (form.name?.[0] || '?')
                }
              </div>
              <button
                type="button"
                aria-label="Change profile photo"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 h-7 w-7 bg-sky-500 hover:bg-sky-600 rounded-full flex items-center justify-center border-2 border-card"
              >
                <Camera className="h-3.5 w-3.5 text-white" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) { showError('Image must be under 2MB'); return; }
                  const reader = new FileReader();
                  reader.onloadend = () => setAvatar(reader.result as string);
                  reader.readAsDataURL(file);
                }}
              />
            </div>
            <div>
              <p className="font-semibold text-foreground">{form.name || 'Your Name'}</p>
              <p className="text-xs text-muted-foreground">Tap the camera button to change your photo (max 2MB)</p>
            </div>
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">Full Name</Label>
            <Input value={form.name} onChange={e => set('name', e.target.value)}
              className="h-11 rounded-xl bg-background border-border" placeholder="Your name" />
          </div>

          {/* Gender + Age */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Gender</Label>
              <Select value={form.gender} onValueChange={v => set('gender', v)}>
                <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Age</Label>
              <Input type="number" value={form.age} onChange={e => set('age', e.target.value)}
                className="h-11 rounded-xl bg-background border-border" placeholder="Age" min={8} max={80} />
            </div>
          </div>

          {/* State + District */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">State</Label>
              <Select value={form.state} onValueChange={v => setForm(f => ({ ...f, state: v, district: '' }))}>
                <SelectTrigger className="h-11 rounded-xl bg-background border-border text-sm"><SelectValue placeholder="State" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">District</Label>
              <Select value={form.district} onValueChange={v => set('district', v)} disabled={!form.state}>
                <SelectTrigger className="h-11 rounded-xl bg-background border-border text-sm"><SelectValue placeholder="District" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {form.state && STATE_DISTRICTS[form.state]?.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Playing level */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">Playing Level</Label>
            <Select value={form.playingLevel} onValueChange={v => set('playingLevel', v)}>
              <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue placeholder="Select level" /></SelectTrigger>
              <SelectContent className="rounded-xl">
                {LEVELS.map(l => <SelectItem key={l} value={l} className="capitalize">{l.charAt(0).toUpperCase() + l.slice(1)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Preferred category */}
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">Preferred Category</Label>
            <Select value={form.preferredCategory} onValueChange={v => set('preferredCategory', v)}>
              <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue placeholder="Select category" /></SelectTrigger>
              <SelectContent className="rounded-xl">
                {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Club / Academy */}
          <EntitySearch
            type="club" label="Club / Academy"
            value={form.club}
            onChange={v => set('club', v)}
            placeholder="e.g. City Badminton Club"
            context={{ state: form.state }}
          />

          {/* University */}
          <EntitySearch
            type="university" label="University"
            value={form.university}
            onChange={v => set('university', v)}
            placeholder="e.g. JNTU"
            context={{ state: form.state }}
          />
        </div>

        <Button onClick={handleSave} disabled={loading}
          className="w-full h-12 bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white font-semibold text-sm rounded-xl transition-colors gap-2">
          {loading ? <Loader2 className="animate-spin h-4 w-4" /> : <><Zap className="h-4 w-4" /> Save Profile</>}
        </Button>

        {/* Account & Privacy controls */}
        <div className="app-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-sky-500" />
            <h2 className="text-sm font-semibold text-foreground">
              Account &amp; Privacy
            </h2>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer rounded-xl border border-border bg-muted/40 p-4">
            <div>
              <p className="text-sm font-semibold text-foreground">Public Player Profile</p>
              <p className="text-xs text-muted-foreground">
                Email, phone, and age are always private. Toggle whether you appear in the public directory.
              </p>
            </div>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-5 w-5 accent-sky-500 shrink-0"
            />
          </label>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/settings/security')}
              className="flex-1 h-11 rounded-xl font-semibold text-xs gap-2"
            >
              <ShieldCheck className="h-4 w-4 text-sky-500" /> Password, Google &amp; Sessions
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={privacyBusy}
              onClick={async () => {
                setPrivacyBusy(true);
                try {
                  const data = await AuthService.exportAccountData();
                  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'smashlive-account-export.json';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  showSuccess('Account data exported!');
                } catch (err: any) {
                  showError(err?.message || 'Could not export data');
                } finally {
                  setPrivacyBusy(false);
                }
              }}
              className="flex-1 h-11 rounded-xl font-semibold text-xs gap-2"
            >
              <Download className="h-4 w-4 text-sky-500" /> Export My Data
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={privacyBusy}
              onClick={() => setShowDeleteConfirm(true)}
              className="flex-1 h-11 rounded-xl font-semibold text-xs gap-2 border-red-200 dark:border-red-500/30 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15"
            >
              <Trash2 className="h-4 w-4" /> Delete Account
            </Button>
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Permanently delete your account?"
        description="Your personal contact details, avatar, and social links will be removed immediately and all active sessions will be revoked. This cannot be undone."
        confirmLabel="Delete Account"
        destructive
        onConfirm={async () => {
          setPrivacyBusy(true);
          try {
            await AuthService.deleteAccount();
            showSuccess('Account deleted.');
            navigate('/', { replace: true });
          } catch (err: any) {
            showError(err?.message || 'Failed to delete account');
          } finally {
            setPrivacyBusy(false);
          }
        }}
      />
    </div>
  );
};

export default EditProfile;
