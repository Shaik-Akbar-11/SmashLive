import React, { Suspense, lazy, useEffect } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useNotifications } from "@/hooks/use-notifications";
import { startKeepAlive } from "@/hooks/use-keep-alive";
import { AuthService } from "@/services/auth.service";
import { useTheme } from "@/hooks/use-theme";
import { Loader2 } from "lucide-react";
import Index from "./pages/Index";
import AppShell from "./components/layout/AppShell";
import { safeJsonParse } from "@/lib/utils";

// Route-level code splitting keeps the initial landing bundle fast
const LiveMatch = lazy(() => import("./pages/LiveMatch"));
const Tournaments = lazy(() => import("./pages/Tournaments"));
const CreateTournament = lazy(() => import("./pages/CreateTournament"));
const TournamentDetail = lazy(() => import("./pages/TournamentDetail"));
const PlayerProfile = lazy(() => import("./pages/PlayerProfile"));
const EditProfile = lazy(() => import("./pages/EditProfile"));
const LiveBroadcast = lazy(() => import("./pages/LiveBroadcast"));
const CreateBroadcast = lazy(() => import("./pages/CreateBroadcast"));
const Rankings = lazy(() => import("./pages/Rankings"));
const News = lazy(() => import("./pages/News"));
const Smashed = lazy(() => import("./pages/Smashed"));
const Login = lazy(() => import("./pages/Login"));
const Court = lazy(() => import("./pages/Court"));
const Social = lazy(() => import("./pages/Social"));
const BroadcastCenter = lazy(() => import("./pages/BroadcastCenter"));
const CreateIndividualMatch = lazy(() => import("./pages/CreateIndividualMatch"));
const ScoringPage = lazy(() => import("./pages/ScoringPage"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const RegisterParticipant = lazy(() => import("./pages/RegisterParticipant"));
const MyCircuits = lazy(() => import("./pages/MyCircuits"));
const MatchScorecard = lazy(() => import("./pages/MatchScorecard"));
const Players = lazy(() => import("./pages/Players"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const Support = lazy(() => import("./pages/Support"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient();

const RouteFallback = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
    <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
    <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">
      Loading SmashLive...
    </span>
  </div>
);

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const isLoggedIn = AuthService.isLoggedIn() && Boolean(AuthService.getToken());
  if (!isLoggedIn) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from }} replace />;
  }
  return <>{children}</>;
};

const AppInner = () => {
  useNotifications();
  useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  // Dynamic page title based on route
  useEffect(() => {
    const path = location.pathname;
    const titles: Record<string, string> = {
      '/':                   'SmashLive — Every Match. Every Player. Every Smash.',
      '/login':              'Login | SmashLive',
      '/onboarding':         'Onboarding | SmashLive',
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
      '/social':             'Social | SmashLive',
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
    } catch {
      // ignore storage errors
    }
  }, []);

  // Validate session on app load — only log out on confirmed 401 from server.
  useEffect(() => {
    const validate = async () => {
      if (!AuthService.isLoggedIn()) return;
      const token = AuthService.getToken();
      if (!token) {
        AuthService.logout();
        return;
      }
      try {
        const profile = await AuthService.getProfile();
        if (profile === null) {
          AuthService.logout();
          const publicPaths = ['/', '/login', '/tournaments', '/players', '/rankings', '/news', '/live-match/active', '/privacy', '/terms', '/support'];
          const isPublic =
            publicPaths.includes(window.location.pathname) ||
            window.location.pathname.startsWith('/tournament/') ||
            window.location.pathname.startsWith('/broadcast/') ||
            window.location.pathname.startsWith('/match/') ||
            window.location.pathname.startsWith('/register/') ||
            (window.location.pathname.startsWith('/player/') && window.location.pathname !== '/player/me' && window.location.pathname !== '/player/edit');
          if (!isPublic) {
            navigate('/login', { replace: true });
          }
        } else {
          const currentToken = AuthService.getToken();
          if (currentToken) {
            AuthService.setLocalSession({ ...profile, token: currentToken });
          }
        }
      } catch {
        // Network error / timeout / backend down — keep user signed in
      }
    };
    validate();
  }, [navigate]);

  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/"                    element={<Index />} />
          <Route path="/login"               element={<Login />} />
          <Route path="/onboarding"          element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
          <Route path="/dashboard"           element={<ProtectedRoute><Court /></ProtectedRoute>} />
          <Route path="/court"               element={<Navigate to="/dashboard" replace />} />
          <Route path="/my-circuits"         element={<ProtectedRoute><MyCircuits /></ProtectedRoute>} />
          <Route path="/smashed"             element={<ProtectedRoute><Smashed /></ProtectedRoute>} />
          <Route path="/social"              element={<ProtectedRoute><Social /></ProtectedRoute>} />
          <Route path="/live-match/active"   element={<LiveMatch />} />
          <Route path="/live-match/create"   element={<ProtectedRoute><CreateIndividualMatch /></ProtectedRoute>} />
          <Route path="/scoring/:matchId"    element={<ProtectedRoute><ScoringPage /></ProtectedRoute>} />
          <Route path="/match/:id"           element={<MatchScorecard />} />
          <Route path="/tournaments"         element={<Tournaments />} />
          <Route path="/tournaments/create"  element={<ProtectedRoute><CreateTournament /></ProtectedRoute>} />
          <Route path="/tournament/:id"      element={<TournamentDetail />} />
          <Route path="/players"             element={<Players />} />
          <Route path="/player/me"           element={<ProtectedRoute><PlayerProfile /></ProtectedRoute>} />
          <Route path="/player/:id"          element={<PlayerProfile />} />
          <Route path="/player/edit"         element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
          <Route path="/rankings"            element={<Rankings />} />
          <Route path="/news"                element={<News />} />
          <Route path="/broadcast/create"    element={<ProtectedRoute><CreateBroadcast /></ProtectedRoute>} />
          <Route path="/broadcast/center"    element={<ProtectedRoute><BroadcastCenter /></ProtectedRoute>} />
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
          <ErrorBoundary>
            <AppInner />
          </ErrorBoundary>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
