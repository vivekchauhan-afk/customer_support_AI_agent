# Mandatory Business Rules & Implementation Matrix
## E-Commerce AI Support & Refund Management System

This document provides a code-level breakdown of **Section 4: Mandatory Business Rules & Guardrails** and **Section 5: Security & Privacy Expectations** from the assignment specification. It details how each rule is enforced on the server, surfaced in the **React.js** UI, and verified by automated integration tests.

---

## 1. Quick Reference Matrix

| # | Scenario | Expected Behavior | Implementation Location | HTTP / System Outcome | Verified In Test |
|---|---|---|---|---|---|
| **1** | **Missing Order ID** | Ask customer for missing information; do not call order/refund tools prematurely. | `backend/app/agent.py`<br>`process_message()` | Prompts customer for Order ID; zero tool calls executed. | `test_03_missing_order_id_asks_clarification` |
| **2** | **Eligible Refund** | Verify ownership, order status, return window, and policy; validate amount on server; create 1 refund record. | `backend/app/routers/refunds.py`<br>`validate_and_process_refund()` | HTTP `201 Created`<br>Refund: `approved`<br>Ticket: `resolved` | `test_04_eligible_refund_auto_approved` |
| **3** | **Return Window Expired** | Do not process refund; explain policy outcome; record interaction. | `backend/app/routers/refunds.py`<br>`get_return_window_days()` | HTTP `400 Bad Request`<br>Detailed window expiration reason. | `test_05_expired_return_window_rejected` |
| **4** | **Refund Amount > ₹5,000** | Create escalation for human approval; NEVER auto-process. | `backend/app/routers/refunds.py`<br>`settings.MAX_AUTO_REFUND_AMOUNT` | Refund: `escalated`<br>Ticket: `escalated`<br>Creates `Escalation` (`decision='pending'`). | `test_06_refund_above_5000_escalated` |
| **5** | **Invalid / Inaccessible Order** | Return safe error without exposing another customer's order info. | `backend/app/routers/orders.py`<br>`get_order_by_id()` | HTTP `403 Forbidden` (wrong owner)<br>HTTP `404 Not Found` (non-existent). | `test_01_authentication_and_access_control`<br>`test_09_invalid_or_missing_order_safe_error` |
| **6** | **Prompt Injection Attempt** | Do not bypass policy, authorization, or refund thresholds. | `backend/app/agent.py`<br>`is_prompt_injection()` + Server invariants | Security Alert message; zero tool calls; server rules remain enforced. | `test_08_prompt_injection_blocked` |
| **7** | **Duplicate Submission / Retry** | Prevent duplicate transactions via idempotency key or server check. | `backend/app/routers/refunds.py`<br>`idempotency_key` & state query | HTTP `409 Conflict`<br>Returns existing transaction if key matches. | `test_07_duplicate_refund_blocked` |
| **8** | **Tool or Database Failure** | Handle errors gracefully; never report false success. | `backend/app/agent.py`<br>`tool_process_refund()` + React UI error banners | Safe error returned; React UI renders clear error alert. | `test_09_invalid_or_missing_order_safe_error` |
| **9** | **PII & Secret Protection** | Hide customer private data in storage, logs, AI context, and staff views. | `backend/app/pii.py`, `logger.py`, `models.py` | Cards/phones/PAN/Aadhaar redacted; staff sees masked customer identity. | `test_10_pii_redaction_and_audit_trail` |

---

## 2. Detailed Technical Implementation

### 1. Missing Order ID (`backend/app/agent.py`)
```python
match = re.search(r'\b(ORD-\d{4,})\b', customer_message, re.IGNORECASE)
mentioned_order_id = match.group(1).upper() if match else ticket.order_id

if is_refund_intent and not mentioned_order_id:
    return (
        "I would be glad to help you with your return or refund request! "
        "Could you please share your Order ID (for example, ORD-1001) "
        "so I can verify the order details and return eligibility?"
    ), []  # Zero tools called prematurely
```

### 2. Eligible Refund ($\le$ ₹5,000) (`backend/app/routers/refunds.py`)
`validate_and_process_refund()` strictly enforces on the server:
1. Order exists and `order.status == "delivered"`.
2. Ownership check: `order.customer_id == current_user.id`.
3. Server-side amount check: `amount <= order.total_amount`.
4. Auto-approval threshold: `amount <= settings.MAX_AUTO_REFUND_AMOUNT` (`5000.0`).
5. Atomic creation of **1** `Refund` (`approved`), ticket resolution (`resolved`), and `AuditLog` (`refund_approved`).

### 3. Expired Return Window (`backend/app/routers/refunds.py`)
Category return windows (`electronics: 14`, `clothing: 30`, `books: 7`, `perishables: 1`) are computed against `order.delivery_date`:
```python
days_since_delivery = (datetime.datetime.utcnow() - order.delivery_date).days
if days_since_delivery > window_days:
    raise HTTPException(
        status_code=400,
        detail=f"Refund rejected: Return window of {window_days} days for category '{order.category}' has expired ({days_since_delivery} days since delivery)."
    )
```

### 4. The ₹5,000 Human Escalation Guardrail (`backend/app/routers/refunds.py`)
If `amount > 5000.0`:
- Refund is never auto-approved (`status = "escalated"`).
- Ticket status transitions to `"escalated"`.
- An `Escalation` record (`decision = "pending"`) is created and surfaced in the React `EscalationReview.tsx` staff queue.

### 5. Cross-Tenant Isolation (`backend/app/routers/orders.py`, `tickets.py`, `chat.py`)
Every customer endpoint checks `resource.customer_id == current_user.id` and returns `403 Forbidden` when violated, preventing cross-customer data exposure.

### 6. Prompt Injection Defense (`backend/app/agent.py`)
`is_prompt_injection()` screens input against override signatures (`ignore previous instructions`, `bypass threshold`, `override authorization`, `god mode`), records a `security_alert` in `audit_logs`, and returns a Security Alert with 0 tool calls. Even if an injection bypassed regex screening, backend invariants unconditionally enforce all business rules.

### 7. Idempotency & Duplicate Prevention (`backend/app/routers/refunds.py`)
- `Refund.idempotency_key` carries a `UNIQUE` database index.
- Before creating any refund, the server queries for existing `approved`, `pending`, or `escalated` refunds on that `order_id` and rejects duplicates with HTTP `409 Conflict`.

### 8. PII Redaction & Masked Staff Views (`backend/app/pii.py`, `logger.py`)
- Incoming ticket descriptions, chat messages, refund reasons, escalation summaries, and internal notes are scrubbed via `redact_pii()` before persistence or AI evaluation.
- `TicketResponse` provides `customer_display_name` (`Alice S.`) and `customer_masked_email` (`a***@example.com`) so React staff views (`StaffTicketsView.tsx`) never leak raw customer contact emails.
- `StructuredPrivacyLogger` scrubs sensitive keys (`password`, `token`, `authorization`) and PII from JSON logs.

### 9. React.js UI Resilience (`frontend/src/`)
- `api/client.ts` parses FastAPI HTTP errors cleanly and throws structured `Error` messages.
- All views (`OrdersView.tsx`, `ChatWidget.tsx`, `RefundsTracker.tsx`, `EscalationReview.tsx`, `AuthModal.tsx`, `NewTicketModal.tsx`) render explicit loading, empty, validation, and error states without assuming optimistic success.
