import React from 'react';
import Navbar from '@/components/layout/Navbar';
import { Newspaper, Zap, Flame, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';

const releaseHighlights = [
  {
    tag: 'Scoring',
    title: 'Real-time live scoring with undo, idempotency & version checks',
    detail: 'Singles and doubles matches sync across spectators and scorers with automatic reconnect recovery.',
    to: '/live-match/active',
  },
  {
    tag: 'Tournaments',
    title: 'Responsive tournament grid cards & direct registration',
    detail: 'Track registration capacity, match progress, brackets, standings, and court schedules in one hub.',
    to: '/tournaments',
  },
  {
    tag: 'Careers',
    title: 'Verified rankings, badges & head-to-head player profiles',
    detail: 'Earn Smasher, Defender, Accumulator, Net Artist, and Ace Server badges from real match events.',
    to: '/rankings',
  },
  {
    tag: 'Privacy',
    title: 'Free launch with data export & account deletion controls',
    detail: 'Manage profile visibility, export your JSON data, or delete your account anytime from Edit Profile.',
    to: '/support',
  },
];

const News = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-50 pb-32 md:pb-12">
      <Navbar />

      <main className="w-full max-w-lg md:max-w-none mx-auto md:mx-0 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 md:py-8 space-y-8">
        {/* Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-sky-500" />
            <span className="text-[10px] font-black text-sky-600 uppercase tracking-[0.4em]">Release Notes</span>
          </div>
          <h1 className="text-4xl font-black text-[#0B1F3A] uppercase italic leading-none">
            Smash<span className="text-sky-500">Pulse</span>
          </h1>
          <p className="text-sm text-muted-foreground font-medium">
            Genuine product updates and live features across SmashLive.
          </p>
        </div>

        {/* Release Highlights */}
        <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 md:gap-4">
          {releaseHighlights.map((item) => (
            <div
              key={item.title}
              className="app-card p-5 flex items-start justify-between gap-4 active-press cursor-pointer hover:border-sky-500/40 transition-colors"
              onClick={() => navigate(item.to)}
            >
              <div className="flex items-start gap-4 flex-1 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-sky-50 flex items-center justify-center shrink-0">
                  <Zap className="h-5 w-5 text-sky-500" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Badge className="bg-[#0B1F3A] text-sky-400 border-none text-[10px] font-black uppercase px-2 h-5">
                    {item.tag}
                  </Badge>
                  <p className="text-sm font-black text-[#0B1F3A] uppercase italic leading-tight">{item.title}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.detail}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-300 shrink-0 mt-1" />
            </div>
          ))}
        </div>

        {/* CTA Banner */}
        <div className="bg-[#0B1F3A] rounded-3xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-sky-400 fill-current" />
            <span className="text-[10px] font-black text-sky-400 uppercase tracking-[0.3em]">Free to Use</span>
          </div>
          <h2 className="text-2xl font-black text-white uppercase italic leading-tight">
            Launch Your Tournament Today
          </h2>
          <p className="text-xs sm:text-sm text-white/70 font-medium max-w-xl">
            Create circuits, generate draws, share registration links, and score every court live with real athlete data.
          </p>
          <Button
            onClick={() => navigate('/tournaments/create')}
            className="w-full sm:w-auto px-8 h-12 bg-sky-500 text-white rounded-xl font-black text-xs uppercase tracking-widest border-none hover:bg-sky-400"
          >
            Create Tournament
          </Button>
        </div>
      </main>
    </div>
  );
};

export default News;
