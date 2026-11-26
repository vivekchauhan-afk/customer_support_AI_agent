import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Ticket, Message, User, UserRole, SenderType
from app.schemas import ChatRequest, ChatResponse, MessageResponse
from app.auth import get_current_user
from app.agent import ai_agent
from app.pii import redact_pii
from app.logger import security_logger

router = APIRouter(prefix="/chat", tags=["Chat"])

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
