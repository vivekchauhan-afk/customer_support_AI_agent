# DevSecOps E-Commerce AI Support & Refund Management System

An enterprise-ready, full-stack customer support and automated refund platform powered by **React.js (Vite + TypeScript + Tailwind CSS)**, **Python FastAPI**, an autonomous **AI Support Agent**, **Retrieval-Augmented Generation (RAG)** policy search, **PII Privacy & Redaction Shield**, strict **server-side business guardrails**, and **Role-Based Access Control (RBAC)**.

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| **[architecture.md](./architecture.md)** | Full-stack React.js + FastAPI architecture, component tree, and sequence diagrams. |
| **[schema_relation.md](./schema_relation.md)** | Database ER diagram, table definitions, foreign keys, indexes, and seed data details. |
| **[API_documentation.md](./API_documentation.md)** | Complete REST API reference, React API client mappings, plus **Swagger** & **ReDoc** links. |
| **[MANDATORY_BUSINESS_RULES.md](./MANDATORY_BUSINESS_RULES.md)** | Implementation matrix & code-level proof for all business rules and security guardrails. |
| **[INTERVIEW_PREP.md](./INTERVIEW_PREP.md)** | Technical interview walkthrough, architectural defense Q&A, and live demo script. |
| **[openapi.json](./openapi.json)** | Exported OpenAPI 3.1 schema (importable directly into Postman / Insomnia). |

---

## 1. Key Engineering Highlights

- **Modern React.js SPA (`frontend/`)**:
  - Built with **React 18**, **TypeScript**, **Vite**, and **Tailwind CSS** (`src/App.tsx`, `src/api/client.ts`, and modular components under `src/components/`).
  - **Dedicated Route Separation**:
    - **Customer Complaint & Support Routes**: `/complaints` (Complaint Panel & AI Chat), `/orders` (Orders Dashboard), `/refunds` (4-Step Refund Tracker).
    - **Admin / Support Staff Routes**: `/admin` (Escalation Review Queue), `/admin/tickets` (All Complaints & Audit Trail), `/admin/inspect` (Ticket Inspector & Staff Chat) — guarded against non-staff users on both React UI and FastAPI RBAC.
  - Compiles to static assets served directly by FastAPI at `/` with SPA catch-all routing (`frontend/dist` / `backend/public`) or runs via Vite HMR (`http://localhost:5173`).
- **Autonomous AI Support Agent (`backend/app/agent.py`)**:
  - Multi-turn reasoning loop orchestrating `get_order_details`, `search_return_policy`, `process_refund`, and `escalate_to_human`.
  - Dual-mode design: uses **Groq (`openai/gpt-oss-120b`)** function calling when `GROQ_API_KEY` is configured (`LLM_PROVIDER="groq"` or `"auto"`), with automatic fallback to a zero-cost deterministic engine for offline evaluation and CI/CD.
- **RAG Policy Retrieval (`backend/app/rag.py`, `backend/app/policy.md`)**:
  - Inspectable markdown return policy segmented by product category (Electronics: 14d, Clothing: 30d, Books: 7d, Perishables: 1d).
- **PII Redaction & Privacy Shield (`backend/app/pii.py`, `backend/app/logger.py`)**:
  - Automatically scrubs credit/debit cards, phone numbers, Aadhaar, PAN, UPI IDs, emails, and bearer secrets from customer messages, ticket descriptions, escalation summaries, and structured JSON logs.
  - Masks customer names and emails in support staff views (`Alice S.`, `a***@example.com`).
- **Zero-Trust Server-Side Guardrails (`backend/app/routers/refunds.py`)**:
  - **₹5,000 Escalation Threshold**: Refunds `> ₹5,000` are never auto-approved; they automatically create a human review `Escalation`.
  - **Cross-Tenant Isolation**: Customers accessing another user's order or ticket receive `403 Forbidden`.
  - **Idempotency & Duplicate Prevention**: Prevents double-refunds via unique `idempotency_key` and state checks (`409 Conflict`).
  - **Prompt Injection Defense**: Pattern-based ingress filtering + immutable server-side validation.
- **Immutable Audit Trail (`AuditLog`)**:
  - Records refund approvals, escalations, staff decisions, and prompt injection alerts without raw PII or secrets.

---

## 2. System Architecture Overview

```mermaid
flowchart LR
    ReactUI["React.js SPA (Vite + TypeScript + Tailwind)<br>Orders | AI Chat | Refund Tracker | Staff Queue"] -->|Bearer JWT| Auth["JWT Auth & RBAC"]
    Auth --> PII["PII Redaction & Structured Logger"]
    PII --> API["FastAPI REST APIs"]
    API --> Agent["AI Agent + Policy RAG"]
    Agent --> Guard["Server Business Guardrails<br>(Window, Ownership, ₹5,000 Rule, Idempotency)"]
    Guard --> DB[("PostgreSQL 15 / SQLite<br>Users, Orders, Tickets, Messages, Refunds, Escalations, AuditLogs")]
```

> See [architecture.md](./architecture.md) for the complete component tree and sequence diagrams, and [schema_relation.md](./schema_relation.md) for the Entity-Relationship Diagram.

---

## 3. Pre-Seeded Accounts & Test Data

The database initializes with realistic test data covering every rule:

| Email | Password | Role | Pre-Seeded Test Context |
| :--- | :--- | :--- | :--- |
| `alice@example.com` | `password123` | **Customer 1** | `ORD-1001` (₹2,499, 4d ago - auto-eligible)<br>`ORD-1002` (₹18,500, 6d ago - triggers >₹5,000 escalation)<br>`ORD-1003` (₹3,200, 25d ago - expired window)<br>`ORD-1004` (₹1,599, Clothing, 12d ago) |
| `bob@example.com` | `password123` | **Customer 2** | `ORD-2001` (₹899, Books - used for cross-tenant 403 test) |
| `support@example.com` | `agent123` | **Support Staff** | Escalation queue access, ticket inspector, audit logs, approve/reject controls |

---

## 4. Quickstart & Local Setup

### Prerequisites
- Python 3.10+
- Node.js 18+ (for React.js development / building)
- Docker & Docker Compose (optional, for PostgreSQL 15 containerized run)

### Environment Configuration
Copy `.env.example` to `.env` if customizing secrets or LLM keys (defaults work out-of-the-box with zero external keys):
```bash
cp .env.example .env
```

### Option A: Unified FastAPI Server (Serves Compiled React.js App + APIs)
1. **Install backend dependencies** (if needed):
   ```bash
   cd backend
   pip install -r requirements.txt
   ```
2. **Initialize Database & Seed Data**:
   ```bash
   python -m app.seed
   ```
3. **Start the FastAPI Application**:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
4. **Access the Application & API Docs**:
   - **React.js Web Application**: [http://localhost:8000/](http://localhost:8000/)
   - **Swagger UI (Interactive API Docs)**: [http://localhost:8000/docs](http://localhost:8000/docs)
   - **ReDoc (Reference API Docs)**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

### Option B: React.js Development Server (Vite HMR)
Run the React dev server alongside FastAPI (`uvicorn` on `:8000`):
```bash
cd frontend
npm install
npm run dev
```
Access the React dev server at [http://localhost:5173/](http://localhost:5173/) (proxies `/api/v1/*` to `http://127.0.0.1:8000`).
To rebuild the production React bundle:
```bash
npm run build
```

### Option C: Containerized Run (Docker + PostgreSQL 15)
```bash
docker compose up --build
```
Spins up PostgreSQL 15 (`5432`) and the non-root FastAPI container (`8000`) with automatic database initialization and seeding.

---

## 5. Automated Test Suite

The integration test suite verifies all **10 security, business, AI guardrail, and PII privacy scenarios**:

```bash
python backend/tests/test_scenarios.py
```

### Verified Scenarios:
- [x] **Test 1**: Customer authentication & RBAC cross-tenant isolation (`401`/`403`).
- [x] **Test 2**: Ticket creation & persistent multi-turn conversation history.
- [x] **Test 3**: Missing Order ID prompts clarification without premature tool execution.
- [x] **Test 4**: Eligible refund ($\le$ ₹5,000) validated on server and auto-approved.
- [x] **Test 5**: Expired return window rejected with clear policy explanation (`400`).
- [x] **Test 6**: Refund above ₹5,000 creates pending human `Escalation` (never auto-processed).
- [x] **Test 7**: Duplicate refund submission blocked via idempotency check (`409 Conflict`).
- [x] **Test 8**: Prompt injection attempt blocked by security shield without bypassing rules.
- [x] **Test 9**: Invalid/missing order IDs fail gracefully (`404`) without leaking data.
- [x] **Test 10**: PII redaction (cards, phones, PAN, Aadhaar, emails), masked staff views, and staff-only audit logs (`403` for customers).
- [x] **Test 11**: Groq LLM (`openai/gpt-oss-120b`) multi-step tool-calling integration & refund approval flow.
