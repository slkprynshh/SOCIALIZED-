import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAppStore } from '@/stores/appStore';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Primitives';

// Route-level code splitting for fast cold start (< 2s budget)
const HomePage = lazy(() => import('@/features/home/HomePage').then((m) => ({ default: m.HomePage })));
const ExplorePage = lazy(() =>
  import('@/features/explore/ExplorePage').then((m) => ({ default: m.ExplorePage })),
);
const CreatePage = lazy(() =>
  import('@/features/create/CreatePage').then((m) => ({ default: m.CreatePage })),
);
const MotionPage = lazy(() =>
  import('@/features/motion/MotionPage').then((m) => ({ default: m.MotionPage })),
);
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const SpacesPage = lazy(() =>
  import('@/features/spaces/SpacesPage').then((m) => ({ default: m.SpacesPage })),
);
const ConnectPage = lazy(() =>
  import('@/features/connect/ConnectPage').then((m) => ({ default: m.ConnectPage })),
);
const NotificationsPage = lazy(() =>
  import('@/features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const InsightsPage = lazy(() =>
  import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })),
);
const AuthPage = lazy(() => import('@/features/auth/AuthPage').then((m) => ({ default: m.AuthPage })));
const OnboardingPage = lazy(() =>
  import('@/features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return <Card className="p-6 text-sm text-[var(--text-muted)]">Loading view...</Card>;
}

function SystemSyncEffects() {
  const theme = useAppStore((s) => s.theme);
  const reduceMotion = useAppStore((s) => s.reduceMotion);
  const language = useAppStore((s) => s.language);
  const setOffline = useAppStore((s) => s.setOffline);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
      root.setAttribute('data-theme', resolved);
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-reduce-motion', String(reduceMotion));
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setOffline]);

  return null;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/explore" element={<Navigate to="/discover" replace />} />
          <Route path="/discover" element={<ExplorePage />} />
          <Route path="/spaces" element={<SpacesPage />} />
          <Route path="/connect" element={<ConnectPage />} />
          <Route path="/create" element={<CreatePage />} />
          <Route path="/motion" element={<MotionPage />} />
          <Route path="/profile" element={<Navigate to="/me" replace />} />
          <Route path="/me" element={<ProfilePage />} />
          <Route path="/u/:username" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/insights" element={<InsightsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SystemSyncEffects />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
