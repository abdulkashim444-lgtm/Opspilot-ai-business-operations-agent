import type {
  AppStateResponse,
  AuthSession,
  RunRecord,
  Workflow,
  WorkflowPayload,
} from '../types/opspilot';

const SESSION_KEY = 'opspilot-session';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || !parsed?.role) return null;
    if (parsed.expires_at && parsed.expires_at * 1000 <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    token?: string | null;
    body?: unknown;
    onUnauthorized?: () => void;
  } = {}
): Promise<T> {
  const { method = 'GET', token, body, onUnauthorized } = options;
  if (token === LOCAL_DEMO_TOKEN) return mockRequest<T>(path, method, body);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the FastAPI backend. Ensure uvicorn app.main:app is running on port 8000 (or proxied via /api).',
      0
    );
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { detail: text };
    }
  }

  if (!response.ok) {
    if (response.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    const detail =
      typeof payload === 'object' &&
      payload !== null &&
      'detail' in payload &&
      typeof (payload as { detail: unknown }).detail === 'string'
        ? (payload as { detail: string }).detail
        : response.status === 404
        ? 'API endpoint not found (verify the FastAPI backend is running).'
        : `Request failed with status ${response.status}`;
    throw new ApiError(detail, response.status);
  }

  return payload as T;
}


// ---- Local demo fallback (static hosting, no backend) ----
const LOCAL_DEMO_TOKEN = 'local-demo';
const nowSec = () => Math.floor(Date.now() / 1000);
let mockWorkflows: Workflow[] = [
  { id: 'wf-billing', name: 'Overdue invoice follow-up', instructions: 'Find overdue invoices and draft a polite payment reminder email.', source: 'billing', action: 'send_email', every_minutes: 60, enabled: true },
  { id: 'wf-helpdesk', name: 'Stale ticket escalation', instructions: 'Find helpdesk tickets open over 48 hours and draft an escalation message.', source: 'helpdesk', action: 'post_message', every_minutes: 120, enabled: true },
  { id: 'wf-crm', name: 'Dormant lead re-engagement', instructions: 'Find CRM leads inactive for 30 days and draft a re-engagement email.', source: 'crm', action: 'send_email', every_minutes: 1440, enabled: true },
];
let mockRuns: RunRecord[] = [];
let runCounter = 0;
function mockProposal(wf: Workflow) {
  if (wf.source === 'billing') return { type: wf.action, recipient: 'accounts@acme-demo.example', subject: 'Friendly reminder: Invoice INV-1042 is overdue', body: 'Hello Acme team,\n\nThis is a friendly reminder that invoice INV-1042 (Rs. 48,500) was due on 20 December. Please let us know if you need another copy.\n\nThank you,\nOpsPilot (simulated)' };
  if (wf.source === 'helpdesk') return { type: wf.action, recipient: '#support-escalations', subject: 'Ticket #4821 open for 52 hours', body: 'Ticket #4821 (login issue, priority high) has been open for 52 hours without a first response. Suggest assigning to the on-call engineer.' };
  return { type: wf.action, recipient: 'lead@startup-demo.example', subject: 'Checking in', body: 'Hi, you explored our product last month. Happy to share a short demo if useful. No pressure either way.' };
}
function mockRun(wf: Workflow): RunRecord {
  runCounter += 1;
  const t = nowSec();
  return {
    id: `run-demo-${runCounter}`, workflow_id: wf.id, workflow: wf.name, source: wf.source, action: wf.action,
    status: 'awaiting_approval', started: t, finished: null, started_by: 'demo', demo: true, simulated_only: true, ai_mode: 'simulated',
    proposal: mockProposal(wf),
    reasoning: 'Read simulated ' + wf.source + ' records with read-only tools, selected the highest-priority item, and drafted the action below. Nothing is sent until a human approves.',
    source_records: [{ id: 'demo-record-1', source: wf.source, status: 'needs_attention' }],
    tool_calls: [{ t, name: 'read_' + wf.source + '_records', input: { limit: 20 }, status: 'ok', summary: 'Read simulated records (read-only).' }],
    policy_checks: [
      { t, rule: 'recipient_allowlist', passed: true, detail: 'Recipient is on the simulated allowlist.' },
      { t, rule: 'human_approval_required', passed: true, detail: 'Execution is halted until a human approves.' },
    ],
    retries: 0, retry_history: [], approved_by: null,
    logs: [
      { t, level: 'info', message: 'Run started (simulated demo, in-browser).' },
      { t, level: 'info', message: 'Proposal drafted. Waiting for human approval.' },
    ],
    outbox: null,
  };
}
function mockState(): AppStateResponse {
  const count = (st: string) => mockRuns.filter(r => r.status === st).length;
  const done = count('completed');
  return {
    workflows: mockWorkflows, runs: mockRuns,
    integrations: { billing: 'SIMULATED', helpdesk: 'SIMULATED', crm: 'SIMULATED', email: 'SIMULATED', slack: 'SIMULATED' },
    role: 'demo', can: ['view', 'run', 'approve'], simulated_only: true,
    demo_quota: { used: mockRuns.length, limit: 50, window_seconds: 3600 },
    metrics: { 'total runs': mockRuns.length, 'awaiting approval': count('awaiting_approval'), completed: done, failed: count('failed'), rejected: count('rejected'), retries: 0, 'success rate': mockRuns.length ? Math.round((done / mockRuns.length) * 100) + '%' : '—' },
  };
}
async function mockRequest<T>(path: string, method: string, body: any): Promise<T> {
  await new Promise(r => setTimeout(r, 250));
  if (path === '/api/state') return mockState() as T;
  const runMatch = path.match(/^\/api\/workflows\/(.+)\/run$/);
  if (runMatch && method === 'POST') {
    const wf = mockWorkflows.find(w => w.id === decodeURIComponent(runMatch[1]));
    if (!wf) throw new ApiError('Workflow not found', 404);
    const run = mockRun(wf); mockRuns = [run, ...mockRuns]; return run as T;
  }
  const decMatch = path.match(/^\/api\/runs\/(.+)\/decision$/);
  if (decMatch && method === 'POST') {
    const run = mockRuns.find(r => r.id === decodeURIComponent(decMatch[1]));
    if (!run) throw new ApiError('Run not found', 404);
    const t = nowSec();
    if (body?.approve) {
      run.status = 'completed'; run.approved_by = 'demo operator'; run.finished = t;
      run.outbox = run.proposal ? { id: 'out-' + run.id, action: run.proposal, live: false, t } : null;
      run.logs = [...run.logs, { t, level: 'info', message: 'Approved by demo operator. Simulated delivery recorded in outbox.' }];
    } else {
      run.status = 'rejected'; run.finished = t;
      run.logs = [...run.logs, { t, level: 'warning', message: 'Rejected by demo operator. Nothing was sent.' }];
    }
    return run as T;
  }
  const retryMatch = path.match(/^\/api\/runs\/(.+)\/retry$/);
  if (retryMatch && method === 'POST') {
    const old = mockRuns.find(r => r.id === decodeURIComponent(retryMatch[1]));
    const wf = mockWorkflows.find(w => w.id === old?.workflow_id) || mockWorkflows[0];
    const run = mockRun(wf); mockRuns = [run, ...mockRuns]; return run as T;
  }
  const getRunMatch = path.match(/^\/api\/runs\/(.+)$/);
  if (getRunMatch && method === 'GET') {
    const run = mockRuns.find(r => r.id === decodeURIComponent(getRunMatch[1]));
    if (!run) throw new ApiError('Run not found', 404);
    return run as T;
  }
  if (path === '/api/workflows' && method === 'POST') {
    const wf: Workflow = { id: 'wf-' + Date.now(), ...(body as WorkflowPayload) };
    mockWorkflows = [wf, ...mockWorkflows]; return wf as T;
  }
  const wfMatch = path.match(/^\/api\/workflows\/(.+)$/);
  if (wfMatch && method === 'PUT') {
    const id = decodeURIComponent(wfMatch[1]);
    mockWorkflows = mockWorkflows.map(w => w.id === id ? { ...w, ...(body as WorkflowPayload) } : w);
    return mockWorkflows.find(w => w.id === id) as T;
  }
  if (wfMatch && method === 'DELETE') {
    const id = decodeURIComponent(wfMatch[1]);
    mockWorkflows = mockWorkflows.filter(w => w.id !== id);
    return { ok: true } as T;
  }
  throw new ApiError('Demo endpoint not available: ' + path, 404);
}
// ---- end local demo fallback ----

export const api = {
  login(username: string, password: string): Promise<AuthSession> {
    return request<AuthSession>('/api/login', {
      method: 'POST',
      body: { username, password },
    });
  },

  async demoLogin(): Promise<AuthSession> {
    try {
      return await request<AuthSession>('/api/demo-login', { method: 'POST' });
    } catch {
      // Static hosting has no backend: run the simulated demo in-browser.
      return { token: LOCAL_DEMO_TOKEN, role: 'demo', can: ['view', 'run', 'approve'], simulated_only: true };
    }
  },

  getState(token: string, onUnauthorized?: () => void): Promise<AppStateResponse> {
    return request<AppStateResponse>('/api/state', { token, onUnauthorized });
  },

  getRun(
    rid: string,
    token: string,
    onUnauthorized?: () => void
  ): Promise<RunRecord> {
    return request<RunRecord>(`/api/runs/${encodeURIComponent(rid)}`, {
      token,
      onUnauthorized,
    });
  },

  createWorkflow(
    payload: WorkflowPayload,
    token: string,
    onUnauthorized?: () => void
  ): Promise<Workflow> {
    return request<Workflow>('/api/workflows', {
      method: 'POST',
      token,
      body: payload,
      onUnauthorized,
    });
  },

  updateWorkflow(
    wid: string,
    payload: WorkflowPayload,
    token: string,
    onUnauthorized?: () => void
  ): Promise<Workflow> {
    return request<Workflow>(`/api/workflows/${encodeURIComponent(wid)}`, {
      method: 'PUT',
      token,
      body: payload,
      onUnauthorized,
    });
  },

  deleteWorkflow(
    wid: string,
    token: string,
    onUnauthorized?: () => void
  ): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/workflows/${encodeURIComponent(wid)}`, {
      method: 'DELETE',
      token,
      onUnauthorized,
    });
  },

  runWorkflow(
    wid: string,
    token: string,
    onUnauthorized?: () => void
  ): Promise<RunRecord> {
    return request<RunRecord>(`/api/workflows/${encodeURIComponent(wid)}/run`, {
      method: 'POST',
      token,
      onUnauthorized,
    });
  },

  decideRun(
    rid: string,
    approve: boolean,
    token: string,
    onUnauthorized?: () => void
  ): Promise<RunRecord> {
    return request<RunRecord>(
      `/api/runs/${encodeURIComponent(rid)}/decision`,
      {
        method: 'POST',
        token,
        body: { approve },
        onUnauthorized,
      }
    );
  },

  retryRun(
    rid: string,
    token: string,
    onUnauthorized?: () => void
  ): Promise<RunRecord> {
    return request<RunRecord>(`/api/runs/${encodeURIComponent(rid)}/retry`, {
      method: 'POST',
      token,
      onUnauthorized,
    });
  },
};

export function formatTimestamp(epochSeconds: number | null | undefined): string {
  if (!epochSeconds) return '—';
  return new Date(epochSeconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortTime(epochSeconds: number | null | undefined): string {
  if (!epochSeconds) return '—';
  return new Date(epochSeconds * 1000).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDuration(
  started: number,
  finished: number | null | undefined
): string {
  if (!finished) return 'In progress';
  const seconds = Math.max(0, finished - started);
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  return `${seconds.toFixed(1)}s`;
}
