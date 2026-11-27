from typing import List, Optional, Any, Dict
from pydantic import BaseModel, EmailStr, Field
import datetime

# --- Auth & User Schemas ---
class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6)
    role: Optional[str] = "customer"

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Order Schemas ---
class OrderResponse(BaseModel):
    id: str
    customer_id: int
    status: str
    delivery_date: Optional[datetime.datetime]
    total_amount: float
    category: str
    item_details: Any
    created_at: datetime.datetime

    class Config:
        from_attributes = True


# --- Message Schemas ---
class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1)

class MessageResponse(BaseModel):
    id: int
    ticket_id: str
    sender_type: str
    content: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True


# --- Ticket Schemas ---
class TicketCreate(BaseModel):
    order_id: Optional[str] = None
    subject: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5)
    category: Optional[str] = "General Support"
    priority: Optional[str] = "medium"

class TicketStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = None

class TicketResponse(BaseModel):
    id: str
    customer_id: int
    customer_display_name: Optional[str] = None
    customer_masked_email: Optional[str] = None
    order_id: Optional[str]
    subject: str
    description: str
    category: str
    status: str
    priority: str
    closing_note: Optional[str] = None
    created_at: datetime.datetime
    updated_at: Optional[datetime.datetime]
    messages: List[MessageResponse] = []

    class Config:
        from_attributes = True


# --- Refund Schemas ---
class RefundRequest(BaseModel):
    order_id: str
    ticket_id: str
    amount: float = Field(..., gt=0)
    reason: str = Field(..., min_length=5)
    idempotency_key: Optional[str] = None

class RefundResponse(BaseModel):
    id: str
    order_id: str
    ticket_id: str
    amount: float
    reason: str
    status: str
    requested_by: int
    reviewed_by: Optional[int]
    idempotency_key: Optional[str]
    created_at: datetime.datetime

    class Config:
        from_attributes = True


# --- Escalation Schemas ---
class EscalationDecisionRequest(BaseModel):
    decision: str  # approved, rejected, info_requested
    internal_note: Optional[str] = None

class EscalationResponse(BaseModel):
    id: str
    ticket_id: str
    summary: str
    priority: str
    assigned_to: Optional[int]
    decision: str
    internal_note: Optional[str]
    created_at: datetime.datetime
    updated_at: Optional[datetime.datetime]

    class Config:
        from_attributes = True


# --- Chat & AI Agent Schemas ---
class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)

class ChatResponse(BaseModel):
    ticket_id: str
    user_message: MessageResponse
    agent_message: MessageResponse
    tools_called: List[Dict[str, Any]] = []
    ticket_status: str


class SupportAssistRequest(BaseModel):
    message: str = Field(..., min_length=1)
    order_id: Optional[str] = None
    category: Optional[str] = None
    history: List[Dict[str, str]] = []


class SupportAssistResponse(BaseModel):
    reply: str
    tools_called: List[Dict[str, Any]] = []
    kind: str = "answer"  # "answer" | "escalate" | "clarify"
    should_escalate: bool = False
    escalation_reason: Optional[str] = None


class BotDetailsResponse(BaseModel):
    ticket_id: str
    subject: str
    category: str
    status: str
    priority: str
    order_id: Optional[str] = None
    customer_display_name: Optional[str] = None
    customer_masked_email: Optional[str] = None
    order_summary: Optional[Dict[str, Any]] = None
    escalation_id: Optional[str] = None
    escalation_decision: Optional[str] = None
    escalation_summary: Optional[str] = None
    escalation_note: Optional[str] = None
    ai_observations: List[str] = []
    messages: List[MessageResponse] = []


class TicketDraftRequest(BaseModel):
    order_id: Optional[str] = None
    category: str = "Refunds & Returns"
    issue_date: Optional[str] = None
    answers: Dict[str, str] = {}
    raw_notes: str = ""


class TicketDraftResponse(BaseModel):
    subject: str
    description: str


# --- Audit Log Schemas ---
class AuditLogResponse(BaseModel):
    id: int
    event_type: str
    entity_id: str
    actor_id: Optional[int]
    actor_role: str
    details: Optional[Dict[str, Any]] = None
    created_at: datetime.datetime

    class Config:
        from_attributes = True
