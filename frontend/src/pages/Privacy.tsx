import React from 'react';
import Navbar from '@/components/layout/Navbar';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSmartBack } from '@/hooks/use-smart-back';

const Privacy = () => {
  const goBack = useSmartBack();
  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <Navbar />
      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <Button
          onClick={goBack}
          variant="ghost"
          className="h-9 px-3 rounded-xl border border-border bg-card text-xs font-black uppercase tracking-wider gap-1.5 md:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Button>

        <div className="app-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-foreground uppercase italic">
                Privacy Policy
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Last updated: December 2026 · SmashLive
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">1. Information We Collect</h2>
              <p>
                We collect only what is needed to run SmashLive: your email address for OTP sign-in,
                display name, Smash ID, optional state/district/club/university, playing level, and
                your badminton match and tournament participation records.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">2. What Is Public vs. Private</h2>
              <p>
                Your email address, phone number, and age are <strong>never</strong> displayed on public
                player profiles, public tournament brackets, standings, or live scoreboards. Only
                authorized tournament organizers can view registration contact details needed to run
                their event. You can toggle your profile visibility in <strong>Edit Profile</strong>.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">3. Younger Players</h2>
              <p>
                Players under 18 should register and participate with parent or guardian permission.
                Age is kept private and never exposed on public endpoints.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">4. Data Export &amp; Account Deletion</h2>
              <p>
                You can export your account data or permanently delete your account at any time from
                <strong> Edit Profile → Account &amp; Privacy</strong>. Deleting your account removes
                your personal contact details, avatar, and social connections immediately and revokes
                all active sessions.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">5. Free Launch &amp; Zero Ads</h2>
              <p>
                SmashLive is free to use with no advertisements and does not sell personal data to third parties.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Privacy;
