import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Escalation, Ticket, Refund, Order, Message, AuditLog, User, UserRole, EscalationDecision, RefundStatus, TicketStatus, SenderType
from app.schemas import EscalationResponse, EscalationDecisionRequest, AuditLogResponse, BotDetailsResponse
from app.auth import get_current_user, require_role
from app.pii import redact_pii, mask_name, mask_email
from app.config import settings
from app.logger import security_logger

router = APIRouter(prefix="/escalations", tags=["Escalations"])

@router.get("/audit-logs", response_model=List[AuditLogResponse])
def list_audit_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    """Staff only: view PII-scrubbed audit trail for refunds, escalations, and security alerts"""
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()


@router.get("/ticket/{ticket_id}/bot-details", response_model=BotDetailsResponse)
def get_ticket_bot_details(
    ticket_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    """Staff only: inspect AI chatbot triage summary, order check, and written replies for a ticket"""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    customer = db.query(User).filter(User.id == ticket.customer_id).first()
    esc = db.query(Escalation).filter(Escalation.ticket_id == ticket.id).order_by(Escalation.created_at.desc()).first()
    order = db.query(Order).filter(Order.id == ticket.order_id).first() if ticket.order_id else None
    msgs = db.query(Message).filter(Message.ticket_id == ticket.id).order_by(Message.created_at.asc()).all()

    order_summary = None
    observations: List[str] = []
    if order:
        days_since = (datetime.datetime.utcnow() - order.delivery_date).days if order.delivery_date else None
        order_summary = {
            "order_id": order.id,
            "status": order.status,
            "category": order.category,
            "total_amount": order.total_amount,
            "days_since_delivery": days_since,
        }
        threshold_note = (
            f"Amount ₹{order.total_amount:,.2f} exceeds ₹{settings.MAX_AUTO_REFUND_AMOUNT:,.0f} auto-refund limit (staff approval required)."
            if order.total_amount > settings.MAX_AUTO_REFUND_AMOUNT
            else f"Amount ₹{order.total_amount:,.2f} is within ₹{settings.MAX_AUTO_REFUND_AMOUNT:,.0f} auto-refund limit."
        )
        observations.append(f"Order verified: {order.id} ({order.category}, status: {order.status}).")
        observations.append(threshold_note)
    else:
        observations.append("No specific order ID linked to this ticket.")

    ai_msgs = [m for m in msgs if m.sender_type == SenderType.AI_AGENT.value]
    observations.append(f"AI Support Bot wrote {len(ai_msgs)} response(s) across {len(msgs)} total messages.")
    if esc:
        observations.append(f"Escalation {esc.id} ({esc.decision}): {esc.summary}")

    return {
        "ticket_id": ticket.id,
        "subject": ticket.subject,
        "category": ticket.category,
        "status": ticket.status,
        "priority": ticket.priority,
        "order_id": ticket.order_id,
        "customer_display_name": ticket.customer_display_name or (mask_name(customer.name) if customer else None),
        "customer_masked_email": ticket.customer_masked_email or (mask_email(customer.email) if customer else None),
        "order_summary": order_summary,
        "escalation_id": esc.id if esc else None,
        "escalation_decision": esc.decision if esc else None,
        "escalation_summary": esc.summary if esc else None,
        "escalation_note": esc.internal_note if esc else None,
        "ai_observations": observations,
        "messages": msgs,
    }

@router.get("", response_model=List[EscalationResponse])
def list_escalations(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    """Staff only: list all escalations requiring review"""
    return db.query(Escalation).order_by(Escalation.created_at.desc()).all()

@router.get("/{escalation_id}", response_model=EscalationResponse)
def get_escalation(
    escalation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    esc = db.query(Escalation).filter(Escalation.id == escalation_id).first()
    if not esc:
        raise HTTPException(status_code=404, detail="Escalation not found")
    return esc

@router.post("/{escalation_id}/decision", response_model=EscalationResponse)
def submit_escalation_decision(
    escalation_id: str,
    decision_in: EscalationDecisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    esc = db.query(Escalation).filter(Escalation.id == escalation_id).first()
    if not esc:
        raise HTTPException(status_code=404, detail="Escalation not found")

    decision_val = decision_in.decision.lower()
    if decision_val not in [EscalationDecision.APPROVED.value, EscalationDecision.REJECTED.value, EscalationDecision.INFO_REQUESTED.value]:
        raise HTTPException(status_code=400, detail="Decision must be 'approved', 'rejected', or 'info_requested'")

    esc.decision = decision_val
    esc.assigned_to = current_user.id
    if decision_in.internal_note:
        esc.internal_note = redact_pii(decision_in.internal_note)
    esc.updated_at = datetime.datetime.utcnow()

    # Update associated refund and ticket
    ticket = db.query(Ticket).filter(Ticket.id == esc.ticket_id).first()
    refund = db.query(Refund).filter(Refund.ticket_id == esc.ticket_id).first()

    if decision_val == EscalationDecision.APPROVED.value:
        if refund:
            refund.status = RefundStatus.APPROVED.value
            refund.reviewed_by = current_user.id
        if ticket:
            ticket.status = TicketStatus.RESOLVED.value
    elif decision_val == EscalationDecision.REJECTED.value:
        if refund:
            refund.status = RefundStatus.REJECTED.value
            refund.reviewed_by = current_user.id
        if ticket:
            ticket.status = TicketStatus.CLOSED.value
    elif decision_val == EscalationDecision.INFO_REQUESTED.value:
        if ticket:
            ticket.status = TicketStatus.IN_PROGRESS.value

    audit_log = AuditLog(
        event_type=f"escalation_{decision_val}",
        entity_id=esc.id,
        actor_id=current_user.id,
        actor_role=current_user.role,
        details={
            "ticket_id": esc.ticket_id,
            "refund_id": refund.id if refund else None,
            "decision": decision_val
        }
    )
    db.add(audit_log)
    db.commit()
    db.refresh(esc)

    security_logger.info(f"escalation_{decision_val}", f"Staff submitted decision {decision_val} for escalation {esc.id}", {
        "escalation_id": esc.id,
        "ticket_id": esc.ticket_id,
        "decision": decision_val
    })
    return esc
