export function ArchitecturePage() {
  return (
    <div className="space-y-10 max-w-4xl">
      <header className="border-b border-[var(--border-hairline)] pb-6">
        <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
          Architecture & Security Model
        </h1>
        <p className="mt-2 text-[15px] leading-[1.6] text-[var(--text-secondary)]">
          Technical reference for the implemented Python/FastAPI backend, agent policy boundary, atomic human approval gate, SQLite persistence, and documented operational limits.
        </p>
      </header>

      {/* System Architecture Diagram */}
      <section aria-labelledby="arch-diagram-heading" className="space-y-3">
        <h2
          id="arch-diagram-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          System architecture
        </h2>
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 overflow-x-auto">
          <pre className="font-mono-tabular text-[12px] leading-[1.6] text-[var(--text-primary)]">
{`┌──────────────────────────────────────────────────────────────────────┐
│  React + Tailwind SPA (dist/ served by FastAPI or Vite /api proxy)   │
│  Overview  │  Dashboard  │  Run View  │  Workflows  │  Architecture  │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ HTTPS + Bearer HMAC-SHA256 Token
┌──────────────────────────────────▼───────────────────────────────────┐
│  FastAPI Application (app/main.py)                                   │
│   ├── Auth & RBAC (admin, approver, operator, viewer, demo)          │
│   ├── Rate Limiter (login brute-force guard + demo quota/concurrency)│
│   └── Validated API (/api/state, /api/workflows, /api/runs/*)        │
└───────────┬──────────────────────────────────────────┬───────────────┘
            │                                          │
┌───────────▼──────────────┐               ┌───────────▼───────────────┐
│ Run Engine (engine.py)   │               │ Agent Loop (agent.py)     │
│  • running               │──────────────▶│  1. read_records (RO)     │
│  • awaiting_approval     │               │  2. propose_action /      │
│  • executing (retries)   │◀──────────────│     no_action             │
│  • completed / rejected  │               │  3. Recipient allowlist   │
│  • interval scheduler    │               │     policy check          │
└───────────┬──────────────┘               └───────────────────────────┘
            │
┌───────────▼──────────────┐               ┌───────────────────────────┐
│ SQLite (app/db.py)       │               │ Integrations              │
│  • workflows             │               │  • Billing, CRM, Helpdesk │
│  • runs (+ snapshots)    │               │    & Email [SIMULATED]    │
│  • outbox (idempotency)  │               │  • Slack [LIVE if webhook │
└──────────────────────────┘               │    configured; never demo]│
                                           └───────────────────────────┘`}
          </pre>
        </div>
      </section>

      {/* Run State Machine & Approval Gate */}
      <section aria-labelledby="state-machine-heading" className="space-y-3">
        <h2
          id="state-machine-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          State machine & approval gate
        </h2>
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="overflow-x-auto">
            <pre className="font-mono-tabular text-[12px] leading-[1.6] text-[var(--text-primary)]">
{`start() ──▶ [running] ──(propose_action)──▶ [awaiting_approval] ──(approve)──▶ [executing] ──▶ [completed]
                │                                    │                              │
            (no_action)                          (reject)                    (3 transient fails
                ▼                                    ▼                        or hard error)
           [completed]                          [rejected]                          ▼
                                                                                [failed]`}
            </pre>
          </div>
          <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            <strong className="font-medium text-[var(--text-primary)]">
              Double-approval prevention:
            </strong>{' '}
            <code className="font-mono-tabular text-[13px]">engine.decide()</code> executes synchronously with no <code className="font-mono-tabular text-[13px]">await</code> between checking <code className="font-mono-tabular text-[13px]">run["status"] == "awaiting_approval"</code> and updating status to <code className="font-mono-tabular text-[13px]">executing</code> in SQLite. Concurrent or repeated approval requests immediately receive HTTP <code className="font-mono-tabular text-[13px]">409</code>.
          </p>
        </div>
      </section>

      {/* Design Decisions */}
      <section aria-labelledby="decisions-heading" className="space-y-3">
        <h2
          id="decisions-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          Key design decisions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Single-proposal agent contract
            </h3>
            <p className="text-[14px] text-[var(--text-secondary)]">
              Each run lets the model call <code className="font-mono-tabular text-[13px]">read_records</code> and submit at most one <code className="font-mono-tabular text-[13px]">propose_action</code> or <code className="font-mono-tabular text-[13px]">no_action</code> within 5 turns. Keeping proposals 1:1 with runs makes human review fast and unambiguous.
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Policy checks before human review
            </h3>
            <p className="text-[14px] text-[var(--text-secondary)]">
              Before queuing a proposal in <code className="font-mono-tabular text-[13px]">awaiting_approval</code>, the backend verifies that records were read first, all required fields exist, and <code className="font-mono-tabular text-[13px]">send_email</code> recipients match an address found in the inspected records.
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Idempotent outbox & bounded retries
            </h3>
            <p className="text-[14px] text-[var(--text-secondary)]">
              <code className="font-mono-tabular text-[13px]">integrations.execute()</code> checks the <code className="font-mono-tabular text-[13px]">outbox</code> table by run ID before sending so a run cannot be delivered twice. Transient errors retry up to 3 attempts with exponential backoff (<code className="font-mono-tabular text-[13px]">1s, 2s</code>).
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Failed runs re-enter approval on retry
            </h3>
            <p className="text-[14px] text-[var(--text-secondary)]">
              When an operator retries a failed run that already has a proposal (<code className="font-mono-tabular text-[13px]">POST /api/runs/{'{rid}'}/retry</code>), it returns to <code className="font-mono-tabular text-[13px]">awaiting_approval</code> rather than executing immediately without fresh confirmation.
            </p>
          </div>
        </div>
      </section>

      {/* Role-Permission Matrix */}
      <section aria-labelledby="rbac-heading" className="space-y-3">
        <h2
          id="rbac-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          Role-permission matrix
        </h2>
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">View state & logs</th>
                <th className="px-4 py-3 font-medium">Run & retry</th>
                <th className="px-4 py-3 font-medium">Approve / reject</th>
                <th className="px-4 py-3 font-medium">Manage workflows</th>
                <th className="px-4 py-3 font-medium">Live integrations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {[
                ['admin', 'Yes', 'Yes', 'Yes', 'Yes', 'If configured'],
                ['approver', 'Yes', 'No', 'Yes', 'No', 'No'],
                ['operator', 'Yes', 'Yes', 'No', 'No', 'If configured'],
                ['viewer', 'Yes', 'No', 'No', 'No', 'No'],
                ['demo', 'Yes', 'Simulated only (rate-limited)', 'Demo runs only', 'Blocked (403)', 'Blocked (403)'],
              ].map((row) => (
                <tr key={row[0]}>
                  <td className="px-4 py-3 font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {row[0]}
                  </td>
                  {row.slice(1).map((cell, idx) => (
                    <td key={idx} className="px-4 py-3 text-[var(--text-secondary)]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Security Model & Persistence */}
      <section aria-labelledby="security-heading" className="space-y-3">
        <h2
          id="security-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          Security model & data entities
        </h2>
        <div className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3 text-[14px] text-[var(--text-secondary)]">
          <p>
            <strong className="font-medium text-[var(--text-primary)]">
              Authentication & tokens:
            </strong>{' '}
            Tokens use <code className="font-mono-tabular text-[13px]">role:expiry:hmac_sha256</code> signed with <code className="font-mono-tabular text-[13px]">SECRET_KEY</code> and compared via constant-time <code className="font-mono-tabular text-[13px]">hmac.compare_digest</code>. Role passwords are read from environment variables; any role without a password env var is disabled.
          </p>
          <p>
            <strong className="font-medium text-[var(--text-primary)]">
              Prompt-injection containment:
            </strong>{' '}
            Business records are passed as tool output with explicit system instructions treating record content as untrusted data, reinforced by server-side recipient allowlist checks that cannot be bypassed by model text.
          </p>
          <p>
            <strong className="font-medium text-[var(--text-primary)]">
              SQLite schema:
            </strong>{' '}
            Three JSON-document tables keyed by ID in <code className="font-mono-tabular text-[13px]">DB_PATH</code>: <code className="font-mono-tabular text-[13px]">workflows</code>, <code className="font-mono-tabular text-[13px]">runs</code> (including source record snapshots, tool calls, policy checks, retry history, and logs), and <code className="font-mono-tabular text-[13px]">outbox</code>.
          </p>
        </div>
      </section>

      {/* Known Limitations */}
      <section aria-labelledby="limits-heading" className="space-y-3">
        <h2
          id="limits-heading"
          className="text-[20px] font-semibold text-[var(--text-primary)]"
        >
          Known limitations
        </h2>
        <ul className="rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y divide-[var(--border-hairline)] text-[14px] text-[var(--text-secondary)]">
          <li className="p-4">
            <strong className="font-medium text-[var(--text-primary)]">
              Single server process:
            </strong>{' '}
            The asyncio background task queue (<code className="font-mono-tabular text-[13px]">JOBS</code>), scheduler loop, and in-memory rate-limit counters assume one FastAPI worker process.
          </li>
          <li className="p-4">
            <strong className="font-medium text-[var(--text-primary)]">
              Ephemeral disk on free hosts:
            </strong>{' '}
            SQLite data at <code className="font-mono-tabular text-[13px]">DB_PATH</code> is lost across container restarts or redeploys unless a persistent disk is mounted.
          </li>
          <li className="p-4">
            <strong className="font-medium text-[var(--text-primary)]">
              Slack timeout non-retry policy:
            </strong>{' '}
            <code className="font-mono-tabular text-[13px]">httpx.ConnectError</code> and HTTP <code className="font-mono-tabular text-[13px]">429/5xx</code> retry, whereas a read timeout after sending is not retried automatically because Slack may already have received the message.
          </li>
          <li className="p-4">
            <strong className="font-medium text-[var(--text-primary)]">
              Demo dataset & shared accounts:
            </strong>{' '}
            Fixed sandbox records in <code className="font-mono-tabular text-[13px]">app/integrations.py</code> and shared role passwords suit technical evaluation, not multi-tenant production SSO.
          </li>
        </ul>
      </section>
    </div>
  );
}
