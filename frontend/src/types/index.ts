export interface User {
  id: number;
  name: string;
  email: string;
  role: 'customer' | 'support_agent' | 'admin';
  created_at: string;
}

export interface Order {
  id: string;
  customer_id: number;
  status: 'processing' | 'shipped' | 'delivered' | 'cancelled';
  delivery_date: string | null;
  total_amount: number;
  category: string;
  item_details: Array<{
    name: string;
    qty: number;
    price: number;
    category: string;
  }>;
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
  created_at: string;
  messages?: Message[];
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
}
