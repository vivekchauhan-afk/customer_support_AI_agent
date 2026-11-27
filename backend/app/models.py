import datetime
import enum
from sqlalchemy import (
    Column, Integer, String, Float, DateTime, ForeignKey, Text, Enum, JSON, Boolean
)
from sqlalchemy.orm import relationship
from app.database import Base

class UserRole(str, enum.Enum):
    CUSTOMER = "customer"
    SUPPORT_AGENT = "support_agent"
    ADMIN = "admin"

class OrderStatus(str, enum.Enum):
    PROCESSING = "processing"
    SHIPPED = "shipped"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"

class TicketStatus(str, enum.Enum):
    OPEN = "open"
    IN_PROGRESS = "in_progress"
    ESCALATED = "escalated"
    RESOLVED = "resolved"
    CLOSED = "closed"

class TicketPriority(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"

class SenderType(str, enum.Enum):
    CUSTOMER = "customer"
    AI_AGENT = "ai_agent"
    SUPPORT_AGENT = "support_agent"
    SYSTEM = "system"

class RefundStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    ESCALATED = "escalated"

class EscalationDecision(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    INFO_REQUESTED = "info_requested"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default=UserRole.CUSTOMER.value, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)

    orders = relationship("Order", back_populates="customer")
    tickets = relationship("Ticket", back_populates="customer")


class Order(Base):
    __tablename__ = "orders"

    id = Column(String(50), primary_key=True, index=True)  # e.g., ORD-1001
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String(30), default=OrderStatus.DELIVERED.value, nullable=False)
    delivery_date = Column(DateTime, nullable=True)
    total_amount = Column(Float, nullable=False)
    category = Column(String(50), nullable=False)  # Electronics, Clothing, Perishables, etc.
    item_details = Column(JSON, nullable=False)     # [{name, qty, price, category}]
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)

    customer = relationship("User", back_populates="orders")
    tickets = relationship("Ticket", back_populates="order")
    refunds = relationship("Refund", back_populates="order")


class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(String(50), primary_key=True, index=True)  # e.g., TCK-2001
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    order_id = Column(String(50), ForeignKey("orders.id"), nullable=True, index=True)
    subject = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(50), default="General Support", nullable=False)
    status = Column(String(30), default=TicketStatus.OPEN.value, nullable=False, index=True)
    priority = Column(String(20), default=TicketPriority.MEDIUM.value, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    customer = relationship("User", back_populates="tickets", lazy="joined")
    order = relationship("Order", back_populates="tickets")
    messages = relationship("Message", back_populates="ticket", cascade="all, delete-orphan", order_by="Message.created_at")
    refunds = relationship("Refund", back_populates="ticket")
    escalations = relationship("Escalation", back_populates="ticket")

    @property
    def customer_masked_email(self) -> str:
        from app.pii import mask_email
        return mask_email(self.customer.email) if self.customer else "hidden"

    @property
    def customer_display_name(self) -> str:
        from app.pii import mask_name
        return mask_name(self.customer.name) if self.customer else f"Customer #{self.customer_id}"

    @property
    def closing_note(self):
        # Extract the latest closing/resolution note posted by staff without requiring DB column migrations
        for msg in reversed(self.messages or []):
            if msg.sender_type in (SenderType.SUPPORT_AGENT.value, SenderType.SYSTEM.value):
                text = msg.content or ""
                if text.startswith("[Closing Note] "):
                    return text[len("[Closing Note] "):]
                if self.status in (TicketStatus.CLOSED.value, TicketStatus.RESOLVED.value):
                    return text
        for esc in reversed(self.escalations or []):
            if esc.internal_note:
                return esc.internal_note
        return None


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    ticket_id = Column(String(50), ForeignKey("tickets.id"), nullable=False, index=True)
    sender_type = Column(String(20), nullable=False)  # customer, ai_agent, support_agent, system
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)

    ticket = relationship("Ticket", back_populates="messages")


class Refund(Base):
    __tablename__ = "refunds"

    id = Column(String(50), primary_key=True, index=True)  # e.g., REF-3001
    order_id = Column(String(50), ForeignKey("orders.id"), nullable=False, index=True)
    ticket_id = Column(String(50), ForeignKey("tickets.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(30), default=RefundStatus.PENDING.value, nullable=False, index=True)
    requested_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    idempotency_key = Column(String(100), unique=True, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    order = relationship("Order", back_populates="refunds")
    ticket = relationship("Ticket", back_populates="refunds")


class Escalation(Base):
    __tablename__ = "escalations"

    id = Column(String(50), primary_key=True, index=True)  # e.g., ESC-4001
    ticket_id = Column(String(50), ForeignKey("tickets.id"), nullable=False, index=True)
    summary = Column(Text, nullable=False)
    priority = Column(String(20), default=TicketPriority.HIGH.value, nullable=False)
    assigned_to = Column(Integer, ForeignKey("users.id"), nullable=True)
    decision = Column(String(30), default=EscalationDecision.PENDING.value, nullable=False)
    internal_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    ticket = relationship("Ticket", back_populates="escalations")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    event_type = Column(String(60), nullable=False, index=True)  # refund_requested, refund_approved, refund_escalated, escalation_decision, security_alert
    entity_id = Column(String(50), nullable=False, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_role = Column(String(30), nullable=False)
    details = Column(JSON, nullable=True)  # Scrubbed of PII before persistence
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
