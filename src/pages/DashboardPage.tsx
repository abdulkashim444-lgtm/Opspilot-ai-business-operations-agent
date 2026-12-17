import { useMemo, useState } from 'react';
import { ArrowRight, Play, RefreshCw } from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonRows,
} from '../components/StateFeedback';
import {
  IntegrationModeText,
  RunStatusLabel,
} from '../components/StatusBadge';
import { formatTimestamp } from '../lib/api';
import type {
  AppStateResponse,
  AuthSession,
  PageRoute,
  RunRecord,
} from '../types/opspilot';

interface DashboardPageProps {
  session: AuthSession | null;
  state: AppStateResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onOpenAuth: () => void;
  onTryDemo: () => void;
  onSelectRun: (runId: string) => void;
  onNavigate: (page: PageRoute) => void;
}

type RunFilter = 'all' | 'awaiting_approval' | 'completed' | 'failed_rejected';

interface TimeBucket {
  label: string;
  completed: number;
  pending: number;
  failedOrRejected: number;
}

function buildTimeBuckets(runs: RunRecord[]): TimeBucket[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) => a.started - b.started);
  const spanSeconds = sorted[sorted.length - 1].started - sorted[0].started;
  const groupByHour = spanSeconds <= 86400 * 2;

  const map = new Map<string, TimeBucket>();
  for (const run of sorted) {
    const d = new Date(run.started * 1000);
    const key = groupByHour
      ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:00`
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { label: key, completed: 0, pending: 0, failedOrRejected: 0 };
      map.set(key, bucket);
    }
    if (run.status === 'completed') bucket.completed += 1;
    else if (run.status === 'failed' || run.status === 'rejected')
      bucket.failedOrRejected += 1;
    else bucket.pending += 1;
  }
  return Array.from(map.values()).slice(-10);
}

export function DashboardPage({
  session,
  state,
  loading,
  error,
  onRefresh,
  onOpenAuth,
  onTryDemo,
  onSelectRun,
  onNavigate,
}: DashboardPageProps) {
  const [filter, setFilter] = useState<RunFilter>('all');

  const runs = state?.runs ?? [];
  const pendingQueue = useMemo(
    () => runs.filter((r) => r.status === 'awaiting_approval'),
    [runs]
  );

  const filteredRuns = useMemo(() => {
    if (filter === 'all') return runs;
    if (filter === 'awaiting_approval') {
      return runs.filter((r) => r.status === 'awaiting_approval');
    }
    if (filter === 'completed') {
      return runs.filter((r) => r.status === 'completed');
    }
    return runs.filter((r) => r.status === 'failed' || r.status === 'rejected');
  }, [runs, filter]);

  const buckets = useMemo(() => buildTimeBuckets(runs), [runs]);
  const maxBucketTotal = Math.max(
    1,
    ...buckets.map((b) => b.completed + b.pending + b.failedOrRejected)
  );

  if (!session) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Operations Dashboard
          </h1>
          <p className="text-[15px] text-[var(--text-secondary)]">
            Sign in to view persisted workflow runs, pending approvals, and real operational metrics from <code className="font-mono-tabular text-[13px]">/api/state</code>.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={onTryDemo}
              className="min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-medium state-transition cursor-pointer whitespace-nowrap"
            >
              Try the demo
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] text-[14px] font-medium state-transition cursor-pointer whitespace-nowrap"
            >
              Operator / Admin sign-in
            </button>
          </div>
        </div>
      </div>
    );
  }

  const metrics = state?.metrics;
  const kpiCards = metrics
    ? [
        {
          label: 'Total runs',
          value: String(metrics['total runs']),
          note: 'Persisted in SQLite',
        },
        {
          label: 'Awaiting approval',
          value: String(metrics['awaiting approval']),
          note: 'Paused at human gate',
        },
        {
          label: 'Completed',
          value: String(metrics.completed),
          note: `Failed: ${metrics.failed} · Rejected: ${metrics.rejected}`,
        },
        {
          label: 'Success rate',
          value: metrics['success rate'],
          note: 'completed / (completed + failed)',
        },
        {
          label: 'Retries',
          value: String(metrics.retries),
          note: 'Bounded transient retries',
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
            Operations Dashboard
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--text-secondary)]">
            <span>
              Role:{' '}
              <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                {session.role}
              </span>
            </span>
            {state?.demo_quota && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Demo quota: {state.demo_quota.used}/{state.demo_quota.limit} runs per{' '}
                  {Math.round(state.demo_quota.window_seconds / 60)}m
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] state-transition cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('workflows')}
            data-tour="dash-run-workflow"
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium state-transition cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run a workflow</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={onRefresh} />}

      {/* Integration Status Bar */}
      {state?.integrations && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
          <span className="text-[13px] font-medium text-[var(--text-muted)]">
            Active integrations
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {Object.entries(state.integrations).map(([k, v]) => (
              <IntegrationModeText key={k} name={k} mode={v} />
            ))}
          </div>
        </div>
      )}

      {/* Real Metrics Grid */}
      {loading && !state ? (
        <SkeletonRows rows={3} />
      ) : (
        kpiCards.length > 0 && (
          <section aria-label="Operational metrics">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {kpiCards.map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="text-[13px] text-[var(--text-secondary)]">
                    {kpi.label}
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
                    {kpi.value}
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--text-muted)]">
                    {kpi.note}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )
      )}

      {/* Pending Approvals Queue */}
      <section aria-labelledby="pending-queue-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="pending-queue-heading"
            className="text-[18px] font-semibold text-[var(--text-primary)]"
          >
            Pending approvals queue
          </h2>
          <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
            {pendingQueue.length} waiting
          </span>
        </div>

        {pendingQueue.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-5 text-[14px] text-[var(--text-secondary)]">
            No runs are currently waiting for human approval. Start a workflow to generate a proposal.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            {pendingQueue.map((run) => (
              <div
                key={run.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {run.workflow}
                    </span>
                    <RunStatusLabel status={run.status} />
                  </div>
                  <div className="text-[13px] text-[var(--text-secondary)] truncate">
                    {run.proposal
                      ? `${run.proposal.type} → ${run.proposal.recipient} · "${run.proposal.subject}"`
                      : 'Proposal pending inspection'}
                  </div>
                  <div className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    Run {run.id} · {formatTimestamp(run.started)}
                    {run.demo ? ' · SIMULATED DEMO' : ''}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectRun(run.id)}
                  data-tour="dash-inspect-pending"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium state-transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Inspect & decide</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Runs Over Time Chart (from real persisted run timestamps) */}
      <section aria-labelledby="runs-chart-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="runs-chart-heading"
            className="text-[18px] font-semibold text-[var(--text-primary)]"
          >
            Runs over time
          </h2>
          <div className="flex flex-wrap items-center gap-4 text-[12px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--status-success)]"
                aria-hidden="true"
              />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--status-warning)]"
                aria-hidden="true"
              />
              Active / Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[var(--status-danger)]"
                aria-hidden="true"
              />
              Failed / Rejected
            </span>
          </div>
        </div>

        {buckets.length === 0 ? (
          <EmptyState
            title="No runs recorded yet"
            description="Run a seeded workflow to populate real execution history, approval decisions, and retry metrics."
            action={
              <button
                type="button"
                onClick={() => onNavigate('workflows')}
                className="min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium cursor-pointer"
              >
                Run a workflow
              </button>
            }
          />
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-3 items-end min-h-[148px]">
              {buckets.map((b) => {
                const total = b.completed + b.pending + b.failedOrRejected;
                const heightPct = Math.max(10, Math.round((total / maxBucketTotal) * 100));
                return (
                  <div key={b.label} className="flex flex-col items-center gap-2">
                    <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                      {total}
                    </span>
                    <div className="w-full max-w-[36px] h-24 flex flex-col justify-end rounded-[var(--radius-sm)] bg-[var(--bg-subtle)] overflow-hidden p-0.5">
                      <div
                        className="w-full flex flex-col justify-end gap-0.5"
                        style={{ height: `${heightPct}%` }}
                      >
                        {b.failedOrRejected > 0 && (
                          <div
                            title={`${b.failedOrRejected} failed/rejected`}
                            className="w-full rounded-[2px] bg-[var(--status-danger)]"
                            style={{
                              flexGrow: b.failedOrRejected,
                              minHeight: '4px',
                            }}
                          />
                        )}
                        {b.pending > 0 && (
                          <div
                            title={`${b.pending} active/pending`}
                            className="w-full rounded-[2px] bg-[var(--status-warning)]"
                            style={{ flexGrow: b.pending, minHeight: '4px' }}
                          />
                        )}
                        {b.completed > 0 && (
                          <div
                            title={`${b.completed} completed`}
                            className="w-full rounded-[2px] bg-[var(--status-success)]"
                            style={{ flexGrow: b.completed, minHeight: '4px' }}
                          />
                        )}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] text-center leading-tight">
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Recent Runs Table */}
      <section aria-labelledby="recent-runs-heading" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2
            id="recent-runs-heading"
            className="text-[18px] font-semibold text-[var(--text-primary)]"
          >
            Recent runs
          </h2>

          {/* Interactive Filter Tabs */}
          <div
            role="group"
            aria-label="Filter runs by status"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)]"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'awaiting_approval', label: 'Awaiting approval' },
                { id: 'completed', label: 'Completed' },
                { id: 'failed_rejected', label: 'Failed / Rejected' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 min-h-[32px] rounded-[var(--radius-sm)] text-[12px] font-medium state-transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <EmptyState
            title="No matching runs"
            description={
              runs.length === 0
                ? 'Execute a workflow to inspect its AI proposal, approval gate, and audit log.'
                : 'No runs match the selected filter.'
            }
            action={
              runs.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('workflows')}
                  className="min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium cursor-pointer"
                >
                  Open Workflows
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  Show all runs
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--text-secondary)]">
                  <th className="px-4 py-3">Run / Workflow</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3 text-right">Retries</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[13px]">
                {filteredRuns.map((run) => (
                  <tr
                    key={run.id}
                    className="hover:bg-[var(--bg-subtle)]/60 state-transition"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--text-primary)]">
                        {run.workflow}
                      </div>
                      <div className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                        {run.id}
                        {run.demo ? ' · demo' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RunStatusLabel status={run.status} />
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] max-w-[220px] truncate">
                      {run.proposal?.recipient ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-[var(--text-primary)]">
                      {run.retries}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[12px] text-[var(--text-secondary)] whitespace-nowrap">
                      {formatTimestamp(run.started)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectRun(run.id)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
