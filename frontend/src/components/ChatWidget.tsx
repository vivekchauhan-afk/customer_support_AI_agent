import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, ShieldCheck, Wrench } from 'lucide-react';
import { api } from '../api/client';
import { Message, Ticket, ToolCallTrace } from '../types';
import { MarkdownText } from './MarkdownText';

interface ChatWidgetProps {
  ticket: Ticket;
  authToken: string;
  isStaff: boolean;
  onTicketUpdated: () => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  open: 'bg-[#EAF0FC] text-[#1B49A8]',
  in_progress: 'bg-[#EDF1F6] text-[#414D63]',
  escalated: 'bg-[#FBEFE6] text-[#B4531B]',
  resolved: 'bg-[#E6F4EE] text-[#158256]',
  closed: 'bg-[#EDF1F6] text-[#7C8798]',
};

export const ChatWidget: React.FC<ChatWidgetProps> = ({
  ticket,
  authToken,
  isStaff,
  onTicketUpdated,
}) => {
  const [messages, setMessages] = useState<Message[]>(ticket.messages || []);
  const [inputMsg, setInputMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lastTools, setLastTools] = useState<ToolCallTrace[]>([]);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(ticket.messages || []);
    setLastTools([]);
    setError('');
  }, [ticket]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputMsg.trim();
    if (!trimmed || isLoading) return;

    setInputMsg('');
    setIsLoading(true);
    setError('');

    try {
      const data = await api.sendChatMessage(authToken, ticket.id, trimmed);
      setLastTools(data.tools_called || []);
      if (data.agent_message && data.agent_message.id !== data.user_message.id) {
        setMessages((prev) => [...prev, data.user_message, data.agent_message]);
      } else {
        setMessages((prev) => [...prev, data.user_message]);
      }
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
      setInputMsg(trimmed);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    try {
      await api.updateTicketStatus(authToken, ticket.id, newStatus);
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-[14px] border border-[#E2E7EF] overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#E2E7EF] bg-[#F5F7FA] flex flex-wrap justify-between items-center gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <span className="font-mono-num text-[11.5px] font-semibold text-[#1B49A8] bg-[#EAF0FC] px-2 py-0.5 rounded-[6px] border border-[#C6D6F5]">
              {ticket.id}
            </span>
            <h3 className="font-semibold text-[14px] text-[#0F1728]">{ticket.subject}</h3>
          </div>
          <p className="text-[12px] text-[#7C8798] mt-0.5">
            {ticket.category} · Order: {ticket.order_id || 'None'}
            {isStaff && ticket.customer_display_name && (
              <span>
                {' '}
                · {ticket.customer_display_name} ({ticket.customer_masked_email})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <span
            className={`text-[11px] font-semibold capitalize px-2.5 py-1 rounded-full ${
              STATUS_BADGE_MAP[ticket.status] || 'bg-[#EDF1F6] text-[#414D63]'
            }`}
          >
            {ticket.status}
          </span>
          {isStaff && (
            <select
              value={ticket.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="text-xs border border-[#CBD3DF] rounded-[8px] px-2.5 py-1 bg-white font-medium text-[#0F1728]"
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          )}
        </div>
      </div>

      {/* Tool Call Execution Trace */}
      {lastTools.length > 0 && (
        <div className="bg-[#E6F4EE] px-4 py-1.5 border-b border-[#E2E7EF] flex flex-wrap items-center gap-2 text-[11px] text-[#158256]">
          <Wrench className="w-3.5 h-3.5" />
          <span className="font-semibold">Tools executed:</span>
          {lastTools.map((t, idx) => (
            <span
              key={idx}
              className="font-mono-num bg-white border border-[#E2E7EF] px-2 py-0.5 rounded-[6px]"
            >
              {t.tool}
            </span>
          ))}
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 p-5 overflow-y-auto chat-scroll space-y-5 bg-white">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#7C8798] text-center">
            <Bot className="w-9 h-9 mb-2 text-[#CBD3DF]" />
            <p className="text-xs">No messages yet. Send a message to begin.</p>
          </div>
        ) : (
          messages.map((m) => {
            const isUser = m.sender_type === 'customer';
            const isAi = m.sender_type === 'ai_agent';
            const timeStr = new Date(m.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            if (isUser) {
              return (
                <div key={m.id} className="flex flex-col items-end">
                  <div className="max-w-[78%] bg-[#EDF1F6] text-[#0F1728] rounded-[16px_16px_4px_16px] px-4 py-2.5 text-[14px] leading-relaxed">
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  </div>
                  <span className="text-[11px] text-[#7C8798] mt-1 pr-1 num">
                    {timeStr}
                  </span>
                </div>
              );
            }

            if (isAi) {
              return (
                <div key={m.id} className="space-y-1.5">
                  <div className="flex items-center space-x-2 text-[12px] text-[#7C8798]">
                    <span className="w-5 h-5 rounded-[6px] bg-[#2A62D9] text-white grid place-items-center">
                      <Bot className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-medium text-[#414D63]">AI Support Agent</span>
                    <span className="num">{timeStr}</span>
                  </div>
                  <div className="pl-7 max-w-[66ch]">
                    <MarkdownText content={m.content} />
                  </div>
                </div>
              );
            }

            return (
              <div key={m.id} className="space-y-1.5">
                <div className="flex items-center space-x-2 text-[12px] text-[#158256]">
                  <span className="w-5 h-5 rounded-[6px] bg-[#158256] text-white grid place-items-center">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                  <span className="font-semibold">Support Staff</span>
                  <span className="text-[#7C8798] num">{timeStr}</span>
                </div>
                <div className="text-[14.5px] leading-[1.6] text-[#0F1728] bg-[#E6F4EE]/55 border border-[#E2E7EF] rounded-[12px] px-4 py-2.5 max-w-[64ch] whitespace-pre-wrap">
                  {m.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollRef} />
      </div>

      {error && (
        <div className="px-4 py-2 bg-[#FBEAEA] border-t border-[#E4C3C3] text-[#B42323] text-xs">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSendMessage}
        className="p-3 border-t border-[#E2E7EF] bg-[#F5F7FA] flex items-center space-x-2"
      >
        <input
          type="text"
          value={inputMsg}
          onChange={(e) => setInputMsg(e.target.value)}
          placeholder={
            isStaff
              ? 'Write a reply to the customer...'
              : 'Send a follow-up message on this ticket...'
          }
          disabled={isLoading}
          className="flex-1 text-[14px] bg-white border border-[#E2E7EF] focus:border-[#2A62D9] rounded-[12px] px-4 py-2.5 text-[#0F1728] focus:outline-none disabled:bg-[#EDF1F6]"
        />
        <button
          type="submit"
          disabled={isLoading || !inputMsg.trim()}
          aria-label="Send"
          className="w-10 h-10 rounded-[12px] bg-[#2A62D9] hover:bg-[#1B49A8] disabled:bg-[#CBD3DF] text-white grid place-items-center transition flex-none"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
