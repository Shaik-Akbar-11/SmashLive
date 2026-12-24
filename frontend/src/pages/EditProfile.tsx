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

const LEVELS = ['beginner', 'intermediate', 'advanced', 'professional'];
const CATEGORIES = ["Men's Singles", "Women's Singles", "Men's Doubles", "Women's Doubles", "Mixed Doubles"];

const EditProfile = () => {
  const navigate = useNavigate();
  const goBack   = useSmartBack('/player/me');
  const [loading, setLoading] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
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
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-12">
      <Navbar />
      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-6">
        <div className="flex items-center justify-between">
          <button onClick={goBack} aria-label="Back" className="p-2 -ml-2 text-slate-400 hover:text-[#0B1F3A] md:hidden">
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="text-xl font-black text-[#0B1F3A] uppercase italic">Edit Profile</h1>
          <Button onClick={handleSave} disabled={loading} className="h-10 bg-[#0B1F3A] text-white px-5 rounded-xl font-black text-[10px] uppercase">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="h-3.5 w-3.5 mr-1.5" />Save</>}
          </Button>
        </div>

        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-xl space-y-5">

          {/* Avatar upload */}
          <div className="flex items-center gap-4 pb-4 border-b border-slate-50">
            <div className="relative shrink-0">
              <div className="h-16 w-16 rounded-full bg-[#0B1F3A] flex items-center justify-center text-sky-400 font-black text-2xl uppercase overflow-hidden">
                {avatar
                  ? <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
                  : (form.name?.[0] || '?')
                }
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 h-6 w-6 bg-sky-500 rounded-full flex items-center justify-center shadow-lg"
              >
                <Camera className="h-3 w-3 text-white" />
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
              <p className="font-black text-[#0B1F3A] uppercase italic">{form.name || 'Your Name'}</p>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Tap camera to change photo</p>
            </div>
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Full Name</Label>
            <Input value={form.name} onChange={e => set('name', e.target.value)}
              className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold" placeholder="Your name" />
          </div>

          {/* Gender + Age */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Gender</Label>
              <Select value={form.gender} onValueChange={v => set('gender', v)}>
                <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Age</Label>
              <Input type="number" value={form.age} onChange={e => set('age', e.target.value)}
                className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold" placeholder="Age" min={8} max={80} />
            </div>
          </div>

          {/* State + District */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">State</Label>
              <Select value={form.state} onValueChange={v => setForm(f => ({ ...f, state: v, district: '' }))}>
                <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold text-sm"><SelectValue placeholder="State" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {INDIAN_STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">District</Label>
              <Select value={form.district} onValueChange={v => set('district', v)} disabled={!form.state}>
                <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold text-sm"><SelectValue placeholder="District" /></SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                  {form.state && STATE_DISTRICTS[form.state]?.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Playing level */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Playing Level</Label>
            <Select value={form.playingLevel} onValueChange={v => set('playingLevel', v)}>
              <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold"><SelectValue placeholder="Select level" /></SelectTrigger>
              <SelectContent className="rounded-xl">
                {LEVELS.map(l => <SelectItem key={l} value={l} className="capitalize">{l.charAt(0).toUpperCase() + l.slice(1)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Preferred category */}
          <div className="space-y-1.5">
            <Label className="text-[10px] font-black uppercase text-slate-400 ml-1">Preferred Category</Label>
            <Select value={form.preferredCategory} onValueChange={v => set('preferredCategory', v)}>
              <SelectTrigger className="h-12 rounded-xl bg-slate-50 border-slate-100 font-bold"><SelectValue placeholder="Select category" /></SelectTrigger>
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
          className="w-full h-16 bg-[#0B1F3A] hover:bg-sky-500 text-white font-black text-lg rounded-[22px] shadow-xl transition-all gap-2">
          {loading ? <Loader2 className="animate-spin" /> : <><Zap className="h-5 w-5 fill-current" /> Save Profile</>}
        </Button>

        {/* Account & Privacy controls */}
        <div className="app-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-sky-500" />
            <h2 className="text-sm font-black uppercase tracking-wider text-foreground">
              Account &amp; Privacy
            </h2>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer rounded-xl border border-border bg-muted/40 p-4">
            <div>
              <p className="text-sm font-bold text-foreground">Public Player Profile</p>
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
              className="flex-1 h-11 rounded-xl font-black text-xs uppercase tracking-wider gap-2"
            >
              <Download className="h-4 w-4 text-sky-500" /> Export My Data
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={privacyBusy}
              onClick={async () => {
                if (!confirm('Permanently delete your account and remove your personal data? This cannot be undone.')) return;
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
              className="flex-1 h-11 rounded-xl font-black text-xs uppercase tracking-wider gap-2 border-red-200 dark:border-red-500/30 text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15"
            >
              <Trash2 className="h-4 w-4" /> Delete Account
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EditProfile;
