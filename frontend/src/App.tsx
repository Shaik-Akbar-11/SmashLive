import React, { Suspense, lazy, useEffect } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useNotifications } from "@/hooks/use-notifications";
import { startKeepAlive } from "@/hooks/use-keep-alive";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/hooks/use-theme";
import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import Index from "./pages/Index";
import AppShell from "./components/layout/AppShell";
import { ScrollManager } from "./components/layout/ScrollManager";
import { safeJsonParse } from "@/lib/utils";

// Route-level code splitting keeps the initial landing bundle fast
const LiveMatch = lazy(() => import("./pages/LiveMatch"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const CreateTournament = lazy(() => import("./pages/CreateTournament"));
const TournamentDetail = lazy(() => import("./pages/TournamentDetail"));
const PlayerProfile = lazy(() => import("./pages/PlayerProfile"));
const EditProfile = lazy(() => import("./pages/EditProfile"));
const AccountSecurity = lazy(() => import("./pages/AccountSecurity"));
const LiveBroadcast = lazy(() => import("./pages/LiveBroadcast"));
const Rankings = lazy(() => import("./pages/Rankings"));
const News = lazy(() => import("./pages/News"));
const Smashed = lazy(() => import("./pages/Smashed"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const MigrateAccount = lazy(() => import("./pages/MigrateAccount"));
const Court = lazy(() => import("./pages/Court"));
const BroadcastCenter = lazy(() => import("./pages/BroadcastCenter"));
const CreateIndividualMatch = lazy(() => import("./pages/CreateIndividualMatch"));
const ScoringPage = lazy(() => import("./pages/ScoringPage"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const RegisterParticipant = lazy(() => import("./pages/RegisterParticipant"));
const MyCircuits = lazy(() => import("./pages/MyCircuits"));
const MatchScorecard = lazy(() => import("./pages/MatchScorecard"));
const Players = lazy(() => import("./pages/Players"));
const OrganizerWorkspace = lazy(() => import("./pages/OrganizerWorkspace"));
const MyMatches = lazy(() => import("./pages/MyMatches"));
const MyTournaments = lazy(() => import("./pages/MyTournaments"));
const MatchConfirmation = lazy(() => import("./pages/MatchConfirmation"));
const InvitationPage = lazy(() => import("./pages/InvitationPage"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const Support = lazy(() => import("./pages/Support"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
    <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
    <span className="text-xs font-medium text-muted-foreground">
      Loading SmashLive...
    </span>
  </div>
);

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const { status, error, retrySession } = useAuth();

  if (status === 'initializing') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-sky-500" />
        <span className="text-xs font-medium text-muted-foreground">
          Restoring session...
        </span>
      </div>
    );
  }

  // Temporary connectivity / cold-start failure — NEVER redirect or clear session!
  if (status === 'error') {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center space-y-4">
          <div className="mx-auto h-11 w-11 rounded-full bg-amber-500/15 flex items-center justify-center">
            <WifiOff className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">Connection interrupted</h2>
            <p className="text-xs text-muted-foreground">
              {error || 'Unable to verify your session right now. Your sign-in has not been cleared.'}
            </p>
          </div>
          <Button
            onClick={() => { void retrySession(); }}
            className="h-10 px-5 rounded-xl bg-[#0B1F3A] dark:bg-sky-500 text-white text-xs font-semibold gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry Connection
          </Button>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" state={{ from }} replace />;
  }

  return <>{children}</>;
};

const AppInner = () => {
  useNotifications();
  useTheme();
  const location = useLocation();

  // Dynamic page title based on route
  useEffect(() => {
    const path = location.pathname;
    const titles: Record<string, string> = {
      '/':                   'SmashLive — Every Match. Every Player. Every Smash.',
      '/login':              'Sign In | SmashLive',
      '/register':           'Create Account | SmashLive',
      '/verify-email':       'Verify Email | SmashLive',
      '/forgot-password':    'Forgot Password | SmashLive',
      '/reset-password':     'Reset Password | SmashLive',
      '/migrate-account':    'Upgrade Account | SmashLive',
      '/onboarding':         'Onboarding | SmashLive',
      '/settings/security':  'Security Settings | SmashLive',
      '/organizer':              'Organizer Hub | SmashLive',
      '/organizer/tournaments':  'Organized Tournaments | SmashLive',
      '/organizer/matches':      'Organized Matches | SmashLive',
      '/my-matches':             'My Matches | SmashLive',
      '/my-tournaments':         'My Tournaments | SmashLive',
      '/dashboard':          'Dashboard | SmashLive',
      '/live-match/active':  'Matches | SmashLive',
      '/live-match/create':  'New Match | SmashLive',
      '/tournaments':        'Tournaments | SmashLive',
      '/tournaments/create': 'Create Tournament | SmashLive',
      '/players':            'Players | SmashLive',
      '/player/me':          'My Profile | SmashLive',
      '/player/edit':        'Edit Profile | SmashLive',
      '/rankings':           'Rankings | SmashLive',
      '/news':               'News | SmashLive',
      '/broadcast/create':   'Create Broadcast | SmashLive',
      '/broadcast/center':   'Broadcast Center | SmashLive',
      '/smashed':            'Match History | SmashLive',
      '/my-circuits':        'My Circuits | SmashLive',
      '/privacy':            'Privacy Policy | SmashLive',
      '/terms':              'Terms of Use | SmashLive',
      '/support':            'Help & Support | SmashLive',
    };
    const title = titles[path]
      || (path.startsWith('/tournament/') ? 'Tournament | SmashLive'
        : path.startsWith('/broadcast/')  ? 'Live Match | SmashLive'
        : path.startsWith('/scoring/')    ? 'Scoring | SmashLive'
        : path.startsWith('/player/')     ? 'Player Profile | SmashLive'
        : path.startsWith('/match/')      ? 'Match Scorecard | SmashLive'
        : path.startsWith('/register/')   ? 'Register | SmashLive'
        : 'SmashLive');
    document.title = title;
  }, [location.pathname]);

  useEffect(() => {
    startKeepAlive();
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const cached = safeJsonParse<any[]>(localStorage.getItem('cache_matches_live'), []);
    const fresh = cached.filter((m: any) =>
      new Date(m.createdAt || 0).getTime() > oneDayAgo && m.status === 'live' && !m.winner
    );
    try {
      localStorage.setItem('cache_matches_live', JSON.stringify(fresh));
      // Purge any legacy long-lived token from localStorage
      localStorage.removeItem('authToken');
    } catch {
      // ignore storage errors
    }
  }, []);

  const protect = (el: React.ReactNode) => (
    <ProtectedRoute>{el}</ProtectedRoute>
  );

  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/"                    element={<Index />} />
          <Route path="/login"               element={<Login />} />
          <Route path="/register"            element={<Register />} />
          <Route path="/verify-email"        element={<VerifyEmail />} />
          <Route path="/forgot-password"     element={<ForgotPassword />} />
          <Route path="/reset-password"      element={<ResetPassword />} />
          <Route path="/migrate-account"     element={<MigrateAccount />} />
          <Route path="/onboarding"          element={protect(<Onboarding />)} />
          <Route path="/settings/security"   element={protect(<AccountSecurity />)} />
          <Route path="/organizer"             element={protect(<OrganizerWorkspace />)} />
          <Route path="/organizer/tournaments" element={protect(<MyTournaments mode="organized" />)} />
          <Route path="/organizer/matches"     element={protect(<MyMatches mode="organized" />)} />
          <Route path="/my-matches"            element={protect(<MyMatches mode="participating" />)} />
          <Route path="/my-tournaments"        element={protect(<MyTournaments mode="participating" />)} />
          <Route path="/match/:matchId/confirmation" element={protect(<MatchConfirmation />)} />
          <Route path="/invitations/:token"  element={<InvitationPage />} />
          <Route path="/dashboard"           element={protect(<Court />)} />
          <Route path="/court"               element={<Navigate to="/dashboard" replace />} />
          <Route path="/my-circuits"         element={protect(<MyCircuits />)} />
          <Route path="/smashed"             element={protect(<Smashed />)} />
          <Route path="/social"              element={<Navigate to="/players" replace />} />
          <Route path="/live-match/active"   element={<LiveMatch />} />
          <Route path="/live-match/create"   element={protect(<CreateIndividualMatch />)} />
          <Route path="/scoring/:matchId"    element={protect(<ScoringPage />)} />
          <Route path="/match/:id"           element={<MatchScorecard />} />
          <Route path="/tournaments"         element={<Tournaments />} />
          <Route path="/tournaments/create"  element={protect(<CreateTournament />)} />
          <Route path="/tournament/:id"      element={<TournamentDetail />} />
          <Route path="/players"             element={<Players />} />
          <Route path="/player/me"           element={protect(<PlayerProfile />)} />
          <Route path="/player/:id"          element={<PlayerProfile />} />
          <Route path="/player/edit"         element={protect(<EditProfile />)} />
          <Route path="/rankings"            element={<Rankings />} />
          <Route path="/news"                element={<News />} />
          <Route path="/broadcast/create"    element={<Navigate to="/live-match/create" replace />} />
          <Route path="/broadcast/center"    element={protect(<BroadcastCenter />)} />
          <Route path="/broadcast/:id"       element={<LiveBroadcast />} />
          <Route path="/register/:slug"      element={<RegisterParticipant />} />
          <Route path="/privacy"             element={<Privacy />} />
          <Route path="/terms"               element={<Terms />} />
          <Route path="/support"             element={<Support />} />
          <Route path="/pricing"             element={<Navigate to="/" replace />} />
          <Route path="*"                    element={<NotFound />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
};

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner position="top-center" />
        <BrowserRouter>
          <ScrollManager />
          <ErrorBoundary>
            <AuthProvider>
              <AppInner />
            </AuthProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
