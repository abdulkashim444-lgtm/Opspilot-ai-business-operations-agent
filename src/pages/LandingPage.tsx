import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  ExternalLink,
  FileCheck2,
  History,
  Play,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { IntegrationModeText } from '../components/StatusBadge';
import type {
  AuthSession,
  IntegrationStatusMap,
  PageRoute,
} from '../types/opspilot';

interface LandingPageProps {
  session: AuthSession | null;
  integrations: IntegrationStatusMap | null;
  onTryDemo: () => void;
  onOpenAuth: () => void;
  onNavigate: (page: PageRoute) => void;
}

interface PipelineStage {
  id: string;
  step: string;
  title: string;
  summary: string;
  enforcement: string;
  codeAnchor: string;
  Icon: typeof Play;
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'trigger',
    step: '01',
    title: 'Trigger',
    summary: 'Operator, demo user, or interval scheduler starts a workflow.',
    enforcement:
      'Protected by role permission ("run") and concurrency limits. Demo sessions are rate-limited to 5 runs per 10 minutes and cannot start LIVE Slack workflows.',
    codeAnchor: 'engine.start() · POST /api/workflows/{wid}/run',
    Icon: Play,
  },
  {
    id: 'read',
    step: '02',
    title: 'AI reads data',
    summary: 'Agent calls read_records for the configured source system.',
    enforcement:
      'The model receives read-only tool access to billing, helpdesk, or crm records. System instructions treat record text strictly as untrusted data, never instructions.',
    codeAnchor: 'agent.propose() · integrations.read(source)',
    Icon: Database,
  },
  {
    id: 'proposal',
    step: '03',
    title: 'Proposal',
    summary: 'Agent returns one structured propose_action or no_action.',
    enforcement:
      'The model has no execution tool. It can only submit recipient, subject, body, and reasoning—or declare no_action when nothing requires attention.',
    codeAnchor: 'propose_action(recipient, subject, body, reasoning)',
    Icon: FileCheck2,
  },
  {
    id: 'policy',
    step: '04',
    title: 'Policy validation',
    summary: 'Backend verifies fields and recipient allowlists before queuing.',
    enforcement:
      'For send_email workflows, the recipient must match an email address present in the inspected source records. Unverified recipients are rejected before any human sees them.',
    codeAnchor: 'agent.py policy check · read_before_propose & recipient_allowlist',
    Icon: ShieldCheck,
  },
  {
    id: 'approval',
    step: '05',
    title: 'Human approval',
    summary: 'Run pauses in awaiting_approval until a reviewer decides.',
    enforcement:
      'Only approver, admin, or demo (on its own simulated runs) can approve or reject. Synchronous state transition prevents double-approval race conditions (HTTP 409 on replay).',
    codeAnchor: 'engine.decide() · POST /api/runs/{rid}/decision',
    Icon: UserCheck,
  },
  {
    id: 'execution',
    step: '06',
    title: 'Execution and audit log',
    summary: 'Approved action delivers idempotently with bounded retries.',
    enforcement:
      'Checks SQLite outbox for idempotency before acting, retries transient errors up to 3 attempts with backoff, and logs every tool call, policy warning, and outcome.',
    codeAnchor: 'engine.deliver() · integrations.execute() · db.log()',
    Icon: History,
  },
];

export function LandingPage({
  session,
  integrations,
  onTryDemo,
  onOpenAuth,
  onNavigate,
}: LandingPageProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>('approval');
  const activeStage =
    PIPELINE_STAGES.find((s) => s.id === selectedStageId) ?? PIPELINE_STAGES[0];

  const integrationEntries: { key: string; mode: 'SIMULATED' | 'LIVE' }[] =
    integrations
      ? Object.entries(integrations).map(([key, mode]) => ({ key, mode }))
      : [
          { key: 'billing', mode: 'SIMULATED' },
          { key: 'helpdesk', mode: 'SIMULATED' },
          { key: 'crm', mode: 'SIMULATED' },
          { key: 'email', mode: 'SIMULATED' },
          { key: 'slack', mode: 'SIMULATED' },
        ];

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      <section className="pt-2 pb-4 border-b border-[var(--border-hairline)]">
        <div className="max-w-3xl">
          <p className="text-[13px] font-medium text-[var(--accent-text)]">
            Human-gated operations automation
          </p>
          <h1 className="mt-2.5 text-[clamp(2rem,4vw,3.125rem)] font-bold tracking-[-0.025em] leading-[1.1] text-[var(--text-primary)]">
            AI proposes business actions. Humans hold the execution key.
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] leading-[1.6] text-[var(--text-secondary)]">
            OpsPilot inspects CRM, billing, and helpdesk records with read-only tools, validates every draft against recipient allowlists, and halts before delivery until an authorized human approves.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {session ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                data-tour="landing-try-demo"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-medium state-transition cursor-pointer whitespace-nowrap"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onTryDemo}
                data-tour="landing-try-demo"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[14px] font-medium state-transition cursor-pointer whitespace-nowrap"
              >
                <span>Try the demo</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('architecture')}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[14px] font-medium text-[var(--text-primary)] state-transition cursor-pointer whitespace-nowrap"
            >
              <span>Architecture</span>
            </button>

            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] state-transition whitespace-nowrap"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            {!session && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[44px] px-2 py-2 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                Role sign-in
              </button>
            )}
          </div>
        </div>

        {/* Integration Mode Strip */}
        <div className="mt-8 pt-5 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-[var(--text-muted)]">
            Integration posture
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {integrationEntries.map((item) => (
              <IntegrationModeText
                key={item.key}
                name={item.key}
                mode={item.mode}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Interactive 6-Stage Execution Loop */}
      <section aria-labelledby="pipeline-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2
              id="pipeline-heading"
              className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Six-stage control loop
            </h2>
            <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
              Select any stage to inspect the server-enforced boundary at that step.
            </p>
          </div>
          <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
            Click a stage to inspect
          </span>
        </div>

        <div
          role="tablist"
          aria-label="OpsPilot pipeline stages"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
        >
          {PIPELINE_STAGES.map((stage, idx) => {
            const selected = stage.id === activeStage.id;
            const Icon = stage.Icon;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSelectedStageId(stage.id)}
                className={`group relative flex flex-col justify-between text-left p-4 rounded-[var(--radius-lg)] border state-transition cursor-pointer min-h-[108px] ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[12px] font-medium text-[var(--text-muted)]">
                    {stage.step}
                  </span>
                  <Icon
                    className={`h-4 w-4 ${
                      selected
                        ? 'text-[var(--accent-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-3">
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {stage.title}
                  </div>
                  <div className="mt-0.5 text-[12px] leading-[1.4] text-[var(--text-secondary)]">
                    {idx < PIPELINE_STAGES.length - 1 ? 'Next →' : 'Persisted'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Stage Inspector */}
        <div
          role="tabpanel"
          aria-label={activeStage.title}
          className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5 text-[13px] text-[var(--text-muted)]">
                <span className="font-mono-tabular">Stage {activeStage.step}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{activeStage.codeAnchor}</span>
              </div>
              <h3 className="text-[17px] font-semibold text-[var(--text-primary)]">
                {activeStage.title} — {activeStage.summary}
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                {activeStage.enforcement}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('architecture')}
              className="self-start inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Inspect full architecture</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Technical Guarantees & Honest Known Limits */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            Verified safety boundaries
          </h2>
          <ul className="mt-4 space-y-3 text-[14px] text-[var(--text-secondary)]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2
                className="h-4 w-4 mt-1 shrink-0 text-[var(--status-success)]"
                aria-hidden="true"
              />
              <span>
                <strong className="font-medium text-[var(--text-primary)]">
                  No direct execution tool:
                </strong>{' '}
                The AI agent can only call <code className="font-mono-tabular text-[13px]">read_records</code>,{' '}
                <code className="font-mono-tabular text-[13px]">propose_action</code>, or{' '}
                <code className="font-mono-tabular text-[13px]">no_action</code>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2
                className="h-4 w-4 mt-1 shrink-0 text-[var(--status-success)]"
                aria-hidden="true"
              />
              <span>
                <strong className="font-medium text-[var(--text-primary)]">
                  Recipient allowlist check:
                </strong>{' '}
                Email recipients must exist verbatim in the source records read during that run.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2
                className="h-4 w-4 mt-1 shrink-0 text-[var(--status-success)]"
                aria-hidden="true"
              />
              <span>
                <strong className="font-medium text-[var(--text-primary)]">
                  Atomic approval & idempotent outbox:
                </strong>{' '}
                Single-approve lock rejects concurrent replays (<code className="font-mono-tabular text-[13px]">409</code>) and outbox keys prevent duplicate delivery.
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
            Documented scope & limits
          </h2>
          <ul className="mt-4 space-y-3 text-[14px] text-[var(--text-secondary)]">
            <li>
              <strong className="font-medium text-[var(--text-primary)]">
                Simulated records by default:
              </strong>{' '}
              Billing, helpdesk, CRM, and email outbox use fictional sandbox records; Slack is{' '}
              <span className="font-mono-tabular text-[13px]">LIVE</span> only when{' '}
              <code className="font-mono-tabular text-[13px]">SLACK_WEBHOOK_URL</code> is configured and never in demo mode.
            </li>
            <li>
              <strong className="font-medium text-[var(--text-primary)]">
                Single-process SQLite storage:
              </strong>{' '}
              Designed for one server process with persistent disk mounted at{' '}
              <code className="font-mono-tabular text-[13px]">DB_PATH</code>.
            </li>
            <li>
              <strong className="font-medium text-[var(--text-primary)]">
                Slack timeout policy:
              </strong>{' '}
              Network timeouts to Slack are not auto-retried because the webhook may already have delivered the message.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
