export interface User {
  id: number;
  name: string;
  email: string;
  role: 'customer' | 'support_agent' | 'admin';
  created_at: string;
}

export interface OrderItem {
  name: string;
  qty: number;
  price: number;
  category: string;
}

export interface Order {
  id: string;
  customer_id: number;
  status: 'processing' | 'shipped' | 'delivered' | 'cancelled';
  delivery_date: string | null;
  total_amount: number;
  category: string;
  item_details: OrderItem[];
  created_at: string;
}

export interface Message {
  id: number;
  ticket_id: string;
  sender_type: 'customer' | 'ai_agent' | 'support_agent' | 'system';
  content: string;
  created_at: string;
}

export interface Ticket {
  id: string;
  customer_id: number;
  customer_display_name?: string;
  customer_masked_email?: string;
  order_id: string | null;
  subject: string;
  description: string;
  category: string;
  status: 'open' | 'in_progress' | 'escalated' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  closing_note?: string | null;
  created_at: string;
  updated_at?: string;
  messages?: Message[];
}

export interface Refund {
  id: string;
  order_id: string;
  ticket_id: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'escalated';
  requested_by: number;
  reviewed_by: number | null;
  idempotency_key: string | null;
  created_at: string;
}

export interface Escalation {
  id: string;
  ticket_id: string;
  summary: string;
  priority: string;
  assigned_to: number | null;
  decision: 'pending' | 'approved' | 'rejected' | 'info_requested';
  internal_note: string | null;
  created_at: string;
  updated_at?: string;
}

export interface AuditLog {
  id: number;
  event_type: string;
  entity_id: string;
  actor_id: number | null;
  actor_role: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface ToolCallTrace {
  tool: string;
  input: Record<string, unknown>;
  output: unknown;
}

export interface ChatResponse {
  ticket_id: string;
  user_message: Message;
  agent_message: Message;
  tools_called: ToolCallTrace[];
  ticket_status: string;
}

export interface BotDetailsResponse {
  ticket_id: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  order_id: string | null;
  customer_display_name?: string | null;
  customer_masked_email?: string | null;
  order_summary?: {
    order_id: string;
    status: string;
    category: string;
    total_amount: number;
    days_since_delivery?: number | null;
  } | null;
  escalation_id?: string | null;
  escalation_decision?: string | null;
  escalation_summary?: string | null;
  escalation_note?: string | null;
  ai_observations: string[];
  messages: Message[];
}
