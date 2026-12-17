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

export const api = {
  login(username: string, password: string): Promise<AuthSession> {
    return request<AuthSession>('/api/login', {
      method: 'POST',
      body: { username, password },
    });
  },

  demoLogin(): Promise<AuthSession> {
    return request<AuthSession>('/api/demo-login', {
      method: 'POST',
    });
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
