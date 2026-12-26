import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, Loader2, ArrowRight, ArrowLeft, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AuthCardLayout } from '@/components/auth/AuthCardLayout';
import { AuthService } from '@/services/auth.service';
import { INDIAN_STATES, STATE_DISTRICTS } from '@/data/locations';
import { safeJsonParse, cn } from '@/lib/utils';
import { showSuccess, showError } from '@/utils/toast';

const STEPS = ['Identity', 'Badminton profile', 'Interests', 'Ready'];

const LEVELS = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'professional', label: 'Competitive' },
];

const CATEGORIES = ['Singles', 'Doubles', 'Mixed Doubles', 'All'];

const INTERESTS = [
  { id: 'player', label: 'Badminton player', desc: 'Track matches, ratings, and stats' },
  { id: 'coach', label: 'Coach', desc: 'Follow athlete progress and form' },
  { id: 'organizer', label: 'Tournament organizer', desc: 'Run brackets and live scoring' },
  { id: 'enthusiast', label: 'Badminton enthusiast', desc: 'Watch live scores and rankings' },
];

const Onboarding = () => {
  const navigate = useNavigate();
  const profile = safeJsonParse<any>(localStorage.getItem('userProfile'), {});
  const draftKey = profile?._id ? `smashlive_onboarding_${profile._id}` : null;
  const savedDraft = draftKey ? safeJsonParse<any>(sessionStorage.getItem(draftKey), {}) : {};
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<number>(() => {
    const n = Number(savedDraft?.step);
    return Number.isInteger(n) && n >= 0 && n < STEPS.length ? n : 0;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Identity (restored from sessionStorage draft on mid-onboarding refresh)
  const [name, setName] = useState<string>(savedDraft?.name ?? profile?.name ?? '');
  const [username, setUsername] = useState<string>(savedDraft?.username ?? profile?.username ?? '');
  const [avatar, setAvatar] = useState<string>(savedDraft?.avatar ?? profile?.avatar ?? '');

  // Step 2: Badminton profile (all optional)
  const [country, setCountry] = useState<string>(savedDraft?.country ?? profile?.country ?? 'India');
  const [state, setState] = useState<string>(savedDraft?.state ?? profile?.state ?? '');
  const [district, setDistrict] = useState<string>(savedDraft?.district ?? profile?.district ?? '');
  const [playingLevel, setPlayingLevel] = useState<string>(savedDraft?.playingLevel ?? profile?.playingLevel ?? '');
  const [preferredCategory, setPreferredCategory] = useState<string>(savedDraft?.preferredCategory ?? profile?.preferredCategory ?? '');
  const [dominantHand, setDominantHand] = useState<string>(savedDraft?.dominantHand ?? profile?.dominantHand ?? '');
  const [club, setClub] = useState<string>(savedDraft?.club ?? profile?.club ?? '');

  // Step 3: Interests (profile preference only — never grants privileged roles)
  const [interests, setInterests] = useState<string[]>(
    Array.isArray(savedDraft?.interests)
      ? savedDraft.interests
      : Array.isArray(profile?.interests)
        ? profile.interests
        : ['player']
  );

  // Persist non-sensitive onboarding draft across browser refreshes
  useEffect(() => {
    if (!draftKey) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          step,
          name,
          username,
          avatar,
          country,
          state,
          district,
          playingLevel,
          preferredCategory,
          dominantHand,
          club,
          interests,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [draftKey, step, name, username, avatar, country, state, district, playingLevel, preferredCategory, dominantHand, club, interests]);

  const toggleInterest = (id: string) => {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleFinish = async () => {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await AuthService.completeOnboarding({
        name: name.trim() || profile?.name || 'Player',
        ...(username.trim() ? { username: username.trim().toLowerCase() } : {}),
        ...(avatar ? { avatar } : {}),
        country: country.trim() || 'India',
        state,
        district,
        playingLevel: playingLevel || undefined,
        preferredCategory,
        dominantHand: dominantHand || undefined,
        club: club.trim(),
        interests,
      });
      if (draftKey) {
        try { sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
      }
      showSuccess('Welcome to SmashLive! Your profile is ready.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkipAll = async () => {
    setSaving(true);
    try {
      await AuthService.completeOnboarding({
        name: name.trim() || profile?.name || 'Player',
      });
    } catch {
      AuthService.setLocalSession({ ...profile, onboardingComplete: true });
    } finally {
      if (draftKey) {
        try { sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
      }
      setSaving(false);
      navigate('/dashboard', { replace: true });
    }
  };

  const next = () => {
    setError(null);
    if (step === 0 && name.trim().length < 2) {
      setError('Please enter your display name (at least 2 characters).');
      return;
    }
    if (step < STEPS.length - 1) setStep((s) => s + 1);
  };

  return (
    <AuthCardLayout
      title={step === 3 ? 'You’re all set' : STEPS[step]}
      subtitle={
        step === 3
          ? 'Your free SmashLive player profile is ready.'
          : `Step ${step + 1} of ${STEPS.length} — you can skip optional details anytime.`
      }
      maxWidth="md"
      footer={
        step < 3 ? (
          <button
            type="button"
            onClick={handleSkipAll}
            disabled={saving}
            className="font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip setup and go to dashboard
          </button>
        ) : null
      }
    >
      {/* Compact step progress bar */}
      <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              i <= step ? 'bg-sky-500' : 'bg-muted'
            )}
          />
        ))}
      </div>

      {/* Step 1: Identity */}
      {step === 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="h-14 w-14 rounded-full bg-[#0B1F3A] text-sky-400 flex items-center justify-center font-bold text-lg uppercase overflow-hidden">
                {avatar ? (
                  <img src={avatar} alt="Avatar preview" className="h-full w-full object-cover" />
                ) : (
                  name?.[0] || '?'
                )}
              </div>
              <button
                type="button"
                aria-label="Upload profile picture"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-sky-500 text-white flex items-center justify-center border-2 border-card"
              >
                <Camera className="h-3 w-3" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 2 * 1024 * 1024) {
                    showError('Profile picture must be under 2MB.');
                    return;
                  }
                  const reader = new FileReader();
                  reader.onloadend = () => setAvatar(String(reader.result || ''));
                  reader.readAsDataURL(file);
                }}
              />
            </div>
            <div className="text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Profile photo (optional)</p>
              <p>PNG or JPG under 2MB.</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ob-name" className="text-xs font-medium text-foreground">
              Display name
            </Label>
            <Input
              id="ob-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="How other players see you"
              className="h-11 rounded-lg bg-background border-input text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ob-username" className="text-xs font-medium text-foreground">
              Username (optional)
            </Label>
            <Input
              id="ob-username"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
              placeholder="e.g. akbar.smash"
              className="h-11 rounded-lg bg-background border-input text-sm font-mono"
            />
            <p className="text-xs text-muted-foreground">3–30 characters: letters, numbers, _, ., or -.</p>
          </div>
        </div>
      )}

      {/* Step 2: Badminton Profile */}
      {step === 1 && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ob-country" className="text-xs font-medium text-foreground">Country</Label>
              <Input
                id="ob-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
                className="h-11 rounded-lg bg-background border-input text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">State (optional)</Label>
              <Select value={state} onValueChange={(v) => { setState(v); setDistrict(''); }}>
                <SelectTrigger className="h-11 rounded-lg bg-background border-input text-sm">
                  <SelectValue placeholder="Select state" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {INDIAN_STATES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">City / District (optional)</Label>
              {state && STATE_DISTRICTS[state]?.length ? (
                <Select value={district} onValueChange={setDistrict}>
                  <SelectTrigger className="h-11 rounded-lg bg-background border-input text-sm">
                    <SelectValue placeholder="Select city" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {STATE_DISTRICTS[state].map((d) => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Your city"
                  className="h-11 rounded-lg bg-background border-input text-sm"
                />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-club" className="text-xs font-medium text-foreground">Club / Academy (optional)</Label>
              <Input
                id="ob-club"
                value={club}
                onChange={(e) => setClub(e.target.value)}
                placeholder="e.g. City Badminton Club"
                className="h-11 rounded-lg bg-background border-input text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">Playing experience (optional)</Label>
            <div className="grid grid-cols-2 gap-2">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setPlayingLevel(playingLevel === l.id ? '' : l.id)}
                  className={cn(
                    'h-10 rounded-lg border text-xs font-semibold transition-colors',
                    playingLevel === l.id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-border bg-background text-foreground hover:bg-muted/50'
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Preferred category</Label>
              <Select value={preferredCategory} onValueChange={setPreferredCategory}>
                <SelectTrigger className="h-11 rounded-lg bg-background border-input text-sm">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Dominant hand</Label>
              <div className="grid grid-cols-2 gap-2">
                {(['right', 'left'] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setDominantHand(dominantHand === h ? '' : h)}
                    className={cn(
                      'h-11 rounded-lg border text-xs font-semibold capitalize transition-colors',
                      dominantHand === h
                        ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                        : 'border-border bg-background text-foreground hover:bg-muted/50'
                    )}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Interests (preferences only) */}
      {step === 2 && (
        <div className="space-y-2.5">
          {INTERESTS.map((item) => {
            const active = interests.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleInterest(item.id)}
                className={cn(
                  'w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors',
                  active
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-border bg-background hover:bg-muted/40'
                )}
              >
                <div>
                  <p className="text-sm font-semibold text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
                </div>
                <div
                  className={cn(
                    'h-5 w-5 rounded-md border flex items-center justify-center shrink-0',
                    active ? 'bg-sky-500 border-sky-500 text-white' : 'border-border'
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
          <p className="text-xs text-muted-foreground pt-1">
            These personalize your experience only and do not change account permissions.
          </p>
        </div>
      )}

      {/* Step 4: Completion */}
      {step === 3 && (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 flex items-center justify-center">
            <Check className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-foreground">Welcome, {name || 'Athlete'}!</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your SmashLive account is ready. Head to your dashboard to track matches, join tournaments, and climb the rankings.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex gap-2.5 pt-1">
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setStep((s) => s - 1)}
            disabled={saving}
            className="h-11 rounded-lg px-4 text-xs font-semibold gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        )}
        {step < 3 ? (
          <Button
            type="button"
            onClick={next}
            className="flex-1 h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white font-semibold text-sm gap-1.5"
          >
            Continue
            <ArrowRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleFinish}
            disabled={saving}
            className="flex-1 h-11 rounded-lg bg-[#0B1F3A] dark:bg-sky-500 hover:bg-[#132d52] dark:hover:bg-sky-600 text-white font-semibold text-sm gap-1.5"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Go to dashboard
          </Button>
        )}
      </div>
    </AuthCardLayout>
  );
};

export default Onboarding;
