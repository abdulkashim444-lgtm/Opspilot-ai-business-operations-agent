import { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { AuthSession, RoleName } from '../types/opspilot';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession, startTour?: boolean) => void;
}

const STANDARD_ROLES: { value: Exclude<RoleName, 'demo'>; summary: string }[] = [
  { value: 'admin', summary: 'Full access: view, run, approve, manage workflows' },
  { value: 'approver', summary: 'View runs and approve or reject proposals' },
  { value: 'operator', summary: 'View runs, start executions, and retry failures' },
  { value: 'viewer', summary: 'Read-only access to state, proposals, and logs' },
];

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [username, setUsername] = useState<Exclude<RoleName, 'demo'>>('admin');
  const [password, setPassword] = useState('');
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [loadingRole, setLoadingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleDemoLogin(withTour: boolean) {
    setError(null);
    setLoadingDemo(true);
    try {
      const session = await api.demoLogin();
      onAuthenticated(session, withTour);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not start demo session.'
      );
    } finally {
      setLoadingDemo(false);
    }
  }

  async function handleRoleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) {
      setError('Enter the configured role password.');
      return;
    }
    setError(null);
    setLoadingRole(true);
    try {
      const session = await api.login(username, password);
      setPassword('');
      onAuthenticated(session, false);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Sign-in failed.'
      );
    } finally {
      setLoadingRole(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="auth-modal-title"
              className="text-[20px] font-semibold tracking-tight"
            >
              Sign in to OpsPilot
            </h2>
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
              Enter the isolated demo sandbox or sign in with a configured role password.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-[var(--radius-md)] border border-[var(--status-danger)]/40 bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[13px] text-[var(--status-danger)]"
          >
            {error}
          </div>
        )}

        {/* Scoped Demo Access */}
        <section className="mt-5 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Restricted Demo Access</span>
          </div>
          <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
            No password or API key required. Demo sessions can only run and approve{' '}
            <span className="font-mono-tabular font-medium">SIMULATED</span>{' '}
            workflows (rate-limited to 5 runs per 10 minutes) and cannot modify workflows or call live Slack webhooks.
          </p>
          <div className="mt-3.5 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={loadingDemo || loadingRole}
              onClick={() => handleDemoLogin(true)}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium state-transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {loadingDemo ? 'Starting demo...' : 'Start 60s guided demo'}
            </button>
            <button
              type="button"
              disabled={loadingDemo || loadingRole}
              onClick={() => handleDemoLogin(false)}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--text-muted)] text-[13px] font-medium state-transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              Enter demo without tour
            </button>
          </div>
        </section>

        {/* Standard Role Login */}
        <form onSubmit={handleRoleLogin} className="mt-6 space-y-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)]">
            <KeyRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <span>Operator & Admin Sign-In</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="login-role"
                className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Role
              </label>
              <select
                id="login-role"
                value={username}
                onChange={(e) =>
                  setUsername(e.target.value as Exclude<RoleName, 'demo'>)
                }
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
              >
                {STANDARD_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.value}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Configured env password"
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
              />
            </div>
          </div>

          <p className="text-[12px] text-[var(--text-muted)]">
            {STANDARD_ROLES.find((r) => r.value === username)?.summary}. Roles without a server password env var are disabled.
          </p>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loadingRole || loadingDemo}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--text-muted)] text-[13px] font-medium text-[var(--text-primary)] state-transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {loadingRole ? 'Signing in...' : `Sign in as ${username}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
