import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { GuidedTour } from './components/GuidedTour';
import {
  api,
  ApiError,
  loadStoredSession,
  saveStoredSession,
} from './lib/api';
import { ArchitecturePage } from './pages/ArchitecturePage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { RunViewPage } from './pages/RunViewPage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import type {
  AppStateResponse,
  AuthSession,
  PageRoute,
} from './types/opspilot';

function parseRouteFromPath(): { page: PageRoute; runId: string | null } {
  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/dashboard')) return { page: 'dashboard', runId: null };
  if (path.startsWith('/runs/')) {
    const rid = window.location.pathname.slice('/runs/'.length).split('/')[0];
    return { page: 'run', runId: rid || null };
  }
  if (path.startsWith('/runs')) return { page: 'run', runId: null };
  if (path.startsWith('/workflows')) return { page: 'workflows', runId: null };
  if (path.startsWith('/architecture'))
    return { page: 'architecture', runId: null };
  return { page: 'landing', runId: null };
}

function buildPath(page: PageRoute, runId: string | null): string {
  if (page === 'dashboard') return '/dashboard';
  if (page === 'run') return runId ? `/runs/${encodeURIComponent(runId)}` : '/runs';
  if (page === 'workflows') return '/workflows';
  if (page === 'architecture') return '/architecture';
  return '/';
}

export default function App() {
  const initial = parseRouteFromPath();
  const [page, setPage] = useState<PageRoute>(initial.page);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initial.runId
  );

  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  );
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadStoredSession()
  );
  const [state, setState] = useState<AppStateResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  const navigate = useCallback((nextPage: PageRoute, runId?: string | null) => {
    const resolvedRunId = runId !== undefined ? runId : null;
    setPage(nextPage);
    if (runId !== undefined) {
      setSelectedRunId(runId);
    }
    const targetUrl = buildPath(nextPage, nextPage === 'run' ? (resolvedRunId ?? selectedRunId) : null);
    if (window.location.pathname !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedRunId]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromPath();
      setPage(parsed.page);
      setSelectedRunId(parsed.runId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem('opspilot-theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleUnauthorized = useCallback(() => {
    saveStoredSession(null);
    setSession(null);
    setState(null);
    setAuthOpen(true);
  }, []);

  const fetchState = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const next = await api.getState(session.token, handleUnauthorized);
      setState(next);
      setStateError(null);
    } catch (err) {
      setStateError(
        err instanceof ApiError
          ? err.message
          : 'Unable to fetch OpsPilot backend state.'
      );
    } finally {
      setLoading(false);
    }
  }, [session, handleUnauthorized]);

  useEffect(() => {
    if (!session) {
      setState(null);
      return;
    }
    fetchState();
  }, [session, fetchState]);

  // Poll automatically while signed in and any run is active or awaiting approval
  useEffect(() => {
    if (!session) return;
    const hasActive = (state?.runs ?? []).some(
      (r) =>
        r.status === 'running' ||
        r.status === 'executing' ||
        r.status === 'awaiting_approval'
    );
    const intervalMs = hasActive ? 2500 : 10000;
    const id = setTimeout(() => {
      fetchState();
    }, intervalMs);
    return () => clearTimeout(id);
  }, [session, state?.runs, fetchState]);

  // Escape key exits guided tour
  useEffect(() => {
    if (!tourActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTourActive(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourActive]);

  const handleAuthenticated = useCallback(
    (newSession: AuthSession, startTour = false) => {
      saveStoredSession(newSession);
      setSession(newSession);
      setStateError(null);
      if (startTour) {
        setTourActive(true);
        setTourStep(1);
        navigate('workflows');
      } else if (page === 'landing') {
        navigate('dashboard');
      }
    },
    [navigate, page]
  );

  const handleTryDemo = useCallback(async () => {
    if (session) {
      setTourActive(true);
      setTourStep(1);
      navigate('workflows');
      return;
    }
    setStateError(null);
    try {
      const demoSession = await api.demoLogin();
      handleAuthenticated(demoSession, true);
    } catch {
      setAuthOpen(true);
    }
  }, [session, navigate, handleAuthenticated]);

  const handleSignOut = useCallback(() => {
    saveStoredSession(null);
    setSession(null);
    setState(null);
    setTourActive(false);
    navigate('landing');
  }, [navigate]);

  const handleSelectRun = useCallback(
    (rid: string) => {
      setSelectedRunId(rid);
      setPage('run');
      const targetUrl = buildPath('run', rid);
      if (window.location.pathname !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
      if (tourActive && tourStep === 1) {
        setTourStep(2);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [tourActive, tourStep]
  );

  const pendingCount = state?.metrics?.['awaiting approval'] ?? 0;

  return (
    <AppShell
      page={page}
      onNavigate={(p) => navigate(p)}
      session={session}
      onOpenAuth={() => setAuthOpen(true)}
      onTryDemo={handleTryDemo}
      onSignOut={handleSignOut}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      pendingCount={pendingCount}
    >
      {stateError && page === 'landing' && (
        <div
          role="alert"
          className="mb-6 rounded-[var(--radius-lg)] border border-[var(--status-danger)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[13px] text-[var(--status-danger)]"
        >
          {stateError}
        </div>
      )}

      {page === 'landing' && (
        <LandingPage
          session={session}
          integrations={state?.integrations ?? null}
          onTryDemo={handleTryDemo}
          onOpenAuth={() => setAuthOpen(true)}
          onNavigate={(p) => navigate(p)}
        />
      )}

      {page === 'dashboard' && (
        <DashboardPage
          session={session}
          state={state}
          loading={loading}
          error={stateError}
          onRefresh={fetchState}
          onOpenAuth={() => setAuthOpen(true)}
          onTryDemo={handleTryDemo}
          onSelectRun={handleSelectRun}
          onNavigate={(p) => navigate(p)}
        />
      )}

      {page === 'run' && (
        <RunViewPage
          session={session}
          runId={selectedRunId}
          runs={state?.runs ?? []}
          onSelectRun={handleSelectRun}
          onRefreshState={fetchState}
          onOpenAuth={() => setAuthOpen(true)}
          onTryDemo={handleTryDemo}
          onNavigate={(p) => navigate(p)}
          onUnauthorized={handleUnauthorized}
        />
      )}

      {page === 'workflows' && (
        <WorkflowsPage
          session={session}
          state={state}
          loading={loading}
          onRefreshState={fetchState}
          onRunStarted={handleSelectRun}
          onOpenAuth={() => setAuthOpen(true)}
          onTryDemo={handleTryDemo}
          onUnauthorized={handleUnauthorized}
        />
      )}

      {page === 'architecture' && <ArchitecturePage />}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <GuidedTour
        active={tourActive}
        stepIndex={tourStep}
        currentPage={page}
        onStepChange={setTourStep}
        onNavigate={(p) => navigate(p)}
        onClose={() => setTourActive(false)}
      />
    </AppShell>
  );
}
