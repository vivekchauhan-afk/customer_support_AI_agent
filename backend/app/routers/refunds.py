import uuid
import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Refund, Order, Ticket, Escalation, AuditLog, User, UserRole,
    RefundStatus, TicketStatus, TicketPriority, EscalationDecision, OrderStatus
)
from app.schemas import RefundRequest, RefundResponse
from app.auth import get_current_user
from app.config import settings
from app.pii import redact_pii
from app.logger import security_logger

router = APIRouter(prefix="/refunds", tags=["Refunds"])

CATEGORY_RETURN_WINDOWS = {
    "electronics": 14,
    "clothing": 30,
    "perishables": 1,
    "books": 7
}

def get_return_window_days(category: str) -> int:
    return CATEGORY_RETURN_WINDOWS.get(category.lower(), settings.DEFAULT_RETURN_WINDOW_DAYS)


def validate_and_process_refund(
    order_id: str,
    ticket_id: str,
    amount: float,
    reason: str,
    current_user: User,
    db: Session,
    idempotency_key: Optional[str] = None
) -> Refund:
    """
    Central server-side business validation for refunds.
    Never relies on the frontend or LLM alone.
    """
    # 1. Order Existence
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Order '{order_id}' does not exist."
        )

    # 2. Access Control / Ownership
    if current_user.role == UserRole.CUSTOMER.value and order.customer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: You cannot request a refund for another customer's order."
        )

    # 3. Ticket Verification
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ticket '{ticket_id}' not found."
        )

    # 4. Idempotency & Duplicate Check
    if idempotency_key:
        existing_key = db.query(Refund).filter(Refund.idempotency_key == idempotency_key).first()
        if existing_key:
            return existing_key

    existing_refund = db.query(Refund).filter(
        Refund.order_id == order_id,
        Refund.status.in_([RefundStatus.APPROVED.value, RefundStatus.PENDING.value, RefundStatus.ESCALATED.value])
    ).first()
    if existing_refund:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A refund request (ID: {existing_refund.id}) for order '{order_id}' already exists with status '{existing_refund.status}'."
        )

    # 5. Order Status Check
    if order.status != OrderStatus.DELIVERED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot refund order in '{order.status}' status. Only delivered orders are eligible."
        )

    # 6. Return Window Check
    window_days = get_return_window_days(order.category)
    now = datetime.datetime.utcnow()
    if order.delivery_date:
        days_since_delivery = (now - order.delivery_date).days
        if days_since_delivery > window_days:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Refund rejected: Return window of {window_days} days for category '{order.category}' has expired ({days_since_delivery} days since delivery)."
            )

    # 7. Amount Check
    if amount > order.total_amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Refund amount (₹{amount:.2f}) cannot exceed the order total amount (₹{order.total_amount:.2f})."
        )

    # 8. Guardrail: ₹5,000 Threshold Check
    safe_reason = redact_pii(reason)
    refund_id = f"REF-{uuid.uuid4().hex[:6].upper()}"
    if amount > settings.MAX_AUTO_REFUND_AMOUNT:
        # High value -> Mandatory Human Review
        refund_status = RefundStatus.ESCALATED.value
        ticket.status = TicketStatus.ESCALATED.value

        # Create escalation record (with PII-scrubbed summary)
        escalation_id = f"ESC-{uuid.uuid4().hex[:6].upper()}"
        escalation = Escalation(
            id=escalation_id,
            ticket_id=ticket.id,
            summary=redact_pii(f"High-value refund request (₹{amount:.2f} > ₹{settings.MAX_AUTO_REFUND_AMOUNT:.0f}) for Order {order.id}. Reason: {safe_reason}"),
            priority=TicketPriority.HIGH.value,
            decision=EscalationDecision.PENDING.value,
            internal_note="Automatically escalated due to exceeding automatic refund limit."
        )
        db.add(escalation)
        audit_event_type = "refund_escalated"
    else:
        # Auto-approved
        refund_status = RefundStatus.APPROVED.value
        ticket.status = TicketStatus.RESOLVED.value
        audit_event_type = "refund_approved"

    new_refund = Refund(
        id=refund_id,
        order_id=order.id,
        ticket_id=ticket.id,
        amount=amount,
        reason=safe_reason,
        status=refund_status,
        requested_by=current_user.id,
        idempotency_key=idempotency_key
    )
    db.add(new_refund)

    # Record immutable audit event (no raw PII)
    audit_log = AuditLog(
        event_type=audit_event_type,
        entity_id=refund_id,
        actor_id=current_user.id,
        actor_role=current_user.role,
        details={
            "order_id": order.id,
            "ticket_id": ticket.id,
            "amount": amount,
            "status": refund_status
        }
    )
    db.add(audit_log)
    db.commit()
    db.refresh(new_refund)

    security_logger.info(audit_event_type, f"Processed refund {refund_id} with status {refund_status}", {
        "refund_id": refund_id,
        "order_id": order.id,
        "amount": amount,
        "status": refund_status
    })
    return new_refund


@router.post("", response_model=RefundResponse, status_code=status.HTTP_201_CREATED)
def create_refund(
    refund_in: RefundRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return validate_and_process_refund(
        order_id=refund_in.order_id,
        ticket_id=refund_in.ticket_id,
        amount=refund_in.amount,
        reason=refund_in.reason,
        current_user=current_user,
        db=db,
        idempotency_key=refund_in.idempotency_key
    )

@router.get("", response_model=List[RefundResponse])
def list_refunds(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Refund)
    if current_user.role == UserRole.CUSTOMER.value:
        query = query.filter(Refund.requested_by == current_user.id)
    if status_filter:
        query = query.filter(Refund.status == status_filter)
    return query.order_by(Refund.created_at.desc()).all()
