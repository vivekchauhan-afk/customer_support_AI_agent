import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Ticket, Message, User, UserRole, SenderType
from app.schemas import (
    ChatRequest, ChatResponse, MessageResponse,
    SupportAssistRequest, SupportAssistResponse,
    TicketDraftRequest, TicketDraftResponse
)
from app.auth import get_current_user
from app.agent import ai_agent
from app.pii import redact_pii
from app.logger import security_logger

router = APIRouter(prefix="/chat", tags=["Chat"])


@router.post("/assist", response_model=SupportAssistResponse)
def support_bot_assist(
    assist_in: SupportAssistRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Pre-ticket interactive Support Bot troubleshooting & clarification"""
    return ai_agent.assist_pre_ticket(
        customer_message=assist_in.message,
        order_id=assist_in.order_id,
        category=assist_in.category,
        history=assist_in.history,
        customer=current_user,
        db=db
    )


@router.post("/draft-ticket", response_model=TicketDraftResponse)
def draft_ticket_with_ai(
    draft_in: TicketDraftRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Generate a simple-language support ticket subject & description using AI"""
    return ai_agent.draft_ticket_with_ai(
        order_id=draft_in.order_id,
        category=draft_in.category,
        issue_date=draft_in.issue_date,
        answers=draft_in.answers,
        raw_notes=draft_in.raw_notes,
        customer=current_user,
        db=db
    )

@router.post("/{ticket_id}/message", response_model=ChatResponse)
def send_chat_message(
    ticket_id: str,
    chat_in: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    # Access control: Customer can only chat in their own ticket
    if current_user.role == UserRole.CUSTOMER.value and ticket.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You cannot access this ticket")

    # Scrub any sensitive PII (card numbers, Aadhaar, PAN, phones, emails) before saving or passing to LLM
    safe_message = redact_pii(chat_in.message)

    # If support agent or admin is messaging, record as human staff response
    if current_user.role in [UserRole.SUPPORT_AGENT.value, UserRole.ADMIN.value]:
        staff_msg = Message(
            ticket_id=ticket.id,
            sender_type=SenderType.SUPPORT_AGENT.value,
            content=safe_message
        )
        db.add(staff_msg)
        ticket.updated_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(staff_msg)
        return {
            "ticket_id": ticket.id,
            "user_message": staff_msg,
            "agent_message": staff_msg,
            "tools_called": [],
            "ticket_status": ticket.status
        }

    # 1. Save customer message (PII-scrubbed)
    user_msg = Message(
        ticket_id=ticket.id,
        sender_type=SenderType.CUSTOMER.value,
        content=safe_message
    )
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    # 2. Let AI agent process sanitized message, decide on tools, and generate response
    agent_text, tools_called = ai_agent.process_message(
        customer_message=safe_message,
        ticket=ticket,
        customer=current_user,
        db=db
    )

    # 3. Save AI agent message (ensure output also scrubbed of accidental PII)
    safe_agent_text = redact_pii(agent_text)
    agent_msg = Message(
        ticket_id=ticket.id,
        sender_type=SenderType.AI_AGENT.value,
        content=safe_agent_text
    )
    db.add(agent_msg)
    ticket.updated_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(agent_msg)
    db.refresh(ticket)

    security_logger.info("chat_turn_completed", f"AI processed chat turn for ticket {ticket.id}", {
        "ticket_id": ticket.id,
        "tools_used": [t.get("tool") for t in tools_called],
        "ticket_status": ticket.status
    })

    return {
        "ticket_id": ticket.id,
        "user_message": user_msg,
        "agent_message": agent_msg,
        "tools_called": tools_called,
        "ticket_status": ticket.status
    }
