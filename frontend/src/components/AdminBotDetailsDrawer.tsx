import React, { useEffect, useState } from 'react';
import {
  Archive,
  Bot,
  ExternalLink,
  Package,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { BotDetailsResponse } from '../types';
import { MarkdownText } from './MarkdownText';

interface AdminBotDetailsDrawerProps {
  ticketId: string | null;
  authToken: string;
  onClose: () => void;
  onOpenStaffChat: (ticketId: string) => void;
  onTicketUpdated?: () => void;
}

/**
 * Right-side slide-over inspector showing everything written by the AI Support Bot
 * for a ticket or escalation (inspired by Freshservice TicketPane + Copilot).
 */
export const AdminBotDetailsDrawer: React.FC<AdminBotDetailsDrawerProps> = ({
  ticketId,
  authToken,
  onClose,
  onOpenStaffChat,
  onTicketUpdated,
}) => {
  const [data, setData] = useState<BotDetailsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [closing, setClosing] = useState(false);

  const handleCloseIssue = async () => {
    if (!ticketId || closing) return;
    setClosing(true);
    setError('');
    try {
      const updated = await api.updateTicketStatus(
        authToken,
        ticketId,
        'closed',
        closingNote.trim() || 'Issue reviewed and closed from Bot Details.'
      );
      setClosingNote('');
      setData((prev) => (prev ? { ...prev, status: updated.status } : prev));
      onTicketUpdated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close issue');
    } finally {
      setClosing(false);
    }
  };

  useEffect(() => {
    if (!ticketId) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .getTicketBotDetails(authToken, ticketId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load chatbot details');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ticketId, authToken]);

  if (!ticketId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0F1728]/30 backdrop-blur-[1px]">
      <div className="flex-1" onClick={onClose} />
      <aside className="w-full max-w-[560px] bg-white h-full border-l border-[#E2E7EF] shadow-[-24px_0_60px_-30px_rgba(20,22,27,0.35)] flex flex-col animate-slide-right">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E7EF] flex items-start justify-between gap-3 bg-[#F5F7FA]">
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="w-6 h-6 rounded-[7px] bg-[#2A62D9] text-white grid place-items-center flex-none">
                <Bot className="w-3.5 h-3.5" />
              </span>
              <span className="font-mono-num text-xs font-semibold text-[#1B49A8] bg-[#EAF0FC] px-2 py-0.5 rounded-[6px] border border-[#C6D6F5]">
                {ticketId}
              </span>
              {data?.escalation_id && (
                <span className="font-mono-num text-[11px] font-semibold text-[#B4531B] bg-[#FBEFE6] px-2 py-0.5 rounded-[6px]">
                  {data.escalation_id}
                </span>
              )}
            </div>
            <h3 className="font-serif-display text-2xl text-[#0F1728] mt-1.5 leading-snug">
              {data?.subject || 'Chatbot Analysis & Notes'}
            </h3>
            {data && (
              <p className="text-xs text-[#7C8798] mt-0.5">
                {data.category} · Priority: <span className="capitalize font-medium text-[#414D63]">{data.priority}</span>
                {data.customer_display_name && (
                  <span>
                    {' '}
                    · {data.customer_display_name} ({data.customer_masked_email})
                  </span>
                )}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-[9px] grid place-items-center text-[#7C8798] hover:bg-[#EDF1F6] hover:text-[#0F1728] flex-none"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#F5F7FA] chat-scroll">
          {loading && (
            <div className="p-8 text-center text-xs text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
              Loading chatbot analysis &amp; written replies...
            </div>
          )}

          {error && (
            <div className="p-4 bg-[#FBEAEA] border border-[#E4C3C3] rounded-[12px] text-xs text-[#B42323]">
              {error}
            </div>
          )}

          {data && (
            <>
              {/* 3-Box Summary Strip (TicketPane inspired) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-[12px] bg-white border border-[#E2E7EF]">
                  <div className="flex items-center space-x-1.5 text-[11.5px] font-medium text-[#7C8798]">
                    <Package className="w-3.5 h-3.5 text-[#2A62D9]" />
                    <span>Order Verification</span>
                  </div>
                  {data.order_summary ? (
                    <div className="mt-1.5 space-y-0.5">
                      <div className="text-sm font-semibold text-[#0F1728] font-mono-num">
                        {data.order_summary.order_id} · ₹
                        {data.order_summary.total_amount.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-[#414D63] capitalize">
                        {data.order_summary.category} · {data.order_summary.status}
                        {data.order_summary.days_since_delivery !== null &&
                        data.order_summary.days_since_delivery !== undefined
                          ? ` (${data.order_summary.days_since_delivery}d ago)`
                          : ''}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1.5 text-xs text-[#7C8798]">
                      No linked order on this ticket.
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-[12px] bg-white border border-[#E2E7EF]">
                  <div className="flex items-center space-x-1.5 text-[11.5px] font-medium text-[#7C8798]">
                    <Sparkles className="w-3.5 h-3.5 text-[#158256]" />
                    <span>Bot Triage &amp; Policy Check</span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {data.ai_observations.map((obs, idx) => (
                      <li
                        key={idx}
                        className="text-[12px] text-[#414D63] leading-snug"
                      >
                        • {obs}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {data.escalation_summary && (
                <div className="p-4 rounded-[12px] bg-[#EAF0FC] border border-[#C6D6F5]">
                  <div className="text-[11.5px] font-semibold text-[#1B49A8] uppercase tracking-wide">
                    Escalation Summary Written for Staff
                  </div>
                  <p className="text-[13.5px] text-[#0F1728] font-medium mt-1">
                    {data.escalation_summary}
                  </p>
                  {data.escalation_note && (
                    <p className="text-xs text-[#414D63] mt-1">
                      Note: {data.escalation_note}
                    </p>
                  )}
                </div>
              )}

              {/* Conversation Transcript written by Chatbot & Customer */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E2E7EF] pb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#7C8798]">
                    Chatbot Conversation &amp; Responses ({data.messages.length})
                  </h4>
                </div>

                {data.messages.length === 0 ? (
                  <div className="p-6 text-center bg-white rounded-[12px] border border-[#E2E7EF] text-xs text-[#7C8798]">
                    No AI bot messages have been logged on this ticket yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.messages.map((m) => {
                      const isAi = m.sender_type === 'ai_agent';
                      const isStaff = m.sender_type === 'support_agent';
                      const timeStr = new Date(m.created_at).toLocaleString();
                      return (
                        <div
                          key={m.id}
                          className={`p-4 rounded-[12px] border ${
                            isAi
                              ? 'bg-white border-[#C6D6F5] shadow-[0_6px_18px_-14px_rgba(42,98,217,0.28)]'
                              : isStaff
                              ? 'bg-[#E6F4EE]/60 border-[#E2E7EF]'
                              : 'bg-white border-[#E2E7EF]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center space-x-2 text-xs">
                              <span
                                className={`w-5 h-5 rounded-[6px] grid place-items-center text-white ${
                                  isAi
                                    ? 'bg-[#2A62D9]'
                                    : isStaff
                                    ? 'bg-[#158256]'
                                    : 'bg-[#414D63]'
                                }`}
                              >
                                {isAi ? (
                                  <Bot className="w-3.5 h-3.5" />
                                ) : isStaff ? (
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                ) : (
                                  <UserIcon className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <span className="font-semibold text-[#0F1728]">
                                {isAi
                                  ? 'AI Support Bot Response'
                                  : isStaff
                                  ? 'Support Staff'
                                  : 'Customer'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#7C8798] font-mono-num">
                              {timeStr}
                            </span>
                          </div>
                          <MarkdownText content={m.content} className="text-[13.5px]" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E2E7EF] bg-white space-y-2.5">
          {data && data.status !== 'closed' && (
            <div className="flex items-center space-x-2">
              <input
                type="text"
                value={closingNote}
                onChange={(e) => setClosingNote(e.target.value)}
                placeholder="Add closing note to close this issue..."
                className="flex-1 text-xs bg-[#F5F7FA] border border-[#E2E7EF] rounded-[9px] px-3 py-2 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
              />
              <button
                type="button"
                disabled={closing}
                onClick={handleCloseIssue}
                className="px-3.5 py-2 bg-[#0F1728] hover:bg-[#1B49A8] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1.5 flex-none transition"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{closing ? 'Closing...' : 'Close Issue'}</span>
              </button>
            </div>
          )}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-[#CBD3DF] rounded-[10px] text-xs font-medium text-[#414D63] hover:bg-[#EDF1F6] transition"
            >
              Close Panel
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenStaffChat(ticketId);
              }}
              className="px-4 py-2 bg-[#158256] hover:bg-[#116945] text-white rounded-[10px] text-xs font-semibold flex items-center space-x-1.5 transition"
            >
              <span>Open Full Staff Thread</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
