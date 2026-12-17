import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-[var(--radius-lg)] bg-[var(--bg-surface)]"
      aria-busy="true"
      aria-label="Loading records"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse"
        >
          <div className="space-y-2 flex-1 max-w-md">
            <div className="h-4 w-48 rounded bg-[var(--bg-subtle)]" />
            <div className="h-3 w-32 rounded bg-[var(--bg-subtle)]" />
          </div>
          <div className="h-4 w-24 rounded bg-[var(--bg-subtle)]" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-[var(--border-hairline)] rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-[14px] text-[var(--text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--status-danger)]/40 bg-[var(--bg-surface)] rounded-[var(--radius-lg)] px-4 py-3 text-[14px]"
    >
      <div className="flex items-start gap-2.5 text-[var(--status-danger)]">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
        <span className="text-[var(--text-primary)]">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-[13px] font-medium rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--text-muted)] state-transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="px-3 py-1.5 min-h-[36px] text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
