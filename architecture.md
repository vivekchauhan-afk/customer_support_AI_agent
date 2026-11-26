# System Architecture Documentation
## DevSecOps E-Commerce AI Support & Refund Management System

This document details the multi-layered system architecture, component responsibilities, AI agent orchestration flow, PII privacy boundaries, and human-review escalation pipeline.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Presentation / Client Layer"]
        CP["Customer Portal<br>(Orders, Tickets, Live AI Chat, Refund Tracker)"]
        SP["Support Staff Portal<br>(Escalation Queue, Ticket Inspector, Audit Trail)"]
    end

    subgraph SecurityLayer ["2. Security, RBAC & PII Shield"]
        JWT["JWT Bearer Auth (HS256) & Bcrypt Hashing"]
        RBAC["Role-Based Access Control (customer | support_agent | admin)"]
        TENANT["Cross-Tenant Ownership Isolation (403 Forbidden)"]
        PII["PII Redaction Engine (backend/app/pii.py)<br>Cards, Phones, PAN, Aadhaar, Emails, Secrets"]
        LOG["Structured JSON Privacy Logger (backend/app/logger.py)"]
    end

    subgraph APILayer ["3. FastAPI REST Services"]
        AUTH_R["/api/v1/auth"]
        ORD_R["/api/v1/orders"]
        TCK_R["/api/v1/tickets"]
        CHAT_R["/api/v1/chat"]
        REF_R["/api/v1/refunds"]
        ESC_R["/api/v1/escalations"]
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
        WIN["Category Return Windows (1-30 Days)"]
        LIMIT["₹5,000 Auto-Approval Threshold"]
        IDEM["Idempotency Key & Duplicate Preventer (409)"]
        AUDIT["Immutable Audit Trail Recorder"]
    end

    subgraph DataLayer ["6. Persistence Layer"]
        DB[(PostgreSQL / SQLite)]
        T_U[("users")]
        T_O[("orders")]
        T_T[("tickets")]
        T_M[("messages")]
        T_R[("refunds")]
        T_E[("escalations")]
        T_A[("audit_logs")]
    end

    CP & SP -->|HTTPS / REST + Bearer JWT| JWT
    JWT --> RBAC --> TENANT
    TENANT --> APILayer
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

## 2. End-to-End Request & AI Agent Execution Flow

```mermaid
sequenceDiagram
    actor Customer
    participant UI as Web Frontend
    participant API as FastAPI Chat Router
    participant PII as PII Redaction Layer
    participant Agent as AI Support Agent
    participant RAG as Policy RAG (policy.md)
    participant RefundSvc as Server Refund Engine
    participant DB as Database (SQLite/PostgreSQL)
    actor Staff as Support Staff

    Customer->>UI: Sends message ("Refund ORD-1002, card 4111-2222-3333-4444")
    UI->>API: POST /api/v1/chat/{ticket_id}/message (JWT)
    API->>PII: Scrub sensitive PII (cards, phones, PAN, Aadhaar)
    PII-->>API: "Refund ORD-1002, card [REDACTED_CARD_****4444]"
    API->>DB: Persist scrubbed customer message

    API->>Agent: process_message(sanitized_message, ticket, customer)
    Agent->>Agent: Check Prompt Injection patterns
    alt Prompt Injection Detected
        Agent->>DB: Record security_alert in audit_logs
        Agent-->>API: Return Security Alert (0 tools called)
    else Missing Order ID
        Agent-->>API: Ask customer for Order ID (0 tools called)
    else Valid Order Intent
        Agent->>DB: Tool: get_order_details(order_id) + Ownership check
        Agent->>RAG: Tool: search_return_policy(category)
        Agent->>RefundSvc: Tool: process_refund(order_id, amount, reason)
        RefundSvc->>RefundSvc: Verify status, delivery_date, window, idempotency
        alt Amount <= ₹5,000 and Eligible
            RefundSvc->>DB: Create Refund (status='approved'), Ticket ('resolved'), AuditLog
            RefundSvc-->>Agent: Auto-approved
        else Amount > ₹5,000
            RefundSvc->>DB: Create Refund ('escalated'), Escalation ('pending'), AuditLog
            RefundSvc-->>Agent: Escalated for human approval
        end
        Agent-->>API: Return natural language decision + tools trace
    end
    API->>DB: Save AI response
    API-->>UI: Return ChatResponse

    opt High-Value Escalation Review
        Staff->>UI: Opens Escalation Queue
        UI->>API: GET /api/v1/escalations
        Staff->>UI: Clicks Approve / Reject + Internal Note
        UI->>API: POST /api/v1/escalations/{id}/decision
        API->>DB: Update Escalation, Refund, Ticket, AuditLog
    end
```

---

## 3. Core Architectural Layers

1. **Client Layer (`frontend/`)**:
   - **Integrated Web App**: Served directly by FastAPI at `/` (`frontend/public/index.html`) for instant zero-build evaluation.
   - **Next.js 14 React App**: Modular TypeScript components (`ChatWidget.tsx`, `EscalationReview.tsx`, `src/app/page.tsx`) with Tailwind CSS.
2. **Security, RBAC & PII Shield (`backend/app/auth.py`, `pii.py`, `logger.py`)**:
   - Stateless `HS256` JWT authentication with `bcrypt` password hashing.
   - Strict tenant isolation: customers can only access records where `customer_id == current_user.id`.
   - Ingress/egress PII scrubber strips cards, Aadhaar, PAN, phone numbers, UPI IDs, and bearer secrets before DB persistence, AI reasoning, or structured JSON logging.
   - Staff views automatically mask customer identifiers (`Alice S.`, `a***@example.com`).
3. **AI Support Agent & RAG (`backend/app/agent.py`, `rag.py`, `policy.md`)**:
   - Dual-mode reasoning engine: supports external LLMs (`GEMINI_API_KEY` / `OPENAI_API_KEY`) and a zero-cost deterministic local agent for CI/CD and offline evaluation.
   - Keyword/section-based RAG over inspectable markdown (`policy.md`).
4. **Server-Side Business Authority (`backend/app/routers/refunds.py`)**:
   - Zero-trust enforcement: the LLM cannot bypass ownership checks, return window calculations, duplicate protections (`409 Conflict`), or the ₹5,000 escalation rule.
5. **Deployment (`Dockerfile`, `docker-compose.yml`)**:
   - Non-root container execution (`appuser`), healthchecks, and PostgreSQL 15 multi-container orchestration.
