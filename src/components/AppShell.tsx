import { useState } from 'react';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import type { AuthSession, PageRoute } from '../types/opspilot';

interface AppShellProps {
  page: PageRoute;
  onNavigate: (page: PageRoute) => void;
  session: AuthSession | null;
  onOpenAuth: () => void;
  onTryDemo: () => void;
  onSignOut: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  pendingCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: PageRoute; label: string }[] = [
  { id: 'landing', label: 'Overview' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'run', label: 'Runs' },
  { id: 'workflows', label: 'Workflows' },
  { id: 'architecture', label: 'Architecture' },
];

export function AppShell({
  page,
  onNavigate,
  session,
  onOpenAuth,
  onTryDemo,
  onSignOut,
  theme,
  onToggleTheme,
  pendingCount,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function go(target: PageRoute) {
    setMobileOpen(false);
    onNavigate(target);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              go('landing');
            }}
            className="font-display text-[17px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            OpsPilot
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  data-tour={`nav-${item.id}`}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-1.5 text-[14px] font-medium whitespace-nowrap shrink-0 cursor-pointer state-transition ${
                    active
                      ? 'text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                  {item.id === 'dashboard' && pendingCount > 0 && (
                    <span className="ml-1.5 font-mono-tabular text-[12px] text-[var(--status-warning)]">
                      ({pendingCount})
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[var(--accent)]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action + compact controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }
              className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] state-transition cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {session ? (
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-[13px] text-[var(--text-secondary)] whitespace-nowrap">
                  Role:{' '}
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                    {session.role}
                  </span>
                  {session.simulated_only && (
                    <span className="ml-1 font-mono-tabular text-[12px] text-[var(--status-warning)]">
                      [SIM]
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] state-transition cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onTryDemo}
                data-tour="header-try-demo"
                className="hidden sm:inline-flex items-center min-h-[38px] px-4 py-1.5 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium state-transition cursor-pointer whitespace-nowrap shrink-0"
              >
                Try the demo
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="flex md:hidden h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer (360px safe) */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 space-y-1">
            <nav aria-label="Mobile navigation" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center justify-between min-h-[44px] px-3 py-2 rounded-[var(--radius-md)] text-[14px] font-medium cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.id === 'dashboard' && pendingCount > 0 && (
                      <span className="font-mono-tabular text-[12px] text-[var(--status-warning)]">
                        {pendingCount} pending
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 mt-2 border-t border-[var(--border-hairline)] flex flex-col gap-2">
              {session ? (
                <>
                  <div className="px-3 py-1 text-[13px] text-[var(--text-secondary)]">
                    Signed in as{' '}
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {session.role}
                    </span>
                    {session.simulated_only ? ' (Simulated only)' : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onSignOut();
                    }}
                    className="min-h-[44px] w-full px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[14px] font-medium text-[var(--text-primary)] cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onTryDemo();
                    }}
                    className="min-h-[44px] w-full px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] text-white text-[14px] font-medium cursor-pointer"
                  >
                    Try the demo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth();
                    }}
                    className="min-h-[44px] w-full px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[14px] font-medium text-[var(--text-primary)] cursor-pointer"
                  >
                    Operator / Admin sign-in
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 mx-auto w-full max-w-[1200px] px-4 sm:px-6 py-8">
        {children}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 sm:px-6 py-5 text-[13px] text-[var(--text-muted)]">
          <span>
            OpsPilot — AI proposes. Policy checks. Humans approve. Everything is logged.
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => go('architecture')}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              Role sign-in
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
