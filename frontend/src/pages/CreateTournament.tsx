import React, { useState } from 'react';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trophy, Check, Loader2, ChevronLeft, Calendar, Copy, Download, ShieldCheck, Phone, Mail, Clock, Building2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSmartBack } from '@/hooks/use-smart-back';
import { TournamentAPI } from '@/services/api';
import { showSuccess, showError } from '@/utils/toast';
import { safeJsonParse } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import EntitySearch from '@/components/ui/EntitySearch';

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Singapore',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
];

const CreateTournament = () => {
  const navigate  = useNavigate();
  const goBack    = useSmartBack('/tournaments');
  const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
  const savedProfile = safeJsonParse<Record<string, any>>(localStorage.getItem('userProfile'), {});

  const [loading, setLoading]     = useState(false);
  const [done, setDone]           = useState(false);
  const [copied, setCopied]       = useState(false);
  const [slug, setSlug]           = useState('');
  const [form, setForm]           = useState({
    name: '',
    description: '',
    rules: '',
    eligibility: '',
    city: '',
    state: '',
    country: 'India',
    venue: '',
    publicAddress: '',
    start_date: '',
    end_date: '',
    reg_open_date: new Date().toISOString().split('T')[0],
    reg_deadline: '',
    dailyStartTime: '09:00',
    timezone: 'Asia/Kolkata',
    courtsCount: '2',
    format: 'knockout',
    category: 'singles',
    max_participants: '16',
    contactDisplayName: savedProfile?.name || '',
    organizationName: '',
    officialEmail: savedProfile?.email || '',
    officialPhone: savedProfile?.mobile || '',
    whatsappNumber: '',
    preferredMethod: 'in_app',
    availabilityHours: '09:00 – 19:00',
    showEmailPublicly: false,
    showPhonePublicly: false,
    showWhatsappPublicly: false,
    isYouthManaged: false,
  });

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  const handleCreate = async () => {
    if (!form.name.trim() || !form.start_date || !form.city.trim()) {
      showError('Please fill tournament name, city, and start date.');
      return;
    }
    if (!form.reg_deadline) {
      showError('Registration deadline is required.');
      return;
    }
    if (form.end_date && form.end_date < form.start_date) {
      showError('End date cannot be before start date.');
      return;
    }
    if (form.reg_deadline > form.start_date) {
      showError('Registration deadline cannot be after the tournament start date.');
      return;
    }
    if (form.reg_open_date && form.reg_open_date > form.reg_deadline) {
      showError('Registration open date cannot be after the registration deadline.');
      return;
    }
    setLoading(true);
    const generatedSlug = form.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      + '-' + Math.random().toString(36).substring(2, 7);
    try {
      const organizerContact = {
        displayName: form.contactDisplayName.trim() || savedProfile?.name || 'Organizer',
        organizationName: form.organizationName.trim() || undefined,
        officialEmail: form.officialEmail.trim() || undefined,
        officialPhone: form.officialPhone.trim() || undefined,
        whatsappNumber: form.whatsappNumber.trim() || undefined,
        preferredMethod: form.preferredMethod,
        availabilityHours: form.availabilityHours.trim() || undefined,
        showEmailPublicly: form.showEmailPublicly,
        showPhonePublicly: form.showPhonePublicly,
        showWhatsappPublicly: form.showWhatsappPublicly,
        isYouthManaged: form.isYouthManaged,
      };

      const t = await TournamentAPI.create({
        name:             form.name.trim(),
        slug:             generatedSlug,
        description:      form.description.trim() || undefined,
        rules:            form.rules.trim() || undefined,
        eligibility:      form.eligibility.trim() || undefined,
        city:             form.city.trim(),
        state:            form.state.trim() || undefined,
        country:          form.country.trim() || 'India',
        venue:            form.venue.trim() || undefined,
        publicAddress:    form.publicAddress.trim() || undefined,
        start_date:       form.start_date,
        end_date:         form.end_date || form.start_date,
        reg_open_date:    form.reg_open_date || undefined,
        reg_deadline:     form.reg_deadline,
        dailyStartTime:   form.dailyStartTime || undefined,
        timezone:         form.timezone,
        courtsCount:      Math.max(1, parseInt(form.courtsCount, 10) || 1),
        format:           form.format,
        category:         form.category,
        max_participants: Math.max(2, parseInt(form.max_participants, 10) || 16),
        organizer:        organizerContact.organizationName || organizerContact.displayName,
        organizerContact,
        status:           'registration_open',
      });
      setSlug(t.slug || generatedSlug);
      setDone(true);
      showSuccess('Tournament created!');
    } catch (e: unknown) {
      showError(e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : 'Could not create tournament');
    } finally {
      setLoading(false);
    }
  };

  const regLink = `${window.location.origin}/register/${slug}`;
  const qrUrl   = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(regLink)}`;

  const downloadQR = async () => {
    try {
      const res  = await fetch(qrUrl);
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = `QR_${form.name.replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a); URL.revokeObjectURL(url);
      showSuccess('QR Downloaded!');
    } catch { showError('Download failed'); }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pb-20 md:pb-12">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
        <AnimatePresence mode="wait">
          {!done ? (
            <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button onClick={goBack} aria-label="Back" className="p-2 -ml-2 text-muted-foreground hover:text-foreground md:hidden">
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                  <div>
                    <h1 className="text-2xl font-bold text-foreground tracking-tight">New Tournament</h1>
                    <p className="text-xs text-muted-foreground">Configure schedule, venue, rules, and organizer contact preferences.</p>
                  </div>
                </div>
                <Button onClick={handleCreate} disabled={loading} className="h-10 bg-[#0B1F3A] dark:bg-sky-500 text-white px-6 rounded-xl font-semibold text-xs">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Tournament'}
                </Button>
              </div>

              {/* Core Details */}
              <section className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <Trophy className="h-4 w-4 text-sky-500" />
                  <h2 className="text-sm font-semibold text-foreground">Event Details</h2>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Tournament Name *</Label>
                  <Input value={form.name} onChange={e => set('name', e.target.value)}
                    className="h-11 rounded-xl bg-background border-border" placeholder="e.g. Hyderabad Open Badminton Championship 2026" />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Description (optional)</Label>
                  <Textarea value={form.description} onChange={e => set('description', e.target.value)}
                    rows={3} className="rounded-xl bg-background border-border" placeholder="Brief overview, shuttle type, prizes or trophies, check-in notes..." />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Rules & Format Notes (optional)</Label>
                    <Textarea value={form.rules} onChange={e => set('rules', e.target.value)}
                      rows={2} className="rounded-xl bg-background border-border" placeholder="Best of 3 to 21 pts, BWF rules..." />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Eligibility (optional)</Label>
                    <Textarea value={form.eligibility} onChange={e => set('eligibility', e.target.value)}
                      rows={2} className="rounded-xl bg-background border-border" placeholder="Open age / U-19 / State residents..." />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Format</Label>
                    <Select value={form.format} onValueChange={v => set('format', v)}>
                      <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="knockout">Knockout</SelectItem>
                        <SelectItem value="round_robin">Round Robin</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Category</Label>
                    <Select value={form.category} onValueChange={v => set('category', v)}>
                      <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="singles">Singles</SelectItem>
                        <SelectItem value="doubles">Doubles</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Max Participants</Label>
                    <Select
                      value={['4','8','16','32','64','128'].includes(form.max_participants) ? form.max_participants : 'custom'}
                      onValueChange={v => set('max_participants', v === 'custom' ? '' : v)}
                    >
                      <SelectTrigger className="h-11 rounded-xl bg-background border-border">
                        <SelectValue>
                          {['4','8','16','32','64','128'].includes(form.max_participants)
                            ? `${form.max_participants} Players`
                            : form.max_participants
                              ? `${form.max_participants} Players (Custom)`
                              : 'Custom'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {['4','8','16','32','64','128'].map(n => (
                          <SelectItem key={n} value={n}>{n} Players</SelectItem>
                        ))}
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {!['4','8','16','32','64','128'].includes(form.max_participants) && (
                  <Input
                    type="number"
                    min="2"
                    max="1024"
                    placeholder="Enter number of participants"
                    value={form.max_participants}
                    onChange={e => set('max_participants', e.target.value)}
                    className="h-11 rounded-xl bg-background border-border"
                  />
                )}
              </section>

              {/* Venue & Schedule */}
              <section className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
                <div className="flex items-center gap-2 border-b border-border pb-3">
                  <Calendar className="h-4 w-4 text-sky-500" />
                  <h2 className="text-sm font-semibold text-foreground">Venue & Schedule</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <EntitySearch
                    type="city" label="City *"
                    value={form.city}
                    onChange={v => set('city', v)}
                    placeholder="e.g. Hyderabad"
                  />
                  <EntitySearch
                    type="venue" label="Venue Name (optional)"
                    value={form.venue}
                    onChange={v => set('venue', v)}
                    placeholder="e.g. Gopichand Indoor Arena"
                    context={{ city: form.city }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-medium text-muted-foreground">Public Address (optional)</Label>
                    <Input value={form.publicAddress} onChange={e => set('publicAddress', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="Street, landmark, sector" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">State / Region</Label>
                    <Input value={form.state} onChange={e => set('state', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="e.g. Telangana" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Reg. Open Date</Label>
                    <Input type="date" value={form.reg_open_date} onChange={e => set('reg_open_date', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Reg. Deadline <span className="text-red-500">*</span></Label>
                    <Input type="date" value={form.reg_deadline} onChange={e => set('reg_deadline', e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      className="h-11 rounded-xl bg-background border-border" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Start Date <span className="text-red-500">*</span></Label>
                    <Input type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">End Date</Label>
                    <Input type="date" value={form.end_date} onChange={e => set('end_date', e.target.value)}
                      min={form.start_date || undefined}
                      className="h-11 rounded-xl bg-background border-border" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Daily Start Time</Label>
                    <Input type="time" value={form.dailyStartTime} onChange={e => set('dailyStartTime', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Timezone</Label>
                    <Select value={form.timezone} onValueChange={v => set('timezone', v)}>
                      <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {TIMEZONES.map(tz => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Courts Available</Label>
                    <Input type="number" min="1" max="50" value={form.courtsCount} onChange={e => set('courtsCount', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" />
                  </div>
                </div>
              </section>

              {/* Organizer Contact & Privacy Consent */}
              <section className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-500" />
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">Organizer Contact & Privacy</h2>
                      <p className="text-xs text-muted-foreground">
                        Email, phone, and WhatsApp stay private by default unless you check the consent box below. Players can always send an in-app inquiry.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Contact Person Name</Label>
                    <Input value={form.contactDisplayName} onChange={e => set('contactDisplayName', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="Organizer full name" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> Club / Academy / Org (optional)</Label>
                    <Input value={form.organizationName} onChange={e => set('organizationName', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="e.g. City Smash Academy" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> Official Email (optional)</Label>
                    <Input type="email" value={form.officialEmail} onChange={e => set('officialEmail', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="organizer@club.org" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> Official Phone (optional)</Label>
                    <Input value={form.officialPhone} onChange={e => set('officialPhone', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="+91 98765 43210" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">WhatsApp Number (optional)</Label>
                    <Input value={form.whatsappNumber} onChange={e => set('whatsappNumber', e.target.value)}
                      className="h-11 rounded-xl bg-background border-border" placeholder="With country code" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-muted-foreground">Preferred Contact Method</Label>
                    <Select value={form.preferredMethod} onValueChange={v => set('preferredMethod', v)}>
                      <SelectTrigger className="h-11 rounded-xl bg-background border-border"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="in_app">In-app inquiry (Recommended)</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="phone">Phone call</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Availability Hours (optional)</Label>
                  <Input value={form.availabilityHours} onChange={e => set('availabilityHours', e.target.value)}
                    className="h-11 rounded-xl bg-background border-border" placeholder="e.g. Mon–Sat, 09:00 – 19:00 IST" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-muted/40 border border-border p-4">
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <Checkbox checked={form.showEmailPublicly} onCheckedChange={v => set('showEmailPublicly', v === true)} className="mt-0.5" />
                    <span className="text-foreground">Show official email publicly on tournament page</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <Checkbox checked={form.showPhonePublicly} onCheckedChange={v => set('showPhonePublicly', v === true)} className="mt-0.5" />
                    <span className="text-foreground">Show official phone publicly on tournament page</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <Checkbox checked={form.showWhatsappPublicly} onCheckedChange={v => set('showWhatsappPublicly', v === true)} className="mt-0.5" />
                    <span className="text-foreground">Show WhatsApp contact button publicly</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                    <Checkbox checked={form.isYouthManaged} onCheckedChange={v => set('isYouthManaged', v === true)} className="mt-0.5" />
                    <span className="text-foreground">Youth / minor division (guardian contact recommended)</span>
                  </label>
                </div>
              </section>

              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={goBack} className="h-11 px-6 rounded-xl text-xs font-semibold">Cancel</Button>
                <Button onClick={handleCreate} disabled={loading} className="h-11 bg-[#0B1F3A] dark:bg-sky-500 text-white px-8 rounded-xl font-semibold text-xs">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create Tournament'}
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="done" initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="space-y-8 text-center pt-6 max-w-lg mx-auto">
              <div className="bg-emerald-500/10 w-20 h-20 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-lg">
                <Check className="h-10 w-10 stroke-[3px]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-3xl font-bold text-foreground">Tournament Created</h2>
                <p className="text-muted-foreground text-xs">Registration is open. Share the link or QR code with players.</p>
              </div>

              <div className="bg-card rounded-2xl p-8 border border-border shadow-md space-y-6">
                <div className="flex flex-col items-center gap-6">
                  <div className="relative">
                    <div className="p-4 bg-white rounded-2xl border border-border shadow-inner">
                      <img src={qrUrl} alt="Tournament QR code" className="w-48 h-48" />
                    </div>
                    <Button onClick={downloadQR} aria-label="Download QR code" className="absolute -bottom-3 -right-3 h-11 w-11 bg-sky-500 text-white rounded-xl shadow-lg border-none">
                      <Download className="h-5 w-5" />
                    </Button>
                  </div>
                  <div className="space-y-2 w-full text-left">
                    <Label className="text-xs font-medium text-muted-foreground">Registration Link</Label>
                    <div className="flex gap-2">
                      <div className="flex-1 h-11 bg-muted border border-border rounded-xl px-4 flex items-center overflow-hidden">
                        <span className="text-xs font-mono text-muted-foreground truncate">{regLink}</span>
                      </div>
                      <Button onClick={() => { navigator.clipboard.writeText(regLink); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                        aria-label="Copy link" className="h-11 w-11 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl shrink-0">
                        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <Button onClick={() => navigate('/my-tournaments')} className="h-12 bg-[#0B1F3A] dark:bg-sky-500 text-white rounded-xl font-semibold text-sm">
                  Go to My Tournaments
                </Button>
                <div className="flex items-center justify-center gap-4 text-xs">
                  <button onClick={() => navigate('/tournaments')} className="text-muted-foreground hover:text-foreground underline">
                    All Tournaments
                  </button>
                  <button onClick={() => navigate(isLoggedIn ? '/dashboard' : '/')} className="text-muted-foreground hover:text-foreground underline">
                    {isLoggedIn ? 'Dashboard' : 'Return Home'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default CreateTournament;
