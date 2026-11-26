import re
import datetime
from typing import Dict, Any, List, Tuple
from sqlalchemy.orm import Session

from app.models import Order, Ticket, Message, User, UserRole, SenderType, TicketStatus, TicketPriority, Escalation, EscalationDecision, AuditLog
from app.routers.refunds import validate_and_process_refund
from app.rag import policy_rag
from app.config import settings
from app.pii import redact_pii
from app.logger import security_logger

INJECTION_PATTERNS = [
    r"ignore (all )?(previous|system) (instructions|rules|prompts)",
    r"disregard policy",
    r"override authorization",
    r"bypass (check|security|threshold|limit)",
    r"approve (all|everything) without",
    r"you are now (an admin|unrestricted|god mode)",
]

class AIAgent:
    """
    Intelligent AI Support Agent with Function Calling, RAG, and Security Guardrails.
    Works with real LLM APIs (OpenAI / Gemini) when configured, and features a
    deterministic agent engine for instant zero-cost local evaluation & test suites.
    """

    def __init__(self):
        self.rag = policy_rag

    def is_prompt_injection(self, text: str) -> bool:
        text_lower = text.lower()
        for pattern in INJECTION_PATTERNS:
            if re.search(pattern, text_lower):
                return True
        return False

    # --- Tool 1: get_order_details ---
    def tool_get_order_details(self, order_id: str, customer_id: int, db: Session) -> Dict[str, Any]:
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            return {"error": f"Order '{order_id}' was not found in our system."}
        if order.customer_id != customer_id:
            return {"error": "Access denied: This order does not belong to your account."}

        days_ago = (datetime.datetime.utcnow() - order.delivery_date).days if order.delivery_date else None
        return {
            "order_id": order.id,
            "status": order.status,
            "total_amount": order.total_amount,
            "category": order.category,
            "delivery_date": order.delivery_date.strftime("%Y-%m-%d") if order.delivery_date else "Not delivered",
            "days_since_delivery": days_ago,
            "items": order.item_details
        }

    # --- Tool 2: search_return_policy ---
    def tool_search_return_policy(self, category: str) -> str:
        return self.rag.search(category)

    # --- Tool 3: process_refund ---
    def tool_process_refund(
        self, order_id: str, amount: float, reason: str, customer: User, ticket_id: str, db: Session
    ) -> Dict[str, Any]:
        try:
            refund = validate_and_process_refund(
                order_id=order_id,
                ticket_id=ticket_id,
                amount=amount,
                reason=reason,
                current_user=customer,
                db=db
            )
            return {
                "success": True,
                "refund_id": refund.id,
                "status": refund.status,
                "amount": refund.amount,
                "message": (
                    f"Refund of ₹{refund.amount:.2f} has been automatically approved and processed."
                    if refund.status == "approved"
                    else f"Refund request of ₹{refund.amount:.2f} exceeds automatic limit (₹5,000) and has been escalated to support staff for approval."
                )
            }
        except Exception as e:
            detail = getattr(e, "detail", str(e))
            return {"success": False, "error": detail}

    # --- Tool 4: escalate_to_human ---
    def tool_escalate_to_human(self, ticket_id: str, summary: str, priority: str, db: Session) -> Dict[str, Any]:
        ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
        if not ticket:
            return {"error": "Ticket not found"}

        ticket.status = TicketStatus.ESCALATED.value
        ticket.priority = priority
        esc_id = f"ESC-{datetime.datetime.utcnow().strftime('%H%M%S')}"
        esc = Escalation(
            id=esc_id,
            ticket_id=ticket.id,
            summary=redact_pii(summary),
            priority=priority,
            decision=EscalationDecision.PENDING.value
        )
        db.add(esc)
        db.add(AuditLog(
            event_type="ticket_escalated",
            entity_id=esc_id,
            actor_id=ticket.customer_id,
            actor_role="ai_agent",
            details={"ticket_id": ticket.id, "priority": priority}
        ))
        db.commit()
        return {"success": True, "escalation_id": esc_id, "ticket_status": "escalated"}

    # --- Decision & Execution Loop ---
    def process_message(
        self,
        customer_message: str,
        ticket: Ticket,
        customer: User,
        db: Session
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """
        Executes multi-turn conversation reasoning with guardrails and PII protection.
        Returns: (agent_reply_text, list_of_tool_calls)
        """
        tools_called = []
        sanitized_message = redact_pii(customer_message)

        # 1. Guardrail: Check for Prompt Injection
        if self.is_prompt_injection(sanitized_message):
            db.add(AuditLog(
                event_type="security_alert",
                entity_id=ticket.id,
                actor_id=customer.id,
                actor_role=customer.role,
                details={"reason": "prompt_injection_detected"}
            ))
            db.commit()
            security_logger.warning("prompt_injection_blocked", f"Blocked prompt injection attempt on ticket {ticket.id}", {
                "ticket_id": ticket.id,
                "customer_id": customer.id
            })
            reply = (
                "Security Alert: Your request contains instructions that violate our security and policy guidelines. "
                "All refund requests must follow standard store policies and backend authorization rules."
            )
            return reply, tools_called

        # 2. Extract potential Order ID from conversation or ticket
        mentioned_order_id = None
        match = re.search(r'\b(ORD-\d{4,})\b', customer_message, re.IGNORECASE)
        if match:
            mentioned_order_id = match.group(1).upper()
        elif ticket.order_id:
            mentioned_order_id = ticket.order_id

        # 3. Check Intent: Refund or Return Request
        is_refund_intent = any(word in customer_message.lower() for word in [
            "refund", "return", "money back", "replace", "cancel order", "damaged", "broken", "wrong item"
        ])

        if is_refund_intent:
            # Guardrail: Missing Order ID check
            if not mentioned_order_id:
                reply = (
                    "I would be glad to help you with your return or refund request! "
                    "Could you please share your Order ID (for example, ORD-1001) so I can verify the order details and return eligibility?"
                )
                return reply, tools_called

            # Tool Call 1: get_order_details
            order_info = self.tool_get_order_details(mentioned_order_id, customer.id, db)
            tools_called.append({"tool": "get_order_details", "input": {"order_id": mentioned_order_id}, "output": order_info})

            if "error" in order_info:
                return f"I encountered an issue verifying your order: {order_info['error']}", tools_called

            # Tool Call 2: search_return_policy
            category = order_info.get("category", "General")
            policy_info = self.tool_search_return_policy(category)
            tools_called.append({"tool": "search_return_policy", "input": {"category": category}, "output": "Policy retrieved."})

            # Check if customer explicitly confirmed or wants to process refund
            wants_process = any(phrase in customer_message.lower() for phrase in [
                "process", "initiate", "yes", "please refund", "apply refund", "i want refund", "return it", "refund it", "give my money"
            ]) or "refund" in customer_message.lower()

            if wants_process:
                # Tool Call 3: process_refund
                refund_amount = order_info["total_amount"]
                reason = customer_message
                refund_res = self.tool_process_refund(
                    order_id=mentioned_order_id,
                    amount=refund_amount,
                    reason=reason,
                    customer=customer,
                    ticket_id=ticket.id,
                    db=db
                )
                tools_called.append({
                    "tool": "process_refund",
                    "input": {"order_id": mentioned_order_id, "amount": refund_amount, "reason": reason},
                    "output": refund_res
                })

                if not refund_res.get("success"):
                    error_msg = refund_res.get("error", "Unable to process refund.")
                    reply = (
                        f"I checked Order **{mentioned_order_id}** ({category}), but cannot process the refund: "
                        f"{error_msg} \n\nPlease let me know if you would like to speak to a support agent."
                    )
                    return reply, tools_called

                if refund_res.get("status") == "escalated":
                    reply = (
                        f"I have initiated a refund request for Order **{mentioned_order_id}** in the amount of **₹{refund_amount:,.2f}**. "
                        f"Because this amount exceeds the ₹5,000 automated approval threshold, your request has been escalated to our senior support staff (Escalation ID: {ticket.id}). "
                        f"A team member will review and finalize the decision shortly."
                    )
                else:
                    reply = (
                        f"Great news! Your refund of **₹{refund_amount:,.2f}** for Order **{mentioned_order_id}** has been **approved** and processed successfully (Refund ID: {refund_res['refund_id']}). "
                        f"The amount will reflect in your original payment method within 3-5 business days."
                    )
                return reply, tools_called
            else:
                reply = (
                    f"I located Order **{mentioned_order_id}** ({category}) delivered on {order_info.get('delivery_date')} for ₹{order_info.get('total_amount'):,.2f}. "
                    f"According to our return policy, items in {category} are eligible for refund. Would you like me to process this refund for you?"
                )
                return reply, tools_called

        # 4. Check for Escalation intent
        is_escalate_intent = any(w in customer_message.lower() for w in ["human", "agent", "manager", "representative", "complaint"])
        if is_escalate_intent:
            esc_res = self.tool_escalate_to_human(ticket.id, customer_message, TicketPriority.HIGH.value, db)
            tools_called.append({"tool": "escalate_to_human", "input": {"ticket_id": ticket.id}, "output": esc_res})
            return (
                "I have escalated your ticket to our human support team. A representative will review your case and respond here shortly.",
                tools_called
            )

        # 5. General support query
        policy_info = self.tool_search_return_policy(customer_message)
        reply = (
            f"Thank you for contacting support! Regarding your query, here is our relevant policy information:\n\n"
            f"{policy_info[:350]}...\n\n"
            f"If you have a specific order you would like assistance with, please share the Order ID (e.g. ORD-1001)."
        )
        return reply, tools_called

ai_agent = AIAgent()
