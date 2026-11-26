import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Escalation, Ticket, Refund, User, UserRole, EscalationDecision, RefundStatus, TicketStatus
from app.schemas import EscalationResponse, EscalationDecisionRequest
from app.auth import get_current_user, require_role

router = APIRouter(prefix="/escalations", tags=["Escalations"])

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
        esc.internal_note = decision_in.internal_note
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

    db.commit()
    db.refresh(esc)
    return esc
