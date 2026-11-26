# REST API Documentation
## DevSecOps E-Commerce AI Support & Refund Management System

All backend REST endpoints are prefixed with `/api/v1` and protected by **JWT Bearer Authentication** (`Authorization: Bearer <token>`).

---

## Interactive API Documentation & Exported Spec

When the backend server is running (`uvicorn app.main:app --reload --port 8000`), full interactive documentation is automatically available:

- **Swagger UI (Interactive Explorer)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc (Clean Reference View)**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Live OpenAPI JSON Schema**: [http://localhost:8000/openapi.json](http://localhost:8000/openapi.json)
- **Offline Exported OpenAPI 3.1 File**: [openapi.json](file:///c:/oaAssign/openapi.json) (Importable directly into Postman or Insomnia)

---

## 1. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register`
Register a new customer or support agent account. Returns a signed JWT token.
- **Auth Required**: No
- **Request Body**:
  ```json
  {
    "name": "John Doe",
    "email": "john@example.com",
    "password": "password123",
    "role": "customer"
  }
  ```
- **Responses**: `201 Created` (`TokenResponse`), `400 Bad Request` (Email exists)

### `POST /api/v1/auth/login`
Authenticate credentials using bcrypt verification and issue a 24-hour HS256 JWT.
- **Auth Required**: No
- **Request Body**:
  ```json
  {
    "email": "alice@example.com",
    "password": "password123"
  }
  ```
- **Responses**: `200 OK` (`TokenResponse`), `401 Unauthorized`

### `GET /api/v1/auth/me`
Retrieve the currently authenticated user's profile.
- **Auth Required**: Yes (Bearer JWT)
- **Responses**: `200 OK` (`UserResponse`), `401 Unauthorized`

---

## 2. Orders (`/api/v1/orders`)

### `GET /api/v1/orders`
List orders. Customers see **only their own orders**; support staff/admins see all orders.
- **Auth Required**: Yes (`customer`, `support_agent`, `admin`)
- **Responses**: `200 OK` (`List[OrderResponse]`)

### `GET /api/v1/orders/{order_id}`
Retrieve a single order by ID (e.g., `ORD-1001`). Enforces strict ownership checks.
- **Auth Required**: Yes
- **Responses**:
  - `200 OK` (`OrderResponse`)
  - `403 Forbidden` (Customer attempts to access another customer's order)
  - `404 Not Found`

---

## 3. Tickets (`/api/v1/tickets`)

### `POST /api/v1/tickets`
Create a new support ticket. Automatically scrubs PII from `subject` and `description` and creates an initial AI assistant welcome message.
- **Auth Required**: Yes
- **Request Body**:
  ```json
  {
    "order_id": "ORD-1001",
    "subject": "Return request for Wireless Earbuds",
    "description": "Left earbud is not charging properly.",
    "category": "Electronics",
    "priority": "medium"
  }
  ```
- **Responses**: `201 Created` (`TicketResponse`), `403 Forbidden` (if `order_id` belongs to another user), `404 Not Found`

### `GET /api/v1/tickets`
List tickets with optional query filters `?status=escalated&priority=high`.
- **Auth Required**: Yes (Customers see own tickets; Staff see all tickets with masked customer identifiers `customer_display_name` & `customer_masked_email`).
- **Responses**: `200 OK` (`List[TicketResponse]`)

### `GET /api/v1/tickets/{ticket_id}`
Fetch full ticket details and chronological message history.
- **Auth Required**: Yes (Owner or Staff)
- **Responses**: `200 OK` (`TicketResponse`), `403 Forbidden`, `404 Not Found`

### `PATCH /api/v1/tickets/{ticket_id}/status`
Update ticket status (`open`, `in_progress`, `escalated`, `resolved`, `closed`).
- **Auth Required**: Yes (Owner or Staff)
- **Request Body**: `{ "status": "resolved" }`
- **Responses**: `200 OK` (`TicketResponse`), `403 Forbidden`, `404 Not Found`

---

## 4. AI Support Chat (`/api/v1/chat`)

### `POST /api/v1/chat/{ticket_id}/message`
Send a message inside a ticket thread.
- If sender is a **Customer**: Scrubs PII, passes input to the AI Support Agent (prompt injection guard, tool-calling loop, RAG policy lookup, server-side refund/escalation execution), and returns both user and AI messages + tool execution trace.
- If sender is **Support Staff**: Scrubs PII and records a direct human representative response in the thread.
- **Auth Required**: Yes (Ticket Owner or Staff)
- **Request Body**:
  ```json
  {
    "message": "Please process a refund for ORD-1001"
  }
  ```
- **Responses**: `200 OK` (`ChatResponse`), `403 Forbidden`, `404 Not Found`

---

## 5. Refunds (`/api/v1/refunds`)

### `POST /api/v1/refunds`
Create and validate a refund request. All mandatory business rules (ownership, delivery status, category return window, amount $\le$ order total, idempotency, and ₹5,000 escalation threshold) are enforced strictly on the server.
- **Auth Required**: Yes
- **Request Body**:
  ```json
  {
    "order_id": "ORD-1001",
    "ticket_id": "TCK-101",
    "amount": 2499.0,
    "reason": "Item defective on arrival",
    "idempotency_key": "idem-ord1001-001"
  }
  ```
- **Responses**:
  - `201 Created` (`RefundResponse` with `status: "approved"` if $\le$ ₹5,000, or `status: "escalated"` if $>$ ₹5,000)
  - `400 Bad Request` (Expired return window, non-delivered order, or invalid amount)
  - `403 Forbidden` (Cross-tenant access attempt)
  - `404 Not Found`
  - `409 Conflict` (Duplicate active refund already exists for order)

### `GET /api/v1/refunds`
List refund records (optional `?status=escalated`). Customers see only their own requests; Staff see all.
- **Auth Required**: Yes
- **Responses**: `200 OK` (`List[RefundResponse]`)

---

## 6. Escalations & Audit Trail (`/api/v1/escalations`) — Staff Only

### `GET /api/v1/escalations`
List all escalated cases requiring human review.
- **Auth Required**: Yes (`support_agent` or `admin` ONLY — returns `403` for customers)
- **Responses**: `200 OK` (`List[EscalationResponse]`)

### `GET /api/v1/escalations/{escalation_id}`
Get a specific escalation record.
- **Auth Required**: Yes (`support_agent` or `admin`)
- **Responses**: `200 OK` (`EscalationResponse`), `404 Not Found`

### `POST /api/v1/escalations/{escalation_id}/decision`
Submit human staff review decision (`approved`, `rejected`, or `info_requested`) with an optional PII-scrubbed `internal_note`. Updates linked refund status, ticket status, and writes an immutable `AuditLog`.
- **Auth Required**: Yes (`support_agent` or `admin`)
- **Request Body**:
  ```json
  {
    "decision": "approved",
    "internal_note": "Verified serial number and unboxing photos."
  }
  ```
- **Responses**: `200 OK` (`EscalationResponse`), `400 Bad Request`, `403 Forbidden`, `404 Not Found`

### `GET /api/v1/escalations/audit-logs`
Retrieve the latest 100 PII-scrubbed audit events (`refund_approved`, `refund_escalated`, `escalation_approved`, `escalation_rejected`, `security_alert`).
- **Auth Required**: Yes (`support_agent` or `admin`)
- **Responses**: `200 OK` (`List[AuditLogResponse]`), `403 Forbidden`

---

## 7. Health Check

### `GET /health`
Check backend service and database readiness.
- **Auth Required**: No
- **Response**: `{ "status": "healthy", "service": "DevSecOps E-Commerce AI Support", "database": "connected" }`
