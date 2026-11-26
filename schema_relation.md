# Database Schema & Entity-Relationship Documentation
## DevSecOps E-Commerce AI Support & Refund Management System

The relational schema is defined in **SQLAlchemy ORM 2.0** (`backend/app/models.py`), validated via **Pydantic v2** (`backend/app/schemas.py`), and mirrored in **React.js TypeScript** interfaces (`frontend/src/types/index.ts`). It supports **PostgreSQL 15** (Docker/Production) and **SQLite** (zero-dependency local dev/testing).

---

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ ORDERS : places
    USERS ||--o{ TICKETS : raises
    USERS ||--o{ REFUNDS : requests
    USERS ||--o{ ESCALATIONS : reviews
    USERS ||--o{ AUDIT_LOGS : triggers
    ORDERS ||--o{ TICKETS : references
    ORDERS ||--o{ REFUNDS : has
    TICKETS ||--o{ MESSAGES : contains
    TICKETS ||--o{ REFUNDS : initiates
    TICKETS ||--o{ ESCALATIONS : escalates

    USERS {
        int id PK
        string name "Not Null"
        string email UK "Indexed, Not Null"
        string password_hash "bcrypt salted hash"
        string role "customer | support_agent | admin"
        datetime created_at
    }

    ORDERS {
        string id PK "e.g. ORD-1001"
        int customer_id FK "-> users.id, Indexed"
        string status "processing | shipped | delivered | cancelled"
        datetime delivery_date "Nullable"
        float total_amount "Not Null"
        string category "Electronics | Clothing | Books | Perishables"
        json item_details "Array of {name, qty, price, category}"
        datetime created_at
    }

    TICKETS {
        string id PK "e.g. TCK-101"
        int customer_id FK "-> users.id, Indexed"
        string order_id FK "-> orders.id, Nullable, Indexed"
        string subject "PII-scrubbed, Not Null"
        text description "PII-scrubbed, Not Null"
        string category "Default: General Support"
        string status "open | in_progress | escalated | resolved | closed"
        string priority "low | medium | high | urgent"
        datetime created_at
        datetime updated_at
    }

    MESSAGES {
        int id PK
        string ticket_id FK "-> tickets.id, Indexed"
        string sender_type "customer | ai_agent | support_agent | system"
        text content "PII-scrubbed, Not Null"
        datetime created_at
    }

    REFUNDS {
        string id PK "e.g. REF-3001"
        string order_id FK "-> orders.id, Indexed"
        string ticket_id FK "-> tickets.id, Indexed"
        float amount "Not Null"
        text reason "PII-scrubbed, Not Null"
        string status "pending | approved | rejected | escalated"
        int requested_by FK "-> users.id"
        int reviewed_by FK "-> users.id, Nullable"
        string idempotency_key UK "Indexed, Nullable"
        datetime created_at
        datetime updated_at
    }

    ESCALATIONS {
        string id PK "e.g. ESC-4001"
        string ticket_id FK "-> tickets.id, Indexed"
        text summary "PII-scrubbed, Not Null"
        string priority "low | medium | high | urgent"
        int assigned_to FK "-> users.id, Nullable"
        string decision "pending | approved | rejected | info_requested"
        text internal_note "PII-scrubbed, Nullable"
        datetime created_at
        datetime updated_at
    }

    AUDIT_LOGS {
        int id PK
        string event_type "Indexed (refund_approved, security_alert, etc.)"
        string entity_id "Indexed (REF-..., ESC-..., TCK-...)"
        int actor_id FK "-> users.id, Nullable"
        string actor_role "customer | support_agent | ai_agent"
        json details "PII-scrubbed JSON metadata"
        datetime created_at
    }
```

---

## 2. Table Specifications & Constraints

### `users`
- **Primary Key**: `id` (Integer, indexed)
- **Unique Constraint**: `email` (String(120), indexed)
- **Security**: Stores salted `bcrypt` hashes (`password_hash`), never plaintext passwords.

### `orders`
- **Primary Key**: `id` (String(50), e.g., `ORD-1001`)
- **Foreign Key**: `customer_id -> users.id` (Indexed for fast per-customer filtering)
- **Fields**: `delivery_date` (UTC timestamp used for server-side return window math), `item_details` (JSON array).

### `tickets`
- **Primary Key**: `id` (String(50), e.g., `TCK-101`)
- **Foreign Keys**: `customer_id -> users.id`, `order_id -> orders.id` (Optional)
- **Cascade**: `messages` use `cascade="all, delete-orphan"` ordered by `created_at`.
- **Masked PII Properties**: Uses `lazy="joined"` on `customer` to expose `customer_display_name` (`Alice S.`) and `customer_masked_email` (`a***@example.com`) for React staff tables without leaking raw private emails.

### `messages`
- **Primary Key**: `id` (Integer)
- **Foreign Key**: `ticket_id -> tickets.id` (Indexed)
- **Privacy**: All customer/staff messages pass through `redact_pii()` prior to DB insert.

### `refunds`
- **Primary Key**: `id` (String(50), e.g., `REF-XXXXXX`)
- **Foreign Keys**: `order_id -> orders.id`, `ticket_id -> tickets.id`, `requested_by -> users.id`, `reviewed_by -> users.id`
- **Idempotency**: `idempotency_key` carries a `UNIQUE` index (`unique=True, index=True`) preventing duplicate disbursements.

### `escalations`
- **Primary Key**: `id` (String(50), e.g., `ESC-XXXXXX`)
- **Foreign Keys**: `ticket_id -> tickets.id`, `assigned_to -> users.id`
- **Workflow**: Automatically created when refund amount `> ₹5,000` or when human intervention is requested.

### `audit_logs`
- **Primary Key**: `id` (Integer)
- **Indexed Columns**: `event_type`, `entity_id`
- **Purpose**: Immutable compliance trail of refund approvals, rejections, high-value escalations, staff decisions, and prompt injection alerts with zero raw PII.

---

## 3. Repeatable Initialization & Seed Data (`backend/app/seed.py`)

Running `python -m app.seed` initializes the schema idempotently and inserts test data:

| Entity | ID / Email | Key Attributes | Purpose in Testing |
| :--- | :--- | :--- | :--- |
| **User 1** | `alice@example.com` | Role: `customer` (Pass: `password123`) | Primary customer account |
| **User 2** | `bob@example.com` | Role: `customer` (Pass: `password123`) | Cross-tenant `403` isolation testing |
| **User 3** | `support@example.com` | Role: `support_agent` (Pass: `agent123`) | Staff escalation review & audit log access |
| **Order** | `ORD-1001` | Owner: Alice, ₹2,499, Electronics, 4d ago | Eligible auto-refund ($\le$ ₹5,000) |
| **Order** | `ORD-1002` | Owner: Alice, ₹18,500, Electronics, 6d ago | High-value mandatory escalation (> ₹5,000) |
| **Order** | `ORD-1003` | Owner: Alice, ₹3,200, Electronics, 25d ago | Expired return window (> 14d) |
| **Order** | `ORD-1004` | Owner: Alice, ₹1,599, Clothing, 12d ago | Eligible clothing return ($\le$ 30d) |
| **Order** | `ORD-2001` | Owner: Bob, ₹899, Books, 2d ago | Cross-tenant isolation verification |
| **Ticket** | `TCK-101` | Owner: Alice, Order: `ORD-1004` | Pre-seeded multi-turn AI chat history |
