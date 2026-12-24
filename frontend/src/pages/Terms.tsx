import React from 'react';
import Navbar from '@/components/layout/Navbar';
import { FileText, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSmartBack } from '@/hooks/use-smart-back';

const Terms = () => {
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
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-foreground uppercase italic">
                Terms of Use
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Last updated: December 2026 · SmashLive
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">1. Free Product Access</h2>
              <p>
                SmashLive is provided completely free of charge during launch with no subscription
                plans or premium restrictions.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">2. Fair Play &amp; Accurate Scoring</h2>
              <p>
                Users agree not to submit fake matches, manipulate rankings, spoof tournament entries,
                or abuse live scoring controls. Only authorized creators, assigned scorers, referees,
                and administrators may update match scores.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">3. Respectful Community</h2>
              <p>
                Harassment, impersonation, spam, or posting unauthorized personal information of
                other players is strictly prohibited and may result in account suspension.
              </p>
            </section>
            <section className="space-y-1.5">
              <h2 className="text-sm font-black text-foreground uppercase">4. Service Availability</h2>
              <p>
                We strive for high reliability for live matches and tournaments, though temporary
                maintenance or network interruptions may occur. Always retain backup tournament
                sheets for critical championship finals.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Terms;
