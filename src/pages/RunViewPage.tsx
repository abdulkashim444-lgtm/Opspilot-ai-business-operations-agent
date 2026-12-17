import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonRows,
} from '../components/StateFeedback';
import { RunStatusLabel } from '../components/StatusBadge';
import {
  api,
  ApiError,
  formatDuration,
  formatShortTime,
  formatTimestamp,
} from '../lib/api';
import type {
  AuthSession,
  PageRoute,
  RunRecord,
} from '../types/opspilot';

interface RunViewPageProps {
  session: AuthSession | null;
  runId: string | null;
  runs: RunRecord[];
  onSelectRun: (runId: string) => void;
  onRefreshState: () => Promise<void>;
  onOpenAuth: () => void;
  onTryDemo: () => void;
  onNavigate: (page: PageRoute) => void;
  onUnauthorized: () => void;
}

export function RunViewPage({
  session,
  runId,
  runs,
  onSelectRun,
  onRefreshState,
  onOpenAuth,
  onTryDemo,
  onNavigate,
  onUnauthorized,
}: RunViewPageProps) {
  const effectiveId = runId ?? runs[0]?.id ?? null;

  const [detail, setDetail] = useState<RunRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'approve' | 'reject' | null>(null);

  const summaryRun = runs.find((r) => r.id === effectiveId) ?? null;
  const run = detail && detail.id === effectiveId ? detail : summaryRun;

  async function loadDetail(targetId: string) {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRun(targetId, session.token, onUnauthorized);
      setDetail(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to load run details.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setConfirmMode(null);
    setActionMsg(null);
    if (session && effectiveId) {
      loadDetail(effectiveId);
    } else {
      setDetail(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveId, session?.token]);

  // Keep detail synced while run is active
  useEffect(() => {
    if (!session || !effectiveId) return;
    if (run?.status === 'running' || run?.status === 'executing') {
      const t = setTimeout(() => {
        loadDetail(effectiveId);
      }, 1500);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.status, run?.logs?.length, effectiveId, session?.token]);

  if (!session) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Run Inspector
          </h1>
          <p className="text-[15px] text-[var(--text-secondary)]">
            Sign in to inspect source records, AI tool calls, policy checks, and approve or reject proposed actions.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onTryDemo}
              className="min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-medium cursor-pointer"
            >
              Try the demo
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-[14px] font-medium cursor-pointer"
            >
              Role sign-in
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!effectiveId || (!run && !loading)) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </button>
        <EmptyState
          title="No run selected"
          description="Execute a workflow from the Workflows page or select a run from the Dashboard to inspect its records and proposal."
          action={
            <button
              type="button"
              onClick={() => onNavigate('workflows')}
              className="min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] text-white text-[13px] font-medium cursor-pointer"
            >
              Go to Workflows
            </button>
          }
        />
      </div>
    );
  }

  if (!run && loading) {
    return <SkeletonRows rows={5} />;
  }

  if (!run) return null;

  const canApproveRole = session.can.includes('approve');
  const canRunRole = session.can.includes('run');
  const demoMismatch = session.role === 'demo' && !run.demo;
  const canDecideNow =
    run.status === 'awaiting_approval' && canApproveRole && !demoMismatch;
  const canRetryNow =
    run.status === 'failed' && canRunRole && !demoMismatch;

  let approvalBlockReason: string | null = null;
  if (run.status !== 'awaiting_approval') {
    approvalBlockReason = `Approval controls are closed because this run is currently "${run.status.replace('_', ' ')}".`;
  } else if (!canApproveRole) {
    approvalBlockReason = `Your role (${session.role}) does not include the "approve" permission.`;
  } else if (demoMismatch) {
    approvalBlockReason =
      'Demo sessions can only approve or reject runs started in demo mode.';
  }

  async function handleDecision(approve: boolean) {
    if (!session || !run) return;
    setSubmitting(true);
    setError(null);
    setActionMsg(null);
    try {
      const updated = await api.decideRun(
        run.id,
        approve,
        session.token,
        onUnauthorized
      );
      setDetail(updated);
      setConfirmMode(null);
      setActionMsg(
        approve
          ? 'Proposal approved. Execution started with bounded retry protection.'
          : 'Proposal rejected. No external action was taken.'
      );
      await onRefreshState();
      await loadDetail(run.id);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Decision request failed.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetry() {
    if (!session || !run) return;
    setSubmitting(true);
    setError(null);
    setActionMsg(null);
    try {
      const updated = await api.retryRun(run.id, session.token, onUnauthorized);
      setActionMsg(
        run.proposal
          ? 'Retry queued back into awaiting_approval so a human must re-approve before execution.'
          : `Started fresh retry run ${updated.id}.`
      );
      onSelectRun(updated.id);
      await onRefreshState();
      await loadDetail(updated.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Retry failed.');
    } finally {
      setSubmitting(false);
    }
  }

  // Timeline derivation from real run fields
  const hasRead = (run.tool_calls ?? []).some((t) => t.name === 'read_records') ||
    (run.source_records?.length ?? 0) > 0;
  const hasProposal = Boolean(run.proposal);
  const isDecided =
    run.status === 'executing' ||
    run.status === 'completed' ||
    run.status === 'rejected' ||
    (run.status === 'failed' && Boolean(run.approved_by));

  const timelineSteps = [
    {
      label: 'Trigger',
      state: 'done' as const,
      detail: `Started by ${run.started_by ?? 'operator'} at ${formatShortTime(run.started)}`,
    },
    {
      label: 'Read records',
      state: hasRead
        ? ('done' as const)
        : run.status === 'running'
        ? ('active' as const)
        : ('pending' as const),
      detail: hasRead
        ? `${run.source_records?.length ?? 0} source record(s) inspected [SIMULATED]`
        : 'Waiting for read_records tool call',
    },
    {
      label: 'Policy & proposal',
      state: hasProposal
        ? ('done' as const)
        : run.status === 'completed' && !run.proposal
        ? ('done' as const)
        : run.status === 'failed' && !hasProposal
        ? ('error' as const)
        : run.status === 'running'
        ? ('active' as const)
        : ('pending' as const),
      detail: hasProposal
        ? `Proposed ${run.proposal?.type} → ${run.proposal?.recipient}`
        : run.status === 'completed'
        ? 'AI chose no_action'
        : 'Validating proposal & recipient allowlist',
    },
    {
      label: 'Human approval',
      state:
        run.status === 'awaiting_approval'
          ? ('active' as const)
          : run.status === 'rejected'
          ? ('error' as const)
          : isDecided
          ? ('done' as const)
          : ('pending' as const),
      detail:
        run.status === 'awaiting_approval'
          ? 'Paused — requires explicit human decision'
          : run.approved_by
          ? `${run.status === 'rejected' ? 'Rejected' : 'Approved'} by ${run.approved_by}`
          : 'Waiting for proposal',
    },
    {
      label: 'Execution & audit',
      state:
        run.status === 'completed'
          ? ('done' as const)
          : run.status === 'executing'
          ? ('active' as const)
          : run.status === 'failed'
          ? ('error' as const)
          : ('pending' as const),
      detail:
        run.status === 'completed'
          ? run.outbox?.live
            ? 'Delivered to Slack (LIVE)'
            : run.proposal
            ? 'Recorded in sandbox outbox (SIMULATED)'
            : 'Completed with no action'
          : run.status === 'executing'
          ? `Executing (retries so far: ${run.retries})`
          : run.status === 'failed'
          ? `Failed after ${run.retries} retry(s)`
          : 'Not yet executed',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Top Bar + Run Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Dashboard
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
              {run.workflow}
            </h1>
            <RunStatusLabel status={run.status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[12px] text-[var(--text-muted)]">
            <span>Run {run.id}</span>
            <span aria-hidden="true">·</span>
            <span>Started {formatTimestamp(run.started)}</span>
            <span aria-hidden="true">·</span>
            <span>Duration {formatDuration(run.started, run.finished)}</span>
            {run.ai_mode && (
              <>
                <span aria-hidden="true">·</span>
                <span>AI: {run.ai_mode}</span>
              </>
            )}
            {run.demo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--status-warning)]">SIMULATED DEMO</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {runs.length > 1 && (
            <label className="sr-only" htmlFor="run-switcher">
              Switch run
            </label>
          )}
          {runs.length > 1 && (
            <select
              id="run-switcher"
              value={run.id}
              onChange={(e) => onSelectRun(e.target.value)}
              className="min-h-[40px] max-w-[240px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] text-[var(--text-primary)]"
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id} — {r.workflow} ({r.status.replace('_', ' ')})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => loadDetail(run.id)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => loadDetail(run.id)} />}

      {actionMsg && (
        <div
          role="status"
          className="rounded-[var(--radius-lg)] border border-[var(--status-success)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[14px] text-[var(--text-primary)] flex items-center gap-2.5"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-success)]"
            aria-hidden="true"
          />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Chronological Execution Timeline */}
      <section aria-labelledby="timeline-heading" className="space-y-3">
        <h2
          id="timeline-heading"
          className="text-[16px] font-semibold text-[var(--text-primary)]"
        >
          Execution timeline
        </h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {timelineSteps.map((step, index) => {
            const borderCls =
              step.state === 'active'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]/40'
                : step.state === 'error'
                ? 'border-[var(--status-danger)]/50 bg-[var(--bg-surface)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]';
            const stateColor =
              step.state === 'done'
                ? 'text-[var(--status-success)]'
                : step.state === 'active'
                ? 'text-[var(--accent-text)]'
                : step.state === 'error'
                ? 'text-[var(--status-danger)]'
                : 'text-[var(--text-muted)]';

            return (
              <li
                key={step.label}
                className={`rounded-[var(--radius-lg)] border p-3.5 state-transition ${borderCls}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    0{index + 1}
                  </span>
                  <span className={`text-[12px] font-medium capitalize ${stateColor}`}>
                    {step.state}
                  </span>
                </div>
                <div className="mt-1.5 text-[14px] font-semibold text-[var(--text-primary)]">
                  {step.label}
                </div>
                <div className="mt-1 text-[12px] leading-[1.45] text-[var(--text-secondary)]">
                  {step.detail}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Centrepiece: Source Records vs AI Reasoning & Proposed Action */}
      <section
        aria-label="Source records and proposed action comparison"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch"
      >
        {/* Left: Source Records Inspected */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Database
                className="h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Source records inspected
              </h2>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
              {run.source ?? 'record'} [SIMULATED]
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-3">
            {run.source_records && run.source_records.length > 0 ? (
              run.source_records.map((rec, idx) => {
                const emailVal =
                  typeof rec.email === 'string' ? rec.email : undefined;
                const matched =
                  emailVal && run.proposal?.recipient === emailVal;
                return (
                  <div
                    key={idx}
                    className={`rounded-[var(--radius-md)] border p-3.5 ${
                      matched
                        ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]/30'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
                        {String(rec.id ?? `Record ${idx + 1}`)}
                      </span>
                      {matched && (
                        <span className="text-[12px] font-medium text-[var(--accent-text)]">
                          Matched proposal recipient
                        </span>
                      )}
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                      {Object.entries(rec).map(([k, v]) => (
                        <div key={k} className="min-w-0">
                          <dt className="inline text-[var(--text-muted)]">
                            {k}:{' '}
                          </dt>
                          <dd className="inline font-mono-tabular text-[var(--text-primary)] break-words">
                            {String(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })
            ) : (
              <p className="text-[14px] text-[var(--text-secondary)]">
                {run.status === 'running'
                  ? 'Waiting for the agent to call read_records...'
                  : 'No source record snapshot stored for this run.'}
              </p>
            )}
          </div>
        </div>

        {/* Right: AI Reasoning Summary & Proposed Action + Decision Gate */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Proposed action & decision summary
              </h2>
              {run.proposal && (
                <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                  {run.proposal.type === 'send_email'
                    ? 'Email [SIMULATED]'
                    : 'Slack'}
                </span>
              )}
            </div>

            <div>
              <div className="text-[12px] font-medium text-[var(--text-muted)]">
                Reasoning summary
              </div>
              <p className="mt-1 text-[14px] leading-[1.6] text-[var(--text-primary)]">
                {run.reasoning ||
                  (run.status === 'running'
                    ? 'Agent is inspecting records and drafting a proposal...'
                    : 'No reasoning recorded.')}
              </p>
            </div>

            {run.proposal ? (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[13px]">
                  <div>
                    <span className="text-[var(--text-muted)]">Recipient: </span>
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)] break-all">
                      {run.proposal.recipient}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Action: </span>
                    <span className="font-mono-tabular text-[var(--text-primary)]">
                      {run.proposal.type}
                    </span>
                  </div>
                </div>
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {run.proposal.subject}
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[13px] leading-[1.6] text-[var(--text-secondary)] border-t border-[var(--border-hairline)] pt-2.5">
                  {run.proposal.body}
                </pre>
              </div>
            ) : (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-[13px] text-[var(--text-secondary)]">
                {run.status === 'completed'
                  ? 'Agent selected no_action. No external message was proposed.'
                  : 'Proposal not generated.'}
              </div>
            )}
          </div>

          {/* Human Approval / Retry Controls */}
          <div className="border-t border-[var(--border-hairline)] pt-4 space-y-3">
            {canDecideNow && confirmMode === null && (
              <div
                className="flex flex-col sm:flex-row gap-3"
                data-tour="run-approval-controls"
              >
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmMode('approve')}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[15px] font-semibold state-transition cursor-pointer disabled:opacity-60"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Approve & Execute</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmMode('reject')}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-[var(--radius-md)] border border-[var(--status-danger)]/60 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--status-danger)] text-[15px] font-semibold state-transition cursor-pointer disabled:opacity-60"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Reject</span>
                </button>
              </div>
            )}

            {canDecideNow && confirmMode !== null && (
              <div
                role="region"
                aria-label="Confirm human decision"
                className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4 space-y-3"
              >
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  {confirmMode === 'approve'
                    ? `Confirm approving ${run.proposal?.type} to ${run.proposal?.recipient}?`
                    : 'Confirm rejecting this proposal? The run will terminate with no execution.'}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision(confirmMode === 'approve')}
                    className={`min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] text-white text-[13px] font-medium cursor-pointer disabled:opacity-60 ${
                      confirmMode === 'approve'
                        ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
                        : 'bg-[var(--status-danger)]'
                    }`}
                  >
                    {submitting
                      ? 'Submitting...'
                      : confirmMode === 'approve'
                      ? 'Confirm Approve & Execute'
                      : 'Confirm Reject'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmMode(null)}
                    className="min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-[13px] font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {canRetryNow && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {run.proposal
                    ? 'Retrying returns this run to awaiting approval before delivery.'
                    : 'Retrying starts a fresh execution of the workflow.'}
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleRetry}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Retrying...' : 'Retry failed run'}</span>
                </button>
              </div>
            )}

            {!canDecideNow && !canRetryNow && approvalBlockReason && (
              <p className="text-[13px] text-[var(--text-muted)]">
                {approvalBlockReason}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* AI Tool Calls & Policy Validation */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              AI tool calls
            </h2>
          </div>
          {run.tool_calls && run.tool_calls.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {run.tool_calls.map((tc, i) => (
                <li key={i} className="py-2.5 text-[13px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {tc.name}
                    </span>
                    <span
                      className={`font-mono-tabular text-[12px] ${
                        tc.status === 'ok'
                          ? 'text-[var(--status-success)]'
                          : 'text-[var(--status-danger)]'
                      }`}
                    >
                      {tc.status} · {formatShortTime(tc.t)}
                    </span>
                  </div>
                  <div className="text-[var(--text-secondary)]">{tc.summary}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[var(--text-secondary)]">
              Tool calls are recorded in the audit log below as the agent runs.
            </p>
          )}
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="h-4 w-4 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Policy validation checks
            </h2>
          </div>
          {run.policy_checks && run.policy_checks.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {run.policy_checks.map((pc, i) => (
                <li
                  key={i}
                  className="py-2.5 flex items-start gap-2.5 text-[13px]"
                >
                  {pc.passed ? (
                    <CheckCircle2
                      className="h-4 w-4 mt-0.5 shrink-0 text-[var(--status-success)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="h-4 w-4 mt-0.5 shrink-0 text-[var(--status-danger)]"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <div className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {pc.rule} — {pc.passed ? 'PASSED' : 'BLOCKED'}
                    </div>
                    <div className="text-[var(--text-secondary)]">{pc.detail}</div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[var(--text-secondary)]">
              No policy checks recorded yet for this run.
            </p>
          )}
        </div>
      </section>

      {/* Retry History & Full Audit Log */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Retry & delivery history
            </h2>
            <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
              Total retries: {run.retries}
            </span>
          </div>

          {run.retry_history && run.retry_history.length > 0 ? (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {run.retry_history.map((rh, i) => (
                <li key={i} className="py-2.5 flex items-start gap-2.5 text-[13px]">
                  {rh.status === 'succeeded' ? (
                    <CheckCircle2
                      className="h-4 w-4 mt-0.5 shrink-0 text-[var(--status-success)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="h-4 w-4 mt-0.5 shrink-0 text-[var(--status-warning)]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      Attempt {rh.attempt}/3 · {rh.status} · {formatShortTime(rh.t)}
                    </div>
                    <div className="text-[var(--text-secondary)] break-words">
                      {rh.detail}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[var(--text-secondary)]">
              No delivery attempts yet. When approved, attempt 1/3 intentionally simulates a transient failure if <code className="font-mono-tabular">SIMULATE_FAILURES=1</code>, then retries with backoff.
            </p>
          )}
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
            Audit log
          </h2>
          {run.logs.length === 0 ? (
            <p className="text-[13px] text-[var(--text-secondary)]">
              No log events persisted.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-hairline)]">
              {run.logs.map((entry, idx) => {
                const lvlColor =
                  entry.level === 'error'
                    ? 'text-[var(--status-danger)]'
                    : entry.level === 'warning'
                    ? 'text-[var(--status-warning)]'
                    : 'text-[var(--text-muted)]';
                return (
                  <div key={idx} className="py-2 text-[12px] flex gap-3">
                    <span className="font-mono-tabular text-[var(--text-muted)] shrink-0">
                      {formatShortTime(entry.t)}
                    </span>
                    <span className={`font-mono-tabular uppercase shrink-0 ${lvlColor}`}>
                      [{entry.level}]
                    </span>
                    <span className="text-[var(--text-primary)] break-words">
                      {entry.message}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
