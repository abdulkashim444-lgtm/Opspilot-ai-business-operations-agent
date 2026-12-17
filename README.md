# OpsPilot — AI Business Operations Agent

**AI proposes business actions. Humans hold the execution key.**

OpsPilot is an AI-powered business operations platform designed to automate repetitive business workflows through AI agents, tool calling, human approval gates, and execution monitoring.

It follows a controlled workflow:

**Trigger → AI analyzes data → Proposal → Human approval → Execution → Audit log**

The goal is to make business automation more efficient while keeping important decisions transparent, reviewable, and under human control.

## Key Features

- **AI-Powered Workflow Automation** — Analyze business records and generate structured action proposals.
- **Tool Calling** — Connect AI agents with business tools and workflow operations.
- **Human-in-the-Loop Approval** — Require approval before executing sensitive actions.
- **Role-Based Access Control (RBAC)** — Restrict access based on user permissions.
- **Execution Monitoring** — Track workflow runs and their status.
- **Retry Handling** — Handle eligible workflow failures with controlled retries.
- **Audit Logs** — Maintain a record of workflow activity and decisions.
- **Workflow Management** — Create, update, and manage automation workflows.

## Architecture

```text
                 User / Business Trigger
                           |
                           v
                    FastAPI Backend
                           |
                           v
                     AI Agent
                           |
                           v
                   Tool Execution Layer
                           |
                           v
                  Policy & Permission Check
                           |
                           v
                    Action Proposal
                           |
                           v
                  Human Approval Required
                           |
                    +------+------+
                    |             |
                  Reject        Approve
                    |             |
                    v             v
                Cancel Action  Execute Action
                                  |
                                  v
                              Audit Log
```

## Application Modules

| Module | Responsibility |
|---|---|
| Dashboard | Workflow activity, run metrics, pending approvals |
| Workflows | Create and manage automation workflows |
| Run Details | Inspect inputs, proposals, decisions, and execution |
| Approval System | Approve or reject proposed actions |
| Audit Logs | Review workflow activity and history |
| Architecture | Understand system design and security decisions |

## Technology Stack

Update this list to match the actual dependencies in your repository.

- **Backend:** Python, FastAPI
- **Frontend:** React / TypeScript
- **Database:** SQLite
- **AI:** LLM-based agent and tool-calling workflows
- **API:** REST
- **Version Control:** Git and GitHub

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/abdulkashim444-lgtm/Opspilot-ai-business-operations-agent.git
cd Opspilot-ai-business-operations-agent
```

### 2. Backend setup

```bash
python -m venv venv
```

Activate the environment:

**Windows**
```bash
venv\Scripts\activate
```

**macOS / Linux**
```bash
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the backend:

```bash
uvicorn app.main:app --reload
```

### 3. Frontend setup

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Use the frontend URL printed by your development server.

> Adjust the commands if your actual frontend directory or backend entry point differs.

## Security and Reliability

OpsPilot is designed around controlled automation:

- Server-side permission checks.
- Human approval before protected actions.
- Restricted demo access.
- Execution history and audit records.
- Controlled retries and duplicate-action protection.
- Environment variables for sensitive configuration.

## Demo

**Live Application:** Add your deployed application URL here.

**Demo Flow:**
1. Open the application.
2. Sign in using the demo access provided by the application.
3. Explore the dashboard.
4. Start an available workflow.
5. Inspect the generated proposal.
6. Approve or reject the proposed action.
7. Review the execution history and audit logs.

## Project Status

**Status:** Active Development

OpsPilot is being developed as a practical demonstration of AI agents, business workflow automation, backend engineering, and human-in-the-loop system design.

Some integrations or execution capabilities may be simulated or limited in demo mode. Check the application documentation for the currently supported functionality.

## Future Improvements

- Additional business integrations.
- More specialized AI agents.
- Advanced workflow scheduling.
- Improved monitoring and analytics.
- Expanded evaluation and reliability testing.

## Author

**Abdul Kasim**

- GitHub: https://github.com/abdulkashim444-lgtm
- Portfolio: https://abdul-kasim.lovable.app/

---

*Built to demonstrate practical AI automation with transparency, control, and accountability.*
