import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
  Ban,
} from 'lucide-react';
import type { RunStatus } from '../types/opspilot';

interface RunStatusLabelProps {
  status: RunStatus;
}

const STATUS_META: Record<
  RunStatus,
  { label: string; colorClass: string; Icon: typeof CheckCircle2; spin?: boolean }
> = {
  running: {
    label: 'Reading data',
    colorClass: 'text-[var(--accent-text)]',
    Icon: Loader2,
    spin: true,
  },
  awaiting_approval: {
    label: 'Awaiting approval',
    colorClass: 'text-[var(--status-warning)]',
    Icon: Clock,
  },
  executing: {
    label: 'Executing',
    colorClass: 'text-[var(--accent-text)]',
    Icon: Loader2,
    spin: true,
  },
  completed: {
    label: 'Completed',
    colorClass: 'text-[var(--status-success)]',
    Icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected',
    colorClass: 'text-[var(--text-secondary)]',
    Icon: Ban,
  },
  failed: {
    label: 'Failed',
    colorClass: 'text-[var(--status-danger)]',
    Icon: XCircle,
  },
};

export function RunStatusLabel({ status }: RunStatusLabelProps) {
  const meta = STATUS_META[status] ?? {
    label: status,
    colorClass: 'text-[var(--text-secondary)]',
    Icon: AlertTriangle,
  };
  const Icon = meta.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${meta.colorClass}`}
    >
      <Icon
        className={`w-3.5 h-3.5 shrink-0 ${meta.spin ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

interface IntegrationModeTextProps {
  name: string;
  mode: 'SIMULATED' | 'LIVE';
}

export function IntegrationModeText({ name, mode }: IntegrationModeTextProps) {
  const isLive = mode === 'LIVE';
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap">
      <span className="text-[var(--text-secondary)] capitalize">{name}</span>
      <span
        className={`font-mono-tabular text-[12px] font-medium ${
          isLive
            ? 'text-[var(--status-success)]'
            : 'text-[var(--text-muted)]'
        }`}
      >
        [{mode}]
      </span>
    </span>
  );
}
