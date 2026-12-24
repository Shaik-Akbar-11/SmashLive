import React from 'react';
import Navbar from '@/components/layout/Navbar';
import { HelpCircle, ArrowLeft, Mail, ShieldCheck, FileText, Trophy, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { useSmartBack } from '@/hooks/use-smart-back';

const FAQS = [
  {
    q: 'Is SmashLive free to use?',
    a: 'Yes. Every feature — live scoring, tournaments, brackets, rankings, badges, head-to-head stats, and shareable result cards — is completely free with no subscriptions or ads.',
  },
  {
    q: 'How are SmashLive Rankings & Badges calculated?',
    a: 'Rankings update automatically once per completed, walkover, or retired match (winners earn +10 points, tournament winners +50, runners-up +25; abandoned and disqualified matches award no points). Badges like Smasher, Defender, Accumulator, Net Artist, and Ace Server are computed directly from your own side-attributed match events.',
  },
  {
    q: 'Who can score a match?',
    a: 'Only the match creator, an assigned scorer, a referee, or an admin can start, score, undo, pause, or finalize a match. Anyone can watch live scoreboards without logging in.',
  },
  {
    q: 'How do I delete my account or export my data?',
    a: 'Sign in, open Edit Profile, and scroll to Account & Privacy to export your JSON data or permanently delete your account.',
  },
];

const Support = () => {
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
              <HelpCircle className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-foreground uppercase italic">
                Help &amp; Support
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Every Match. Every Player. Every Smash.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FAQS.map((item) => (
              <div key={item.q} className="rounded-2xl border border-border bg-muted/40 p-4 space-y-1.5">
                <p className="text-sm font-black text-foreground">{item.q}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#0B1F3A] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-widest text-sky-400">
                Feedback &amp; Bug Reports
              </p>
              <p className="text-sm text-white/80">
                Running a college, club, or academy tournament? Reach out for help or share feedback.
              </p>
            </div>
            <a
              href="mailto:smashliveoff@gmail.com?subject=SmashLive%20Support"
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-black uppercase tracking-wider shrink-0"
            >
              <Mail className="h-4 w-4" /> Contact Support
            </a>
          </div>

          <div className="flex flex-wrap gap-3 pt-2 text-xs font-bold text-muted-foreground">
            <Link to="/privacy" className="inline-flex items-center gap-1.5 hover:text-sky-500">
              <ShieldCheck className="h-3.5 w-3.5" /> Privacy Policy
            </Link>
            <Link to="/terms" className="inline-flex items-center gap-1.5 hover:text-sky-500">
              <FileText className="h-3.5 w-3.5" /> Terms of Use
            </Link>
            <Link to="/tournaments" className="inline-flex items-center gap-1.5 hover:text-sky-500">
              <Trophy className="h-3.5 w-3.5" /> Tournaments
            </Link>
            <Link to="/live-match/active" className="inline-flex items-center gap-1.5 hover:text-sky-500">
              <Zap className="h-3.5 w-3.5" /> Live Matches
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Support;
