# DevSecOps E-Commerce AI Support & Refund Management System

An enterprise-ready, full-stack customer support and automated refund platform featuring an autonomous **AI Support Agent**, **Retrieval-Augmented Generation (RAG)** policy search, **PII Privacy & Redaction Shield**, strict **server-side business guardrails**, **Role-Based Access Control (RBAC)**, and a **Support Staff Escalation Portal**.

---

## Documentation Index

| Document | Description |
| :--- | :--- |
| **[architecture.md](./architecture.md)** | System architecture, component layers, AI tool-calling orchestration, and sequence diagrams. |
| **[schema_relation.md](./schema_relation.md)** | Database ER diagram, table definitions, foreign keys, indexes, and seed data specification. |
| **[API_documentation.md](./API_documentation.md)** | Full REST API endpoint reference, payloads, status codes, plus **Swagger** & **ReDoc** links. |
| **[MANDATORY_BUSINESS_RULES.md](./MANDATORY_BUSINESS_RULES.md)** | Implementation matrix & code-level proof for every business rule and security guardrail. |
| **[INTERVIEW_PREP.md](./INTERVIEW_PREP.md)** | Technical interview walkthrough, architectural defense Q&A, and live demo script. |
| **[openapi.json](./openapi.json)** | Exported OpenAPI 3.1 schema (ready to import into Postman / Insomnia). |

---

## 1. Key Engineering Highlights

- **Autonomous AI Support Agent (`backend/app/agent.py`)**: Multi-turn reasoning loop deciding when to call `get_order_details`, `search_return_policy`, `process_refund`, and `escalate_to_human`. Includes a dual-mode engine (supports `GEMINI_API_KEY` / `OPENAI_API_KEY` and a zero-cost deterministic engine for offline evaluation).
- **RAG Policy Retrieval (`backend/app/rag.py`, `backend/app/policy.md`)**: Inspectable markdown return policy segmented by product category (Electronics: 14d, Clothing: 30d, Books: 7d, Perishables: 1d) and escalation thresholds.
- **PII Redaction & Privacy Shield (`backend/app/pii.py`, `backend/app/logger.py`)**:
  - Automatically scrubs credit/debit cards, phone numbers, Aadhaar, PAN, UPI IDs, emails, and bearer secrets from customer messages, ticket descriptions, escalation summaries, and structured JSON logs.
  - Masks customer names and emails in support staff views (`Alice S.`, `a***@example.com`).
- **Zero-Trust Server-Side Guardrails (`backend/app/routers/refunds.py`)**:
  - **₹5,000 Escalation Threshold**: Refunds `> ₹5,000` can never be auto-approved; they automatically create a human review `Escalation`.
  - **Cross-Tenant Isolation**: Customers accessing another customer's order or ticket are blocked with `403 Forbidden`.
  - **Idempotency & Duplicate Prevention**: Prevents double-refunds via unique `idempotency_key` and state checks (`409 Conflict`).
  - **Prompt Injection Defense**: Pattern-based ingress filtering + immutable server-side validation.
- **Immutable Audit Trail (`AuditLog`)**: Tracks refund approvals, escalations, staff decisions, and security alerts without logging raw PII or secrets.

---

## 2. System Architecture Overview

```mermaid
flowchart LR
    Client["Web UI (Customer & Staff)"] -->|Bearer JWT| Auth["JWT Auth & RBAC"]
    Auth --> PII["PII Redaction & Logger"]
    PII --> API["FastAPI REST APIs"]
    API --> Agent["AI Agent + Policy RAG"]
    Agent --> Guard["Server Business Guardrails<br>(Window, Ownership, ₹5,000 Rule, Idempotency)"]
    Guard --> DB[("PostgreSQL / SQLite<br>Users, Orders, Tickets, Messages, Refunds, Escalations, AuditLogs")]
```

> See [architecture.md](./architecture.md) for the complete sequence diagrams and component breakdown, and [schema_relation.md](./schema_relation.md) for the full Entity-Relationship Diagram.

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
- Node.js 18+ (Optional, only if running the standalone Next.js dev server)
- Docker & Docker Compose (Optional, for PostgreSQL containerized run)

### Environment Configuration
Copy `.env.example` to `.env` if customizing secrets or LLM keys (defaults work out-of-the-box with zero external keys):
```bash
cp .env.example .env
```

### Option A: Local Run (Fastest — Zero External Dependencies)
1. **Install backend dependencies** (if not already installed):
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
   - **Full Web Interface (Customer & Support Staff)**: [http://localhost:8000/](http://localhost:8000/)
   - **Swagger UI (Interactive API Docs)**: [http://localhost:8000/docs](http://localhost:8000/docs)
   - **ReDoc (Reference API Docs)**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

### Option B: Next.js Frontend Dev Server (Optional)
If you want to run the modular Next.js 14 React application alongside the FastAPI backend:
```bash
cd frontend
npm install
npm run dev
```
The Next.js app proxies `/api/v1/*` calls to `http://127.0.0.1:8000` (configured in `frontend/next.config.js`).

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
