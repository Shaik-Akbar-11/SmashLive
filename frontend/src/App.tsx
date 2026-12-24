import React, { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useNotifications } from "@/hooks/use-notifications";
import { startKeepAlive } from "@/hooks/use-keep-alive";
import { AuthService } from "@/services/auth.service";
import { useTheme } from "@/hooks/use-theme";
import Index from "./pages/Index";
import LiveMatch from "./pages/LiveMatch";
import Tournaments from "./pages/Tournaments";
import CreateTournament from "./pages/CreateTournament";
import TournamentDetail from "./pages/TournamentDetail";
import PlayerProfile from "./pages/PlayerProfile";
import EditProfile from "./pages/EditProfile";
import LiveBroadcast from "./pages/LiveBroadcast";
import CreateBroadcast from "./pages/CreateBroadcast";
import Rankings from "./pages/Rankings";
import News from "./pages/News";
import Smashed from "./pages/Smashed";
import Login from "./pages/Login";
import Court from "./pages/Court";
import Social from "./pages/Social";
import BroadcastCenter from "./pages/BroadcastCenter";
import CreateIndividualMatch from "./pages/CreateIndividualMatch";
import ScoringPage from "./pages/ScoringPage";
import Onboarding from "./pages/Onboarding";
import RegisterParticipant from "./pages/RegisterParticipant";
import MyCircuits from "./pages/MyCircuits";
import MatchScorecard from "./pages/MatchScorecard";
import Players from "./pages/Players";
import NotFound from "./pages/NotFound";
import AppShell from "./components/layout/AppShell";
import { safeJsonParse } from "@/lib/utils";

const queryClient = new QueryClient();

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const isLoggedIn = AuthService.isLoggedIn() && Boolean(AuthService.getToken());
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const AppInner = () => {
  useNotifications();
  useTheme(); // ensures theme is reactive within the app tree
  const location = useLocation();
  const navigate = useNavigate();

  // Dynamic page title based on route
  useEffect(() => {
    const path = location.pathname;
    const titles: Record<string, string> = {
      '/':                   'SmashLive',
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
    };
    // Exact match first, then prefix match for dynamic routes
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
    // Clean up stale local match cache (older than 24h)
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const cached = safeJsonParse<any[]>(localStorage.getItem('cache_matches_live'), []);
    const fresh = cached.filter((m: any) =>
      new Date(m.createdAt || 0).getTime() > oneDayAgo && m.status === 'live' && !m.winner
    );
    localStorage.setItem('cache_matches_live', JSON.stringify(fresh));
  }, []);

  // Validate session on app load.
  // Only log out if the token is confirmed invalid by the server (profile fetch
  // returns null despite a token existing). Network errors and timeouts are
  // ignored — the user stays logged in and we try again next load.
  useEffect(() => {
    const validate = async () => {
      if (!AuthService.isLoggedIn()) return;
      const token = AuthService.getToken();
      if (!token) {
        // No token at all — clear and redirect
        AuthService.logout();
        return;
      }
      try {
        const profile = await AuthService.getProfile();
        if (profile === null) {
          // Server returned 401 confirming the token is invalid/revoked
          AuthService.logout();
          const publicPaths = ['/', '/login', '/tournaments', '/players', '/rankings', '/news', '/live-match/active'];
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
          // Keep cached profile fresh without overwriting the token
          const currentToken = AuthService.getToken();
          if (currentToken) {
            AuthService.setLocalSession({ ...profile, token: currentToken });
          }
        }
      } catch {
        // Network error / timeout / backend down — keep the user logged in
        // and use the cached profile from localStorage
      }
    };
    validate();
  }, [navigate]);

  return (
    <AppShell>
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
        <Route path="*"                    element={<NotFound />} />
      </Routes>
    </AppShell>
  );
};

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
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
