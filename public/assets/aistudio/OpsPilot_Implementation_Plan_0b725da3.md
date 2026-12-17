# OpsPilot --- AI Business Operations Agent

## Recruiter-Focused Implementation Plan

> **Project objective:** Build a working, inspectable AI
> business-operations platform that reads business records, proposes an
> action, requires explicit human approval, executes only permitted
> actions, and records every important event in an audit trail.

This plan is a revised implementation blueprint for **OpsPilot (Project
B)**. It retains the original product direction while removing the
proposed duplicate Express backend. The existing Python/FastAPI backend
should remain the source of truth.

------------------------------------------------------------------------

## 1. Product Overview

### What OpsPilot does

OpsPilot connects an AI agent to business data sources such as CRM,
helpdesk, and billing systems. The agent can inspect approved records
and produce one structured proposal:

-   `propose_action`
-   `no_action`

The application validates the proposal against policy rules. A human
must approve an eligible proposal before execution. Every tool call,
policy decision, approval, retry, and delivery outcome is recorded.

### Target audience

**Recruiters and hiring managers** - Understand the product within 30
seconds. - Start a safe demo without configuring external services. -
Watch a workflow run and inspect its proposed action. - See the approval
gate and audit trail.

**Engineers** - Inspect the architecture, API contract, state
transitions, security model, and data lineage. - Review source records
beside the AI-generated proposal. - Inspect tool calls, policy checks,
retries, and known limitations.

### Core execution loop

`Trigger → Read records → Propose action → Policy validation → Human approval → Execute → Audit log`

------------------------------------------------------------------------

## 2. Non-Negotiable Engineering Principles

1.  **One backend source of truth:** Keep the existing Python/FastAPI
    backend. Do not build a second Express implementation that merely
    imitates it.
2.  **No fake telemetry:** Dashboard metrics must come from persisted
    backend records. Show honest empty states when there is no data.
3.  **Safe demo isolation:** Demo users may run simulated workflows
    only. They must never trigger live integrations or admin mutations.
4.  **Human approval is mandatory:** No proposed external action can
    execute before an authorized approval.
5.  **Server-side authorization:** Hiding a button in the frontend is
    not a security boundary. Every protected API route must enforce
    permissions.
6.  **Traceability:** Store the source records, tool calls, policy
    decisions, proposal, approval decision, execution attempts, and
    final outcome.
7.  **Honest product claims:** Clearly label simulated integrations and
    disclose limitations. Do not present simulated activity as real
    customer activity.
8.  **Verify each milestone:** Run tests and manually verify behavior
    before moving to the next page or feature.

------------------------------------------------------------------------

## 3. Design System

### Visual direction

Use a restrained enterprise operations aesthetic: - Cool slate neutrals
and white surfaces. - One cobalt accent for primary actions. - Clear
hierarchy and generous whitespace. - Thin structural borders and
restrained shadows. - No decorative gradients, glowing effects, or
unnecessary status badges. - Use text labels and icons together; never
communicate status through color alone.

### Suggested color tokens

  Token            Light theme   Dark theme   Purpose
  ---------------- ------------- ------------ -------------------------------
  Canvas           `#F8FAFC`     `#0B0F17`    Main page background
  Surface          `#FFFFFF`     `#111827`    Panels and cards
  Subtle surface   `#F1F5F9`     `#1E293B`    Tables and code blocks
  Border           `#E2E8F0`     `#1F2937`    Structural dividers
  Primary text     `#0F172A`     `#F1F5F9`    Headings and body text
  Secondary text   `#475569`     `#CBD5E1`    Supporting text
  Accent           `#1D4ED8`     `#2563EB`    Primary actions
  Success          `#15803D`     `#4ADE80`    Completed state
  Warning          `#B45309`     `#FBBF24`    Approval/retry state
  Danger           `#B91C1C`     `#F87171`    Rejected/failed/blocked state

Verify actual contrast ratios before release rather than relying on
token names or estimates.

### Typography

Suggested font pairing: - Headings: Plus Jakarta Sans. - Body and
controls: DM Sans. - IDs, timestamps, and logs: JetBrains Mono.

### Accessibility and responsive behavior

-   Support keyboard navigation and visible focus indicators.
-   Use semantic headings, labels, buttons, and tables.
-   Provide accessible status text.
-   Respect `prefers-reduced-motion`.
-   Design from 360px mobile width through desktop.
-   Aim for at least 44px touch targets on mobile.

------------------------------------------------------------------------

## 4. Application Pages

Build the following five pages around one shared navigation shell.

### Page 1 --- Landing

**Purpose:** Explain the product and lead visitors into a safe demo.

Sections: 1. Hero headline: **"AI proposes business actions. Humans hold
the execution key."** 2. Short explanation of read-only inspection,
policy validation, and human approval. 3. Primary CTA: **Try the demo**.
4. Secondary links: Architecture and GitHub. 5. Interactive six-stage
pipeline: - Trigger - AI reads data - Proposal - Policy validation -
Human approval - Execution and audit log 6. Integration mode strip
showing which integrations are simulated or live. 7. Short technical
highlights and known limitations.

Do not add invented customer logos, testimonials, usage counts, or
performance claims.

### Page 2 --- Dashboard

**Purpose:** Show the actual operational state.

Sections: - Total runs. - Awaiting approval. - Completed runs. - Failed
or rejected runs. - Retry count. - Success rate, with a clearly defined
calculation. - Pending approval queue. - Runs-over-time chart. - Recent
runs table with status filters.

**Data rule:** All numbers must come from persisted backend state. If no
runs exist, show a useful empty state with a "Run a workflow" action.

### Page 3 --- Run View

**Purpose:** Make the workflow understandable and auditable. This is the
centrepiece of the demo.

Sections: 1. Run header: workflow, run ID, initiator, timestamps, and
status. 2. Chronological execution timeline. 3. Source records the agent
inspected. 4. Tool calls and policy checks. 5. AI proposal with action
type, recipient, subject, and body preview where applicable. 6. Human
approval controls. 7. Retry history and final delivery status.

Approval controls: - Show **Approve & Execute** and **Reject** only when
the run is awaiting approval and the user's role permits the action. -
Require confirmation for consequential actions. - Protect against
duplicate approval on the server. - Explain why an action is disabled or
blocked.

The interface should show a concise explanation of the proposal, not
expose hidden chain-of-thought. Show evidence, structured inputs, tool
calls, policy results, and the decision summary instead.

### Page 4 --- Workflows

**Purpose:** Let authorized users inspect and manage workflow
definitions.

Sections: - Workflow templates. - Source system and target action. -
Manual or scheduled cadence. - Enabled/disabled status. - Execute, edit,
and delete controls based on permissions. - Validated create/edit
form. - Clear success and error states.

Role behavior: - `admin`: manage workflows and access administrative
controls. - `operator`: run permitted workflows and retry eligible
failures. - `approver`: review and decide on eligible proposals. -
`viewer`: read-only access. - `demo`: run and approve simulated
workflows only; no workflow mutations.

The backend must enforce every permission independently of the UI.

### Page 5 --- Architecture

**Purpose:** Give engineers a concise technical audit surface.

Include: - System architecture diagram. - API and service
responsibilities. - Agent/tool loop. - State machine and approval
gate. - Database entities and relationships. - Role-permission matrix. -
Policy validation rules. - Retry and idempotency behavior. - Security
model. - Deployment topology. - Known limitations.

Document the actual implementation, not an aspirational architecture.

------------------------------------------------------------------------

## 5. Recruiter Demo Experience

The demo should be short, predictable, and safe.

### Suggested 60-second walkthrough

1.  Open the landing page.
2.  Select **Try the demo**.
3.  Enter the demo environment.
4.  Open the dashboard and inspect its current state.
5.  Start a seeded simulated workflow.
6.  Open the resulting run.
7.  Inspect the source record and AI proposal.
8.  Approve or reject the proposal.
9.  Review execution status and audit events.
10. Open Architecture to inspect the system design.

The demo should not depend on a recruiter supplying private API keys or
connecting personal accounts.

### Demo isolation requirements

-   Issue a short-lived server-signed demo token.
-   Restrict the demo role to view, run, and approve simulated
    workflows.
-   Reject workflow creation, editing, and deletion for demo users.
-   Force all demo integrations into simulation mode.
-   Never allow demo tokens to call live Slack or other external
    delivery services.
-   Apply rate limits to demo login and run creation.
-   Limit concurrent demo runs.
-   Return clear `403` or `429` responses when requests are denied or
    rate-limited.

------------------------------------------------------------------------

## 6. Backend and Technical Architecture

### Recommended architecture

Keep the existing FastAPI backend as the single source of truth.

``` text
┌─────────────────────────────────────────────┐
│              React Frontend                 │
│ Landing | Dashboard | Runs | Workflows      │
│ Architecture | Demo Experience              │
└──────────────────────┬──────────────────────┘
                       │ HTTPS + JSON API
┌──────────────────────▼──────────────────────┐
│             Python / FastAPI                │
│                                             │
│ Authentication and RBAC                    │
│ Workflow API and validation                │
│ Run engine and scheduler                   │
│ Agent/tool execution                       │
│ Policy validation                          │
│ Human approval gate                        │
│ Retry and delivery handling                │
└──────────────────────┬──────────────────────┘
                       │
┌──────────────────────▼──────────────────────┐
│                Persistence                  │
│ Workflows | Runs | Events | Outbox          │
│ Source records | Approval decisions         │
└─────────────────────────────────────────────┘
                       │
             External integrations
       CRM | Helpdesk | Billing | Slack
             (simulation by default)
```

### Backend responsibilities

-   Authentication and role-based access control.
-   Workflow CRUD and validation.
-   Run creation and state transitions.
-   Read-only record inspection by the agent.
-   Structured action proposals.
-   Policy validation.
-   Approval and rejection.
-   Safe execution and retries.
-   Audit event persistence.
-   Scheduler management.
-   Demo restrictions and rate limiting.

### Frontend responsibilities

-   Render backend state.
-   Submit authorized user actions.
-   Poll or subscribe to run status.
-   Display source records, proposals, and logs.
-   Show loading, empty, error, and permission states.
-   Never decide authorization or execution safety on its own.

### API contract

Document and test the routes that actually exist. A suggested API
surface is:

  Method     Route                       Purpose
  ---------- --------------------------- --------------------------------
  `POST`     `/api/demo-login`           Create restricted demo session
  `GET`      `/api/state`                Fetch dashboard state
  `GET`      `/api/workflows`            List workflows
  `POST`     `/api/workflows`            Create workflow
  `PUT`      `/api/workflows/{id}`       Update workflow
  `DELETE`   `/api/workflows/{id}`       Delete workflow
  `POST`     `/api/workflows/{id}/run`   Start a run
  `GET`      `/api/runs/{id}`            Fetch run details
  `POST`     `/api/runs/{id}/approve`    Approve eligible proposal
  `POST`     `/api/runs/{id}/reject`     Reject eligible proposal
  `POST`     `/api/runs/{id}/retry`      Retry eligible failed run

Treat this as a proposed contract. Reconcile it with the existing
FastAPI routes before implementing the frontend; do not create duplicate
or incompatible endpoints.

------------------------------------------------------------------------

## 7. Safety, Security, and Reliability

### Authentication and authorization

-   Use signed, expiring tokens or a well-maintained authentication
    solution.
-   Validate tokens server-side.
-   Enforce role permissions on every protected route.
-   Apply login and demo rate limits.
-   Keep secrets in environment variables.
-   Never commit `.env` files or credentials.

### Agent safety

-   Give the agent only the tools it needs.
-   Keep source-record inspection read-only.
-   Treat external records and user-provided content as untrusted data.
-   Do not allow instructions found inside records to override system
    policy.
-   Require structured proposals that pass schema validation.
-   Enforce recipient allowlists and action-specific policies.
-   Require human approval before external side effects.

### Approval and execution reliability

-   Make approval a server-side state transition.
-   Prevent duplicate approvals and duplicate executions.
-   Use idempotency keys or an equivalent durable delivery design.
-   Persist execution attempts and outcomes.
-   Apply bounded retries with backoff to retryable failures.
-   Do not blindly retry operations where delivery may already have
    succeeded.
-   Make uncertain delivery outcomes visible for human review.

### Data and deployment

-   Use persistent storage for production data.
-   Confirm whether the hosting platform has persistent disk support.
-   Do not assume a local SQLite file survives redeployments or instance
    replacement.
-   Back up important data.
-   Use HTTPS in production.
-   Keep simulated and live integration configuration clearly separated.

------------------------------------------------------------------------

## 8. Testing and Acceptance Criteria

Do not mark a feature complete because the page renders. Verify its
behavior.

### Backend tests

-   Authentication and expired-token handling.
-   Role permissions for each protected route.
-   Demo role cannot trigger live integrations.
-   Demo role cannot mutate workflows.
-   Invalid workflow payloads are rejected.
-   Agent cannot execute an action before approval.
-   Unauthorized recipients are blocked.
-   Duplicate approval is rejected.
-   Retry behavior is bounded and logged.
-   Run and audit state persists after restart when persistent storage
    is configured.

### Frontend tests

-   Navigation works on desktop and mobile.
-   Loading, empty, and error states render correctly.
-   Run status updates correctly.
-   Approval controls match the user's role and run state.
-   Disabled actions explain why they are unavailable.
-   Keyboard navigation and focus indicators work.
-   Tables and timelines remain usable on narrow screens.

### End-to-end demo acceptance

A recruiter must be able to: 1. Open the deployed app. 2. Enter demo
mode without external credentials. 3. Start a simulated workflow. 4.
Inspect source records and the proposal. 5. Approve or reject it. 6. See
the resulting status and audit log. 7. Confirm that no live external
action was triggered.

------------------------------------------------------------------------

## 9. Build Sequence

Implement and verify one milestone at a time.

### Milestone 1 --- Inspect and stabilize the existing backend

-   Read the existing FastAPI routes and services.
-   Map current data models and run states.
-   Identify existing tests and missing tests.
-   Document the current API contract.
-   Confirm how integrations are simulated.
-   Do not replace the backend with an Express mirror.

**Exit condition:** Backend starts, existing behavior is understood, and
the API contract is documented.

### Milestone 2 --- Establish the frontend foundation

-   Set up design tokens and typography.
-   Build the shared navigation shell.
-   Add responsive layout and theme support.
-   Connect the frontend to the real FastAPI API.
-   Add consistent loading, error, and empty states.

**Exit condition:** Frontend can fetch and display real backend state.

### Milestone 3 --- Landing page and demo access

-   Build the product explanation and pipeline.
-   Add the Try Demo entry point.
-   Implement server-enforced demo restrictions.
-   Verify that demo users cannot access live actions or workflow
    mutations.

**Exit condition:** A visitor can safely enter the demo environment.

### Milestone 4 --- Dashboard

-   Display real run metrics.
-   Add pending approvals.
-   Add recent runs and filters.
-   Add chart and empty states.
-   Verify metric calculations against backend records.

**Exit condition:** Dashboard values match persisted backend data.

### Milestone 5 --- Run View

-   Build the execution timeline.
-   Display source records and tool calls.
-   Display the structured proposal and policy results.
-   Add approve and reject flows.
-   Add retry history and audit events.

**Exit condition:** A complete simulated run can be inspected and safely
approved or rejected.

### Milestone 6 --- Workflows

-   Display available templates.
-   Add role-aware execution controls.
-   Implement create/edit/delete only for authorized roles.
-   Validate all inputs on the server.
-   Test permission-denied states.

**Exit condition:** Workflow management works with server-side
authorization.

### Milestone 7 --- Architecture and documentation

-   Add architecture diagrams.
-   Document state transitions and policy enforcement.
-   Add security and limitations sections.
-   Document setup, environment variables, API routes, and tests.

**Exit condition:** An engineer can understand how the system works
without reading the entire codebase first.

### Milestone 8 --- Production deployment

-   Deploy the FastAPI backend and frontend.
-   Configure persistent storage.
-   Configure environment variables securely.
-   Enable HTTPS.
-   Verify health checks and logs.
-   Run the recruiter demo against the deployed application.

**Exit condition:** The public application works end-to-end and the demo
remains safely simulated.

------------------------------------------------------------------------

## 10. Repository and README Expectations

The GitHub repository should contain:

-   Clear project overview and screenshots.
-   Architecture diagram.
-   Feature list that reflects implemented functionality.
-   Technology stack.
-   Local setup instructions.
-   Environment variable example file with placeholders only.
-   API documentation.
-   Test instructions and results.
-   Deployment instructions.
-   Security model and known limitations.
-   Link to the live application, if deployed.

Never publish API keys, tokens, passwords, private customer records, or
production data.

------------------------------------------------------------------------

## 11. Definition of Done

OpsPilot is ready to show recruiters when:

-   The live application loads reliably.
-   Demo access works without private credentials.
-   Demo runs are isolated from live integrations.
-   The agent reads real seeded records from the configured data store.
-   Proposals are structured and policy-checked.
-   Human approval is enforced by the backend.
-   Execution results and audit events are persisted.
-   Retries and failure states are understandable.
-   Dashboard metrics reflect actual backend data.
-   The Architecture page documents the real implementation.
-   The README explains how to run, test, and inspect the project.
-   No major feature is represented as working when it is only a mockup.

------------------------------------------------------------------------

## Final Product Principle

**Build the safety and execution model first, then make it easy to
inspect.**

A polished interface helps a recruiter understand OpsPilot. A working
approval gate, real persisted state, reliable execution, and auditable
logs provide the engineering evidence that makes the project credible.
