# Technical Interview Preparation & System Walkthrough Guide
## E-Commerce AI Support & Refund Management System

This guide prepares you for your technical interview and live demo walkthrough, covering the **React.js** frontend, **FastAPI** backend, **AI Support Agent & RAG**, **PII Privacy Shield**, and **Zero-Trust Business Guardrails**.

---

## 1. Executive Project Summary (60-Second Elevator Pitch)

> *"I built an enterprise-ready, full-stack customer support and automated refund platform using **React.js (Vite + TypeScript + Tailwind CSS)** on the frontend, **Python FastAPI** on the backend, and **PostgreSQL / SQLite** for relational persistence.*
>
> *The centerpiece is an autonomous **AI Support Agent** capable of multi-turn conversations, tool calling (`get_order_details`, `search_return_policy`, `process_refund`, `escalate_to_human`), and RAG policy retrieval over markdown documentation.*
>
> *What differentiates this from a basic chatbot is its **DevSecOps Zero-Trust Architecture**: the backend server—not the frontend or LLM—is the sole authority for eligibility, ownership checks, return window calculations, idempotency, and the ₹5,000 human escalation guardrail. It also features a **PII Redaction & Privacy Shield** that scrubs financial/identity PII from messages and logs, masks customer data in staff views, records an immutable audit trail, and passes a 10-scenario automated integration test suite."*

---

## 2. React.js Architecture Walkthrough

When asked *"How did you structure the frontend?"*:
- **Stack**: React 18 + TypeScript + Vite + Tailwind CSS + Lucide Icons.
- **State & Auth**: `App.tsx` manages JWT Bearer token persistence (`localStorage`), role-based routing (`customer` vs `support_agent`), and quick demo switching alongside full `AuthModal.tsx` Sign-In/Register forms.
- **Typed API Layer**: `src/api/client.ts` centralizes all REST requests to `/api/v1/*`, injects Authorization headers, and surfaces structured backend validation errors.
- **Modular Components**:
  - `OrdersView.tsx`: Displays customer orders and triggers pre-filled return tickets.
  - `ChatWidget.tsx`: Multi-turn live chat with timestamps, AI/Staff/Customer bubbles, quick scenario pills, tool execution badges (`get_order_details`, `search_return_policy`, `process_refund`), and staff status controls.
  - `RefundsTracker.tsx`: 4-step visual progress stepper (*Requested $\rightarrow$ Eligibility Check $\rightarrow$ Staff/Threshold Review $\rightarrow$ Settlement*).
  - `EscalationReview.tsx` & `StaffTicketsView.tsx`: Staff review queue for high-value refunds, ticket search/filtering with masked customer PII, and the immutable `AuditLog` viewer.

---

## 3. Top Technical Interview Q&A

### Q1: "Why must business rules live in the backend instead of the React frontend or the LLM?"
> *"Frontend checks are easily bypassed via curl or dev tools, and LLMs are probabilistic—vulnerable to prompt injection and hallucination. In our architecture, React renders state and validation feedback, and the AI agent orchestrates tool calls, but `validate_and_process_refund()` in `backend/app/routers/refunds.py` enforces every invariant deterministically: JWT ownership, `delivered` status, category return windows, idempotency (`409 Conflict`), and the ₹5,000 escalation threshold."*

### Q2: "How do you protect customer PII across the application?"
> *"We enforce privacy across three layers (`backend/app/pii.py` & `logger.py`):*
> *1. **Ingress Scrubbing**: Ticket descriptions, chat messages, refund reasons, and escalation notes pass through `redact_pii()` to strip credit cards, phone numbers, PAN, Aadhaar, UPI IDs, emails, and tokens before DB storage or LLM processing.*
> *2. **Masked Operational Views**: Support staff see `customer_display_name` (`Alice S.`) and `customer_masked_email` (`a***@example.com`) rather than raw private emails.*
> *3. **Privacy-Safe Structured Logging**: `privacy_audit_middleware` and `StructuredPrivacyLogger` emit JSON logs scrubbed via `redact_dict()` so secrets and PII never reach log files."*

### Q3: "How does your system prevent duplicate refunds?"
> *"We use both a unique database constraint on `Refund.idempotency_key` and a transactional state query that checks for any existing `approved`, `pending`, or `escalated` refund on the same `order_id`, returning HTTP `409 Conflict` if a duplicate is attempted."*

### Q4: "How does your AI agent work with live LLMs while remaining testable offline?"
> *"The agent implements a dual-mode architecture (`backend/app/agent.py`). When `GROQ_API_KEY` is configured in `.env`, it executes a multi-step **Groq (`openai/gpt-oss-120b`)** function-calling loop over the 4 tools (`get_order_details`, `search_return_policy`, `process_refund`, `escalate_to_human`) using PII-scrubbed conversation history. If no API key is set (or in offline CI/CD), it automatically falls back to our deterministic local engine with zero external cost and 100% test reproducibility."*

---

## 4. Live Interview Demo Commands

```bash
# 1. Run all 10 integration tests (~2 seconds)
python backend/tests/test_scenarios.py

# 2. Build React.js production bundle (optional if modifying frontend)
cd frontend && npm run build

# 3. Start unified FastAPI + React.js server
cd backend
python -m app.seed
uvicorn app.main:app --reload --port 8000

# 4. Open in browser:
# - React App: http://localhost:8000/
# - Swagger Docs: http://localhost:8000/docs
# - ReDoc: http://localhost:8000/redoc
```
