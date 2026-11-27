import React, { useState } from 'react';
import { Archive, Bot, CheckCircle, HelpCircle, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { Escalation, Ticket } from '../types';

interface EscalationReviewProps {
  escalations: Escalation[];
  tickets?: Ticket[];
  authToken: string;
  loading: boolean;
  onRefresh: () => void;
  onDecisionSubmitted: () => void;
  onInspectTicket: (ticketId: string) => void;
  onInspectBotDetails: (ticketId: string) => void;
}

const DECISION_BADGE: Record<string, string> = {
  pending: 'bg-[#FBEFE6] text-[#B4531B]',
  approved: 'bg-[#E6F4EE] text-[#158256]',
  rejected: 'bg-[#FBEAEA] text-[#B42323]',
  info_requested: 'bg-[#EAF0FC] text-[#1B49A8]',
};

export const EscalationReview: React.FC<EscalationReviewProps> = ({
  escalations,
  tickets = [],
  authToken,
  loading,
  onRefresh,
  onDecisionSubmitted,
  onInspectTicket,
  onInspectBotDetails,
}) => {
  const [internalNotes, setInternalNotes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const ticketStatusById = React.useMemo(() => {
    const map: Record<string, Ticket> = {};
    for (const t of tickets) map[t.id] = t;
    return map;
  }, [tickets]);

  const handleCloseIssue = async (esc: Escalation) => {
    setSubmittingId(esc.id);
    setError('');
    try {
      const note =
        (internalNotes[esc.id] || '').trim() ||
        'Issue reviewed and closed by support staff.';
      await api.updateTicketStatus(authToken, esc.ticket_id, 'closed', note);
      setInternalNotes((prev) => ({ ...prev, [esc.id]: '' }));
      onDecisionSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error closing issue');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDecision = async (
    id: string,
    decision: 'approved' | 'rejected' | 'info_requested'
  ) => {
    setSubmittingId(id);
    setError('');
    try {
      await api.submitEscalationDecision(
        authToken,
        id,
        decision,
        internalNotes[id] || ''
      );
      onDecisionSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error submitting decision');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section className="max-w-5xl mx-auto space-y-6 animate-rise">
      <div className="flex flex-wrap justify-between items-end gap-3 border-b border-[#E2E7EF] pb-4">
        <div>
          <h2 className="font-serif-display text-3xl text-[#0F1728]">
            Escalation review queue
          </h2>
          <p className="text-sm text-[#414D63] mt-1">
            Approve or reject high-value refunds over ₹5,000 and escalated customer cases.
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="h-9 px-3.5 bg-white border border-[#E2E7EF] hover:border-[#CBD3DF] rounded-[10px] text-[13px] font-medium text-[#414D63] flex items-center space-x-1.5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-[#FBEAEA] border border-[#E4C3C3] rounded-[10px] text-xs text-[#B42323]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
          Loading escalation queue...
        </div>
      ) : escalations.length === 0 ? (
        <div className="p-10 bg-white border border-[#E2E7EF] rounded-[14px] text-center text-[#7C8798] text-sm">
          No escalations requiring review. All clear.
        </div>
      ) : (
        <div className="space-y-3.5">
          {escalations.map((esc) => {
            const isPending = esc.decision === 'pending';
            return (
              <div
                key={esc.id}
                className="p-5 bg-white border border-[#E2E7EF] rounded-[14px] space-y-3"
              >
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-[11.5px] font-semibold text-[#414D63] bg-[#EDF1F6] px-2 py-0.5 rounded-[6px]">
                      {esc.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectTicket(esc.ticket_id)}
                      className="font-mono-num text-[12px] font-semibold text-[#2A62D9] hover:underline"
                    >
                      Ticket {esc.ticket_id}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectBotDetails(esc.ticket_id)}
                      className="inline-flex items-center space-x-1.5 text-[11.5px] font-semibold text-[#1B49A8] bg-[#EAF0FC] hover:bg-[#dce6fa] border border-[#C6D6F5] px-2.5 py-0.5 rounded-[7px] transition"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI Bot Details</span>
                    </button>
                  </div>
                  <span
                    className={`text-[11px] font-semibold capitalize px-2.5 py-0.5 rounded-full ${
                      DECISION_BADGE[esc.decision] || 'bg-[#EDF1F6] text-[#414D63]'
                    }`}
                  >
                    {esc.decision}
                  </span>
                </div>

                <div>
                  <h4 className="text-[14.5px] font-semibold text-[#0F1728]">
                    {esc.summary}
                  </h4>
                  <p className="text-[12.5px] text-[#7C8798] mt-1">
                    Internal note: {esc.internal_note || 'None'}
                  </p>
                </div>

                {isPending ? (
                  <div className="pt-3 border-t border-[#E2E7EF] flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      placeholder="Add closing or staff review note..."
                      value={internalNotes[esc.id] || ''}
                      onChange={(e) =>
                        setInternalNotes({ ...internalNotes, [esc.id]: e.target.value })
                      }
                      className="text-[13px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[9px] px-3 py-1.5 flex-1 min-w-[200px] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submittingId === esc.id}
                        onClick={() => handleDecision(esc.id, 'approved')}
                        className="px-3 py-1.5 bg-[#158256] hover:bg-[#116945] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Approve Refund</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === esc.id}
                        onClick={() => handleDecision(esc.id, 'rejected')}
                        className="px-3 py-1.5 bg-[#B42323] hover:bg-[#921c1c] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === esc.id}
                        onClick={() => handleDecision(esc.id, 'info_requested')}
                        className="px-3 py-1.5 bg-[#414D63] hover:bg-[#0F1728] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Request Info</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === esc.id}
                        onClick={() => handleCloseIssue(esc)}
                        className="px-3 py-1.5 bg-[#0F1728] hover:bg-[#1B49A8] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Close Issue</span>
                      </button>
                    </div>
                  </div>
                ) : ticketStatusById[esc.ticket_id]?.status === 'closed' ? (
                  <div className="text-[12px] text-[#158256] pt-2.5 border-t border-[#E2E7EF] flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium flex items-center space-x-1.5">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>
                        Issue closed
                        {ticketStatusById[esc.ticket_id]?.closing_note
                          ? ` · Note: ${ticketStatusById[esc.ticket_id]?.closing_note}`
                          : ''}
                      </span>
                    </span>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#E2E7EF] flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      placeholder="Add closing note visible to customer..."
                      value={internalNotes[esc.id] || ''}
                      onChange={(e) =>
                        setInternalNotes({ ...internalNotes, [esc.id]: e.target.value })
                      }
                      className="text-[13px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[9px] px-3 py-1.5 flex-1 min-w-[200px] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
                    />
                    <button
                      type="button"
                      disabled={submittingId === esc.id}
                      onClick={() => handleCloseIssue(esc)}
                      className="px-3 py-1.5 bg-[#0F1728] hover:bg-[#1B49A8] disabled:opacity-50 text-white rounded-[9px] text-xs font-semibold flex items-center space-x-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{submittingId === esc.id ? 'Closing...' : 'Close Issue'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
