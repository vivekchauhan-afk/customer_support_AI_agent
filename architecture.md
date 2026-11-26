# System Architecture Documentation
## DevSecOps E-Commerce AI Support & Refund Management System

This document details the multi-layered full-stack architecture combining a **React.js (Vite + TypeScript + Tailwind CSS)** frontend, a **Python FastAPI** backend, an **Autonomous AI Support Agent with RAG**, a **PII Privacy Shield**, and **Zero-Trust Server-Side Guardrails**.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientLayer ["1. React.js Presentation Layer (Vite + TypeScript + Tailwind)"]
        APP["App.tsx (Auth Context, Role Router, State)"]
        API_CLIENT["api/client.ts (Typed REST Client + JWT Bearer)"]
        CUST_UI["Customer Views<br>(OrdersView, ChatWidget, RefundsTracker, NewTicketModal)"]
        STAFF_UI["Staff Views<br>(EscalationReview, StaffTicketsView, Audit Trail)"]
    end

    subgraph SecurityLayer ["2. FastAPI Security, RBAC & PII Shield"]
        JWT["JWT Bearer Auth (HS256) & Bcrypt Hashing"]
        RBAC["Role-Based Access Control (customer | support_agent | admin)"]
        TENANT["Cross-Tenant Ownership Isolation (403 Forbidden)"]
        PII["PII Redaction Engine (backend/app/pii.py)<br>Cards, Phones, PAN, Aadhaar, UPI, Emails, Secrets"]
        LOG["Structured JSON Privacy Logger (backend/app/logger.py)"]
    end

    subgraph APILayer ["3. FastAPI REST Services & Static Host"]
        AUTH_R["/api/v1/auth"]
        ORD_R["/api/v1/orders"]
        TCK_R["/api/v1/tickets"]
        CHAT_R["/api/v1/chat"]
        REF_R["/api/v1/refunds"]
        ESC_R["/api/v1/escalations"]
        STATIC["Compiled React SPA (frontend/dist -> /)"]
    end

    subgraph AgentLayer ["4. AI Agent, RAG & Tool Calling"]
        INJ["Prompt Injection Guardrail"]
        ORCH["Autonomous Decision Loop (agent.py)"]
        RAG["Policy RAG Engine (rag.py -> policy.md)"]
        T1["Tool: get_order_details"]
        T2["Tool: search_return_policy"]
        T3["Tool: process_refund"]
        T4["Tool: escalate_to_human"]
    end

    subgraph BusinessLayer ["5. Server-Side Business Invariants"]
        WIN["Category Return Windows (1–30 Days)"]
        LIMIT["₹5,000 Auto-Approval Threshold"]
        IDEM["Idempotency Key & Duplicate Preventer (409)"]
        AUDIT["Immutable Audit Trail Recorder"]
    end

    subgraph DataLayer ["6. Persistence Layer"]
        DB[(PostgreSQL 15 / SQLite)]
        T_U[("users")]
        T_O[("orders")]
        T_T[("tickets")]
        T_M[("messages")]
        T_R[("refunds")]
        T_E[("escalations")]
        T_A[("audit_logs")]
    end

    APP --> CUST_UI & STAFF_UI
    CUST_UI & STAFF_UI --> API_CLIENT
    API_CLIENT -->|REST + Bearer JWT| JWT
    JWT --> RBAC --> TENANT --> APILayer
    APILayer <--> PII
    APILayer --> LOG

    CHAT_R --> ORCH
    ORCH --> INJ
    ORCH --> T1 & T2 & T3 & T4
    T2 --> RAG
    T3 --> BusinessLayer
    T4 --> BusinessLayer
    REF_R --> BusinessLayer
    ESC_R --> AUDIT

    APILayer --> DataLayer
    BusinessLayer --> DataLayer
```

---

## 2. React.js Frontend Component Architecture

The frontend is built as a modular **React 18 + TypeScript** Single-Page Application powered by **Vite** and **Tailwind CSS**:

```text
frontend/
├── index.html                      # Vite HTML entry mounting <div id="root">
├── package.json                    # React 18, Vite 5, TypeScript, Tailwind, Lucide icons
├── vite.config.ts                  # Dev server (:5173) + /api/v1 proxy to FastAPI (:8000)
├── Dockerfile                      # Multi-stage Node build -> Nginx static host
└── src/
    ├── main.tsx                    # ReactDOM root mount
    ├── App.tsx                     # Root shell, JWT persistence, role-based tabs
    ├── index.css                   # Tailwind base + custom scrollbar styles
    ├── types/index.ts              # Strict TypeScript interfaces matching Pydantic schemas
    ├── api/client.ts               # Centralized fetch wrapper with Bearer auth & error parser
    └── components/
        ├── AuthModal.tsx           # Sign-In & Registration modal with validation
        ├── NewTicketModal.tsx      # Ticket creation modal with optional Order dropdown
        ├── OrdersView.tsx          # Responsive customer order cards + Refund trigger
        ├── ChatWidget.tsx          # Multi-turn AI/Staff chat, quick test pills, tool badges
        ├── RefundsTracker.tsx      # 4-step visual refund progress stepper
        ├── EscalationReview.tsx    # Staff queue for Approve / Reject / Request Info
        └── StaffTicketsView.tsx    # Search/filter tickets (masked PII) + Audit Trail viewer
```

### Dual Serving Topology
1. **Development Mode**: Run Vite (`npm run dev` on `:5173`) with HMR while `vite.config.ts` proxies `/api/v1/*` and `/health` to FastAPI (`:8000`).
2. **Unified Production Mode**: Vite compiles static assets into `frontend/dist/` (also synced to `backend/public/`). FastAPI mounts `/assets` and serves `index.html` directly at `http://localhost:8000/`.

---

## 3. End-to-End Request, PII & AI Execution Flow

```mermaid
sequenceDiagram
    actor Customer
    participant React as React.js SPA (ChatWidget)
    participant API as FastAPI Chat Router
    participant PII as PII Redaction Engine
    participant Agent as AI Support Agent
    participant RAG as Policy RAG (policy.md)
    participant RefundSvc as Server Refund Engine
    participant DB as Database (PostgreSQL/SQLite)
    actor Staff as Support Staff

    Customer->>React: Sends message ("Refund ORD-1002, card 4111-2222-3333-4444")
    React->>API: POST /api/v1/chat/{ticket_id}/message (Bearer JWT)
    API->>PII: redact_pii(message)
    PII-->>API: "Refund ORD-1002, card [REDACTED_CARD_****4444]"
    API->>DB: Persist scrubbed customer message

    API->>Agent: process_message(sanitized_message, ticket, customer)
    Agent->>Agent: Check Prompt Injection patterns
    alt Prompt Injection Detected
        Agent->>DB: Insert security_alert into audit_logs
        Agent-->>API: Return Security Alert (0 tools called)
    else Missing Order ID
        Agent-->>API: Prompt customer for Order ID (0 tools called)
    else Valid Order Intent
        Agent->>DB: Tool: get_order_details(order_id) + Ownership check
        Agent->>RAG: Tool: search_return_policy(category)
        Agent->>RefundSvc: Tool: process_refund(order_id, amount, reason)
        RefundSvc->>RefundSvc: Check status, delivery_date, window, idempotency
        alt Amount <= ₹5,000 and Eligible
            RefundSvc->>DB: Refund ('approved'), Ticket ('resolved'), AuditLog
            RefundSvc-->>Agent: Auto-approved
        else Amount > ₹5,000
            RefundSvc->>DB: Refund ('escalated'), Escalation ('pending'), AuditLog
            RefundSvc-->>Agent: Escalated for human approval
        end
        Agent-->>API: Reply + executed tool trace
    end
    API->>DB: Save AI response
    API-->>React: ChatResponse (rendered with tool badges & updated status)

    opt High-Value Escalation Review
        Staff->>React: Opens EscalationReview.tsx
        React->>API: GET /api/v1/escalations
        Staff->>React: Submits Approve / Reject + Internal Note
        React->>API: POST /api/v1/escalations/{id}/decision
        API->>DB: Update Escalation, Refund, Ticket, AuditLog
    end
```

---

## 4. Security, Privacy & Observability Layers

1. **Authentication & RBAC (`backend/app/auth.py`)**:
   - Passwords hashed with `bcrypt` salts.
   - Stateless `HS256` JWT tokens with 24-hour expiration.
   - Route-level dependencies (`get_current_user`, `require_role`) isolate `customer` vs `support_agent`/`admin` privileges.
2. **PII Redaction & Masking (`backend/app/pii.py`)**:
   - Strips payment cards, Indian PAN/Aadhaar IDs, phone numbers, UPI handles, emails, and bearer secrets before storing messages, ticket descriptions, refund reasons, or escalation notes.
   - Masks customer identity (`Alice S.`, `a***@example.com`) on staff-facing ticket endpoints.
3. **Structured JSON Logging (`backend/app/logger.py`)**:
   - Middleware logs every HTTP request (`method`, `path`, `status_code`, `duration_ms`) as structured JSON with automated PII/secret scrubbing.
4. **Zero-Trust Refund Authority (`backend/app/routers/refunds.py`)**:
   - The React UI and AI agent never decide refund eligibility. Only the Python backend validates ownership, category windows, idempotency, and the ₹5,000 threshold.
5. **Groq LLM (`openai/gpt-oss-120b`) & Deterministic Fallback (`backend/app/agent.py`)**:
   - When `GROQ_API_KEY` is provided in `.env`, the agent runs multi-turn function calling via Groq over PII-scrubbed conversation history. If offline or unconfigured, it seamlessly falls back to the deterministic engine.
