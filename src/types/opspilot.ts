export type PageRoute =
  | 'landing'
  | 'dashboard'
  | 'run'
  | 'workflows'
  | 'architecture';

export type RoleName = 'admin' | 'approver' | 'operator' | 'viewer' | 'demo';

export type Permission = 'view' | 'run' | 'approve' | 'manage';

export type WorkflowSource = 'billing' | 'helpdesk' | 'crm';

export type WorkflowAction = 'send_email' | 'post_message';

export type RunStatus =
  | 'running'
  | 'awaiting_approval'
  | 'executing'
  | 'completed'
  | 'rejected'
  | 'failed';

export interface Workflow {
  id: string;
  name: string;
  instructions: string;
  source: WorkflowSource;
  action: WorkflowAction;
  every_minutes: number;
  enabled: boolean;
  last_auto?: number;
}

export interface WorkflowPayload {
  name: string;
  instructions: string;
  source: WorkflowSource;
  action: WorkflowAction;
  every_minutes: number;
  enabled: boolean;
}

export interface Proposal {
  type: WorkflowAction;
  recipient: string;
  subject: string;
  body: string;
}

export interface ToolCallEvent {
  t: number;
  name: string;
  input: Record<string, unknown>;
  status: 'ok' | 'blocked';
  summary: string;
}

export interface PolicyCheckEvent {
  t: number;
  rule: string;
  passed: boolean;
  detail: string;
}

export interface RetryAttemptEvent {
  attempt: number;
  status: 'succeeded' | 'failed' | 'error';
  detail: string;
  t: number;
}

export interface RunLogEntry {
  t: number;
  level: 'info' | 'warning' | 'error';
  message: string;
}

export interface OutboxEntry {
  id: string;
  action: Proposal;
  live: boolean;
  t: number;
}

export interface RunRecord {
  id: string;
  workflow_id: string;
  workflow: string;
  source?: WorkflowSource;
  action?: WorkflowAction;
  status: RunStatus;
  started: number;
  finished: number | null;
  started_by?: string;
  demo?: boolean;
  simulated_only?: boolean;
  ai_mode?: string | null;
  proposal: Proposal | null;
  reasoning: string;
  source_records?: Record<string, unknown>[];
  tool_calls?: ToolCallEvent[];
  policy_checks?: PolicyCheckEvent[];
  retries: number;
  retry_history?: RetryAttemptEvent[];
  approved_by: string | null;
  logs: RunLogEntry[];
  outbox?: OutboxEntry | null;
}

export interface IntegrationStatusMap {
  billing: 'SIMULATED';
  helpdesk: 'SIMULATED';
  crm: 'SIMULATED';
  email: 'SIMULATED';
  slack: 'LIVE' | 'SIMULATED';
  [key: string]: 'LIVE' | 'SIMULATED';
}

export interface StateMetrics {
  'total runs': number;
  'awaiting approval': number;
  completed: number;
  failed: number;
  rejected: number;
  retries: number;
  'success rate': string;
}

export interface DemoQuota {
  used: number;
  limit: number;
  window_seconds: number;
}

export interface AppStateResponse {
  workflows: Workflow[];
  runs: RunRecord[];
  integrations: IntegrationStatusMap;
  role?: RoleName;
  can?: Permission[];
  simulated_only?: boolean;
  demo_quota?: DemoQuota | null;
  metrics: StateMetrics;
}

export interface AuthSession {
  token: string;
  role: RoleName;
  can: Permission[];
  expires_at?: number;
  simulated_only: boolean;
}
