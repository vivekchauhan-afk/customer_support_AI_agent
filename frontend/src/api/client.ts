import {
  AuditLog,
  BotDetailsResponse,
  ChatResponse,
  Escalation,
  Order,
  Refund,
  Ticket,
  User,
} from '../types';

const API_BASE = '/api/v1';

interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        errMsg = typeof errBody.detail === 'string' ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (name: string, email: string, password: string, role: string) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    }),

  getMe: (token: string) => request<User>('/auth/me', {}, token),

  getOrders: (token: string) => request<Order[]>('/orders', {}, token),

  getTickets: (token: string, status?: string, priority?: string) => {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (priority) params.append('priority', priority);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<Ticket[]>(`/tickets${qs}`, {}, token);
  },

  getTicketById: (token: string, ticketId: string) =>
    request<Ticket>(`/tickets/${ticketId}`, {}, token),

  createTicket: (
    token: string,
    payload: {
      order_id: string | null;
      category: string;
      subject: string;
      description: string;
      priority?: string;
    }
  ) =>
    request<Ticket>(
      '/tickets',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  updateTicketStatus: (
    token: string,
    ticketId: string,
    status: string,
    note?: string
  ) =>
    request<Ticket>(
      `/tickets/${ticketId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(note?.trim() ? { note: note.trim() } : {}) }),
      },
      token
    ),

  sendChatMessage: (token: string, ticketId: string, message: string) =>
    request<ChatResponse>(
      `/chat/${ticketId}/message`,
      {
        method: 'POST',
        body: JSON.stringify({ message }),
      },
      token
    ),

  supportAssist: (
    token: string,
    payload: {
      message: string;
      order_id?: string | null;
      category?: string;
      history?: Array<{ role: string; content: string }>;
    }
  ) =>
    request<{
      reply: string;
      tools_called: Array<{ tool: string }>;
      kind?: 'answer' | 'escalate' | 'clarify';
      should_escalate?: boolean;
      escalation_reason?: string | null;
    }>(
      '/chat/assist',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  draftTicketWithAi: (
    token: string,
    payload: {
      order_id: string | null;
      category: string;
      issue_date?: string;
      answers: Record<string, string>;
      raw_notes: string;
    }
  ) =>
    request<{ subject: string; description: string }>(
      '/chat/draft-ticket',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  getRefunds: (token: string) => request<Refund[]>('/refunds', {}, token),

  getEscalations: (token: string) =>
    request<Escalation[]>('/escalations', {}, token),

  submitEscalationDecision: (
    token: string,
    escalationId: string,
    decision: 'approved' | 'rejected' | 'info_requested',
    internal_note: string
  ) =>
    request<Escalation>(
      `/escalations/${escalationId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, internal_note }),
      },
      token
    ),

  getAuditLogs: (token: string) =>
    request<AuditLog[]>('/escalations/audit-logs', {}, token),

  getTicketBotDetails: (token: string, ticketId: string) =>
    request<BotDetailsResponse>(`/escalations/ticket/${ticketId}/bot-details`, {}, token),
};
