import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import type { PageRoute } from '../types/opspilot';

export interface TourStep {
  title: string;
  page: PageRoute;
  instruction: string;
  actionLabel: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Overview & safety loop',
    page: 'landing',
    instruction:
      'You are signed into the isolated demo sandbox. Inspect the 6-stage loop or jump directly to Workflows to trigger a simulated run.',
    actionLabel: 'Go to Workflows',
  },
  {
    title: 'Start a simulated workflow',
    page: 'workflows',
    instruction:
      'Click Execute on "Overdue invoice reminder" to read fictional billing records and draft a policy-checked proposal.',
    actionLabel: 'View Workflows',
  },
  {
    title: 'Compare source record vs proposal',
    page: 'run',
    instruction:
      'Inspect the source billing records on the left beside the AI reasoning summary and proposed email on the right.',
    actionLabel: 'Open Run View',
  },
  {
    title: 'Approve at the human gate',
    page: 'run',
    instruction:
      'Click Approve & Execute and confirm. Attempt 1/3 intentionally simulates a transient failure (SIMULATE_FAILURES=1) before retrying to completion.',
    actionLabel: 'Stay on Run View',
  },
  {
    title: 'Check real Dashboard metrics',
    page: 'dashboard',
    instruction:
      'All counts, success rate, retries, and charts update directly from persisted SQLite runs.',
    actionLabel: 'Go to Dashboard',
  },
  {
    title: 'Audit system architecture',
    page: 'architecture',
    instruction:
      'Review the FastAPI state machine, RBAC permission matrix, demo isolation rules, and documented system limits.',
    actionLabel: 'Go to Architecture',
  },
];

interface GuidedTourProps {
  active: boolean;
  stepIndex: number;
  currentPage: PageRoute;
  onStepChange: (index: number) => void;
  onNavigate: (page: PageRoute) => void;
  onClose: () => void;
}

export function GuidedTour({
  active,
  stepIndex,
  currentPage,
  onStepChange,
  onNavigate,
  onClose,
}: GuidedTourProps) {
  if (!active) return null;

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const needsNav = currentPage !== step.page;

  return (
    <aside
      aria-label="60-second guided demo tour"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] z-40 rounded-[var(--radius-lg)] border border-[var(--accent)] bg-[var(--bg-surface)] p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] font-mono-tabular font-medium text-[var(--accent-text)]">
          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Guided Tour · Step {stepIndex + 1} of {TOUR_STEPS.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close guided tour"
          className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <h3 className="mt-1.5 text-[15px] font-semibold text-[var(--text-primary)]">
        {step.title}
      </h3>
      <p className="mt-1 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
        {step.instruction}
      </p>

      <div className="mt-3.5 flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-hairline)]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => {
              const prev = Math.max(0, stepIndex - 1);
              onStepChange(prev);
              onNavigate(TOUR_STEPS[prev].page);
            }}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>

          {needsNav && (
            <button
              type="button"
              onClick={() => onNavigate(step.page)}
              className="min-h-[36px] px-3 py-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] text-[12px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {step.actionLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-2 py-1 text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Skip
          </button>
          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] px-3.5 py-1 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium cursor-pointer"
            >
              Finish
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                const next = Math.min(TOUR_STEPS.length - 1, stepIndex + 1);
                onStepChange(next);
                onNavigate(TOUR_STEPS[next].page);
              }}
              className="inline-flex items-center gap-1 min-h-[36px] px-3.5 py-1 rounded-[var(--radius-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium cursor-pointer"
            >
              <span>Next</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
