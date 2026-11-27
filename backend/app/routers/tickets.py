import uuid
import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Ticket, Message, Order, Escalation, AuditLog, User, UserRole, TicketStatus, EscalationDecision, SenderType
from app.schemas import TicketCreate, TicketResponse, TicketStatusUpdate, MessageCreate, MessageResponse
from app.auth import get_current_user
from app.pii import redact_pii, mask_name
from app.logger import security_logger

router = APIRouter(prefix="/tickets", tags=["Tickets"])

@router.post("", response_model=TicketResponse, status_code=status.HTTP_201_CREATED)
def create_ticket(
    ticket_in: TicketCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # If order_id is provided, verify it belongs to this customer
    if ticket_in.order_id:
        order = db.query(Order).filter(Order.id == ticket_in.order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail=f"Order '{ticket_in.order_id}' does not exist.")
        if current_user.role == UserRole.CUSTOMER.value and order.customer_id != current_user.id:
            raise HTTPException(status_code=403, detail="Cannot create ticket for an order that belongs to another customer.")

    safe_subject = redact_pii(ticket_in.subject)
    safe_description = redact_pii(ticket_in.description)

    ticket_id = f"TCK-{uuid.uuid4().hex[:6].upper()}"
    new_ticket = Ticket(
        id=ticket_id,
        customer_id=current_user.id,
        order_id=ticket_in.order_id,
        subject=safe_subject,
        description=safe_description,
        category=ticket_in.category or "General Support",
        status=TicketStatus.OPEN.value,
        priority=ticket_in.priority or "medium"
    )
    db.add(new_ticket)
    db.commit()

    # Initial customer message from ticket description (PII redacted)
    initial_msg = Message(
        ticket_id=new_ticket.id,
        sender_type=SenderType.CUSTOMER.value,
        content=safe_description
    )
    # Automatic greeting from AI Support Agent (uses masked first name)
    welcome_msg = Message(
        ticket_id=new_ticket.id,
        sender_type=SenderType.AI_AGENT.value,
        content=f"Hello {mask_name(current_user.name)}! I am your AI Support Assistant. I have received your request regarding '{safe_subject}'. How can I assist you with this today?"
    )
    db.add_all([initial_msg, welcome_msg])
    db.commit()
    db.refresh(new_ticket)

    security_logger.info("ticket_created", f"Created ticket {new_ticket.id}", {"ticket_id": new_ticket.id, "customer_id": current_user.id})
    return new_ticket

@router.get("", response_model=List[TicketResponse])
def list_tickets(
    status_filter: Optional[str] = Query(None, alias="status"),
    priority_filter: Optional[str] = Query(None, alias="priority"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Ticket)

    # Customers only see their own tickets
    if current_user.role == UserRole.CUSTOMER.value:
        query = query.filter(Ticket.customer_id == current_user.id)

    if status_filter:
        query = query.filter(Ticket.status == status_filter)
    if priority_filter:
        query = query.filter(Ticket.priority == priority_filter)

    tickets = query.order_by(Ticket.created_at.desc()).all()
    return tickets

@router.get("/{ticket_id}", response_model=TicketResponse)
def get_ticket(
    ticket_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    # Access control: Customer cannot access another customer's ticket
    if current_user.role == UserRole.CUSTOMER.value and ticket.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You cannot access this ticket.")

    return ticket

@router.patch("/{ticket_id}/status", response_model=TicketResponse)
def update_ticket_status(
    ticket_id: str,
    status_update: TicketStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    # Only support agents/admins or ticket owner can close/update
    if current_user.role == UserRole.CUSTOMER.value and ticket.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden")

    new_status = status_update.status.lower().strip()
    valid_statuses = [s.value for s in TicketStatus]
    if new_status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status must be one of: {', '.join(valid_statuses)}")

    ticket.status = new_status
    ticket.updated_at = datetime.datetime.utcnow()

    safe_note = redact_pii(status_update.note.strip()) if status_update.note and status_update.note.strip() else ""
    if safe_note:
        sender = (
            SenderType.SUPPORT_AGENT.value
            if current_user.role in [UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]
            else SenderType.CUSTOMER.value
        )
        prefix = "[Closing Note] " if new_status in (TicketStatus.CLOSED.value, TicketStatus.RESOLVED.value) else f"[Status: {new_status}] "
        db.add(Message(
            ticket_id=ticket.id,
            sender_type=sender,
            content=f"{prefix}{safe_note}"
        ))

    # If staff closes or resolves a ticket that has a pending escalation, mark escalation updated too
    if current_user.role in [UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value] and new_status in (TicketStatus.CLOSED.value, TicketStatus.RESOLVED.value):
        escalations = db.query(Escalation).filter(Escalation.ticket_id == ticket.id).all()
        for esc in escalations:
            if esc.decision == EscalationDecision.PENDING.value:
                esc.decision = EscalationDecision.APPROVED.value if new_status == TicketStatus.RESOLVED.value else EscalationDecision.REJECTED.value
                esc.assigned_to = current_user.id
            if safe_note:
                esc.internal_note = safe_note
            esc.updated_at = datetime.datetime.utcnow()

        db.add(AuditLog(
            event_type=f"ticket_{new_status}",
            entity_id=ticket.id,
            actor_id=current_user.id,
            actor_role=current_user.role,
            details={"status": new_status, "has_note": bool(safe_note)}
        ))

    db.commit()
    db.refresh(ticket)
    return ticket
