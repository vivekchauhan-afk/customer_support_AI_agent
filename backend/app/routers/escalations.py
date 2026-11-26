import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Escalation, Ticket, Refund, AuditLog, User, UserRole, EscalationDecision, RefundStatus, TicketStatus
from app.schemas import EscalationResponse, EscalationDecisionRequest, AuditLogResponse
from app.auth import get_current_user, require_role
from app.pii import redact_pii
from app.logger import security_logger

router = APIRouter(prefix="/escalations", tags=["Escalations"])

@router.get("/audit-logs", response_model=List[AuditLogResponse])
def list_audit_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]))
):
    """Staff only: view PII-scrubbed audit trail for refunds, escalations, and security alerts"""
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()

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
