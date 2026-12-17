import { useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  EmptyState,
  ErrorBanner,
  SkeletonRows,
} from '../components/StateFeedback';
import { api, ApiError } from '../lib/api';
import type {
  AppStateResponse,
  AuthSession,
  Workflow,
  WorkflowAction,
  WorkflowPayload,
  WorkflowSource,
} from '../types/opspilot';

interface WorkflowsPageProps {
  session: AuthSession | null;
  state: AppStateResponse | null;
  loading: boolean;
  onRefreshState: () => Promise<void>;
  onRunStarted: (runId: string) => void;
  onOpenAuth: () => void;
  onTryDemo: () => void;
  onUnauthorized: () => void;
}

const TEMPLATES: { label: string; payload: WorkflowPayload }[] = [
  {
    label: 'Billing reminder',
    payload: {
      name: 'Overdue invoice reminder',
      instructions:
        'Draft a polite reminder for the most overdue invoice without inventing late fees.',
      source: 'billing',
      action: 'send_email',
      every_minutes: 0,
      enabled: true,
    },
  },
  {
    label: 'CRM follow-up',
    payload: {
      name: 'Follow up a stale lead',
      instructions:
        'Draft a short follow-up for a lead not contacted in 7+ days.',
      source: 'crm',
      action: 'send_email',
      every_minutes: 0,
      enabled: true,
    },
  },
  {
    label: 'Helpdesk reply',
    payload: {
      name: 'Reply to a support ticket',
      instructions:
        'Draft a reply to the open ticket. Say the charge will be investigated.',
      source: 'helpdesk',
      action: 'send_email',
      every_minutes: 0,
      enabled: true,
    },
  },
  {
    label: 'Slack billing digest',
    payload: {
      name: 'Daily billing digest to Slack',
      instructions:
        'Summarize overdue billing invoices for the operations channel.',
      source: 'billing',
      action: 'post_message',
      every_minutes: 60,
      enabled: true,
    },
  },
];

const INITIAL_FORM: WorkflowPayload = {
  name: '',
  instructions: '',
  source: 'crm',
  action: 'send_email',
  every_minutes: 0,
  enabled: true,
};

interface FieldErrors {
  name?: string;
  instructions?: string;
  every_minutes?: string;
}

function validateForm(form: WorkflowPayload): FieldErrors {
  const errs: FieldErrors = {};
  const trimmedName = form.name.trim();
  const trimmedInstructions = form.instructions.trim();
  if (trimmedName.length < 3 || trimmedName.length > 80) {
    errs.name = 'Name must be between 3 and 80 characters.';
  }
  if (trimmedInstructions.length < 10 || trimmedInstructions.length > 1000) {
    errs.instructions = 'Instructions must be between 10 and 1000 characters.';
  }
  if (
    Number.isNaN(form.every_minutes) ||
    !Number.isInteger(form.every_minutes) ||
    form.every_minutes < 0 ||
    form.every_minutes > 10080
  ) {
    errs.every_minutes = 'Interval must be a whole number from 0 to 10080 minutes.';
  }
  return errs;
}

export function WorkflowsPage({
  session,
  state,
  loading,
  onRefreshState,
  onRunStarted,
  onOpenAuth,
  onTryDemo,
  onUnauthorized,
}: WorkflowsPageProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkflowPayload>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!session) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Workflows
          </h1>
          <p className="text-[15px] text-[var(--text-secondary)]">
            Sign in to execute simulated workflows or manage workflow definitions.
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

  const workflows = state?.workflows ?? [];
  const slackMode = state?.integrations?.slack ?? 'SIMULATED';
  const canRun = session.can.includes('run');
  const canManage = session.can.includes('manage');

  async function handleExecute(wf: Workflow) {
    if (!session) return;
    setBusyId(wf.id);
    setError(null);
    setSuccess(null);
    try {
      const run = await api.runWorkflow(wf.id, session.token, onUnauthorized);
      await onRefreshState();
      onRunStarted(run.id);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to start workflow run.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(wid: string) {
    if (!session) return;
    setBusyId(wid);
    setError(null);
    setSuccess(null);
    try {
      await api.deleteWorkflow(wid, session.token, onUnauthorized);
      if (editingId === wid) {
        setEditingId(null);
        setForm(INITIAL_FORM);
      }
      setConfirmDeleteId(null);
      setSuccess('Workflow deleted.');
      await onRefreshState();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete workflow.'
      );
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(wf: Workflow) {
    setEditingId(wf.id);
    setForm({
      name: wf.name,
      instructions: wf.instructions,
      source: wf.source,
      action: wf.action,
      every_minutes: wf.every_minutes,
      enabled: wf.enabled,
    });
    setFieldErrors({});
    setError(null);
    setSuccess(null);
  }

  function applyTemplate(payload: WorkflowPayload) {
    setEditingId(null);
    setForm(payload);
    setFieldErrors({});
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    const errs = validateForm(form);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setError(null);
    setSuccess(null);
    const cleaned: WorkflowPayload = {
      ...form,
      name: form.name.trim(),
      instructions: form.instructions.trim(),
    };

    try {
      if (editingId) {
        await api.updateWorkflow(
          editingId,
          cleaned,
          session.token,
          onUnauthorized
        );
        setSuccess(`Updated "${cleaned.name}".`);
      } else {
        await api.createWorkflow(cleaned, session.token, onUnauthorized);
        setSuccess(`Created "${cleaned.name}".`);
      }
      setEditingId(null);
      setForm(INITIAL_FORM);
      await onRefreshState();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not save workflow.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
            Workflows
          </h1>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            Seeded operational templates and custom agent instructions. Every execution pauses at human approval.
          </p>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
          Role: {session.role} ({session.can.join(', ')})
        </span>
      </div>

      {error && (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-[var(--status-success)]/40 bg-[var(--bg-surface)] px-4 py-3 text-[14px] text-[var(--text-primary)]"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-success)]"
            aria-hidden="true"
          />
          <span>{success}</span>
        </div>
      )}

      {/* Role Permissions Notice */}
      {!canManage && (
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-[13px] text-[var(--text-secondary)] flex items-start gap-2.5">
          <ShieldAlert
            className="h-4 w-4 mt-0.5 shrink-0 text-[var(--status-warning)]"
            aria-hidden="true"
          />
          <span>
            {session.role === 'demo'
              ? 'Demo sessions can execute simulated workflows, but creating, editing, deleting, and LIVE Slack runs are blocked by the server (HTTP 403).'
              : `Your role (${session.role}) cannot create, edit, or delete workflows. Switch to admin to manage workflow definitions.`}
          </span>
        </div>
      )}

      {/* Workflow Cards */}
      {loading && workflows.length === 0 ? (
        <SkeletonRows rows={3} />
      ) : workflows.length === 0 ? (
        <EmptyState
          title="No workflows configured"
          description="Create a workflow below or restart the backend to seed the default operational templates."
        />
      ) : (
        <section aria-label="Configured workflows" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workflows.map((wf, index) => {
            const demoBlockedLiveSlack =
              session.role === 'demo' &&
              wf.action === 'post_message' &&
              slackMode === 'LIVE';
            const execDisabled =
              !wf.enabled || !canRun || demoBlockedLiveSlack || busyId === wf.id;

            let execDisabledReason: string | null = null;
            if (!wf.enabled) execDisabledReason = 'Disabled workflow';
            else if (!canRun)
              execDisabledReason = `Role ${session.role} cannot run`;
            else if (demoBlockedLiveSlack)
              execDisabledReason = 'Demo blocked on LIVE Slack';

            const actionLabel =
              wf.action === 'send_email'
                ? 'Email [SIMULATED]'
                : `Slack [${slackMode}]`;

            return (
              <article
                key={wf.id}
                className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                      {wf.name}
                    </h2>
                    <span
                      className={`font-mono-tabular text-[12px] shrink-0 ${
                        wf.enabled
                          ? 'text-[var(--status-success)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {wf.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    <span>{wf.source} [SIMULATED]</span>
                    <span aria-hidden="true">→</span>
                    <span>{actionLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {wf.every_minutes > 0
                        ? `every ${wf.every_minutes}m`
                        : 'manual'}
                    </span>
                  </div>

                  <p className="text-[14px] leading-[1.55] text-[var(--text-secondary)]">
                    {wf.instructions}
                  </p>
                </div>

                <div className="border-t border-[var(--border-hairline)] pt-3.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={execDisabled}
                      onClick={() => handleExecute(wf)}
                      data-tour={
                        wf.id === 'invoice' || index === 0
                          ? 'workflow-execute-primary'
                          : undefined
                      }
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[13px] font-medium state-transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyId === wf.id ? 'Starting...' : 'Execute'}
                      </span>
                    </button>

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(wf)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteId === wf.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === wf.id}
                              onClick={() => handleDelete(wf.id)}
                              className="min-h-[40px] px-3 py-2 rounded-[var(--radius-md)] bg-[var(--status-danger)] text-white text-[13px] font-medium cursor-pointer"
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-2.5 py-2 text-[13px] text-[var(--text-secondary)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(wf.id)}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-[var(--radius-md)] border border-[var(--border-hairline)] text-[13px] font-medium text-[var(--status-danger)] hover:border-[var(--status-danger)]/50 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {execDisabledReason && (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {execDisabledReason}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create / Edit Workflow Form (Admin) */}
      {canManage && (
        <section
          aria-labelledby="workflow-form-heading"
          className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h2
                id="workflow-form-heading"
                className="text-[18px] font-semibold text-[var(--text-primary)]"
              >
                {editingId ? 'Edit workflow' : 'Create workflow'}
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                Validated against FastAPI Pydantic rules before saving to SQLite.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-[var(--text-muted)] mr-1">
                Templates:
              </span>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl.payload)}
                  className="px-2.5 py-1.5 min-h-[32px] rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="wf-name"
                className="block text-[13px] font-medium text-[var(--text-primary)] mb-1"
              >
                Workflow name
              </label>
              <input
                id="wf-name"
                type="text"
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  if (fieldErrors.name) setFieldErrors({ ...fieldErrors, name: undefined });
                }}
                placeholder="e.g. Overdue invoice reminder"
                className="w-full min-h-[42px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-[12px] text-[var(--status-danger)]">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="wf-instructions"
                className="block text-[13px] font-medium text-[var(--text-primary)] mb-1"
              >
                Instructions for AI agent
              </label>
              <textarea
                id="wf-instructions"
                rows={3}
                value={form.instructions}
                onChange={(e) => {
                  setForm({ ...form, instructions: e.target.value });
                  if (fieldErrors.instructions)
                    setFieldErrors({ ...fieldErrors, instructions: undefined });
                }}
                placeholder="Describe what record to inspect and what tone or constraints the proposal must follow."
                className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
              />
              <div className="mt-1 flex justify-between gap-2 text-[12px]">
                <span className="text-[var(--status-danger)]">
                  {fieldErrors.instructions ?? ''}
                </span>
                <span className="font-mono-tabular text-[var(--text-muted)]">
                  {form.instructions.trim().length}/1000
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="wf-source"
                  className="block text-[13px] font-medium text-[var(--text-primary)] mb-1"
                >
                  Data source
                </label>
                <select
                  id="wf-source"
                  value={form.source}
                  onChange={(e) =>
                    setForm({ ...form, source: e.target.value as WorkflowSource })
                  }
                  className="w-full min-h-[42px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
                >
                  <option value="crm">crm [SIMULATED]</option>
                  <option value="helpdesk">helpdesk [SIMULATED]</option>
                  <option value="billing">billing [SIMULATED]</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="wf-action"
                  className="block text-[13px] font-medium text-[var(--text-primary)] mb-1"
                >
                  Target action
                </label>
                <select
                  id="wf-action"
                  value={form.action}
                  onChange={(e) =>
                    setForm({ ...form, action: e.target.value as WorkflowAction })
                  }
                  className="w-full min-h-[42px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
                >
                  <option value="send_email">Email [SIMULATED]</option>
                  <option value="post_message">Slack [{slackMode}]</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="wf-every"
                  className="block text-[13px] font-medium text-[var(--text-primary)] mb-1"
                >
                  Schedule (minutes, 0 = manual)
                </label>
                <input
                  id="wf-every"
                  type="number"
                  min={0}
                  max={10080}
                  value={form.every_minutes}
                  onChange={(e) => {
                    setForm({
                      ...form,
                      every_minutes: Number(e.target.value),
                    });
                    if (fieldErrors.every_minutes)
                      setFieldErrors({ ...fieldErrors, every_minutes: undefined });
                  }}
                  className="w-full min-h-[42px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 font-mono-tabular text-[14px] text-[var(--text-primary)]"
                />
                {fieldErrors.every_minutes && (
                  <p className="mt-1 text-[12px] text-[var(--status-danger)]">
                    {fieldErrors.every_minutes}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <input
                id="wf-enabled"
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
              />
              <label
                htmlFor="wf-enabled"
                className="text-[14px] text-[var(--text-primary)]"
              >
                Workflow enabled
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-medium cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingId
                    ? 'Update workflow'
                    : 'Create workflow'}
                </span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(INITIAL_FORM);
                    setFieldErrors({});
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[14px] font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
