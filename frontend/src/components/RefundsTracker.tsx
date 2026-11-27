import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  Receipt,
  RefreshCw,
  Ticket as TicketIcon,
} from 'lucide-react';
import { Refund, Ticket } from '../types';

interface RefundsTrackerProps {
  refunds: Refund[];
  tickets: Ticket[];
  loading: boolean;
  onRefresh: () => void;
  onOpenTicketChat: (ticketId: string) => void;
}

const TICKET_STATUS_STYLE: Record<string, string> = {
  open: 'bg-[#EAF0FC] text-[#1B49A8]',
  in_progress: 'bg-[#EDF1F6] text-[#414D63]',
  escalated: 'bg-[#FBEFE6] text-[#B4531B]',
  resolved: 'bg-[#E6F4EE] text-[#158256]',
  closed: 'bg-[#0F1728] text-white',
};

const TICKET_STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  escalated: 'Escalated',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const RefundsTracker: React.FC<RefundsTrackerProps> = ({
  refunds,
  tickets,
  loading,
  onRefresh,
  onOpenTicketChat,
}) => {
  const [tab, setTab] = useState<'all' | 'tickets' | 'refunds'>('all');

  const ticketById = React.useMemo(() => {
    const map: Record<string, Ticket> = {};
    for (const t of tickets) map[t.id] = t;
    return map;
  }, [tickets]);

  const showTickets = tab === 'all' || tab === 'tickets';
  const showRefunds = tab === 'all' || tab === 'refunds';

  return (
    <section className="max-w-4xl mx-auto space-y-6 animate-rise">
      <div className="flex flex-wrap justify-between items-end gap-3 border-b border-[#E2E7EF] pb-4">
        <div>
          <h2 className="font-serif-display text-3xl text-[#0F1728]">
            Refund &amp; issue trackers
          </h2>
          <p className="text-sm text-[#414D63] mt-1">
            Follow your support tickets, admin closing notes, and refund payouts in one place.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <div className="inline-flex bg-[#EDF1F6] p-1 rounded-[10px]">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-[7px] transition ${
                tab === 'all'
                  ? 'bg-white text-[#0F1728] shadow-xs'
                  : 'text-[#414D63] hover:text-[#0F1728]'
              }`}
            >
              All ({tickets.length + refunds.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tickets')}
              className={`px-3 py-1 text-xs font-semibold rounded-[7px] transition ${
                tab === 'tickets'
                  ? 'bg-white text-[#0F1728] shadow-xs'
                  : 'text-[#414D63] hover:text-[#0F1728]'
              }`}
            >
              Tickets ({tickets.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('refunds')}
              className={`px-3 py-1 text-xs font-semibold rounded-[7px] transition ${
                tab === 'refunds'
                  ? 'bg-white text-[#0F1728] shadow-xs'
                  : 'text-[#414D63] hover:text-[#0F1728]'
              }`}
            >
              Refunds ({refunds.length})
            </button>
          </div>
          <button
            onClick={onRefresh}
            className="h-9 px-3.5 bg-white border border-[#E2E7EF] hover:border-[#CBD3DF] rounded-[10px] text-[13px] font-medium text-[#414D63] flex items-center space-x-1.5 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
          Loading trackers...
        </div>
      ) : (
        <>
          {/* Ticket & Issue Resolution Tracker (tracks Open, Escalated, Resolved & Closed issues) */}
          {showTickets && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8798]">
                  Support Tickets &amp; Closed Issues ({tickets.length})
                </h3>
              </div>

              {tickets.length === 0 ? (
                <div className="p-8 bg-white border border-[#E2E7EF] rounded-[14px] text-center text-[#7C8798]">
                  <TicketIcon className="w-8 h-8 mx-auto mb-2 text-[#CBD3DF]" />
                  <p className="font-medium text-sm text-[#414D63]">
                    No support tickets raised yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {tickets.map((t) => {
                    const isClosed = t.status === 'closed';
                    const isResolved = t.status === 'resolved';
                    const isEscalated = t.status === 'escalated';
                    const isDone = isClosed || isResolved;

                    const steps = [
                      { title: 'Ticket Raised', sub: 'Logged safely', done: true, active: false },
                      { title: 'AI Triage', sub: 'Policy checked', done: true, active: false },
                      {
                        title: isEscalated ? 'Staff Escalation' : 'Team Review',
                        sub: isEscalated ? 'Pending staff' : isDone ? 'Completed' : 'In queue',
                        done: isDone,
                        active: !isDone,
                      },
                      {
                        title: isClosed ? 'Closed' : 'Resolved',
                        sub: isClosed ? 'Case finalized' : isResolved ? 'Completed' : 'Pending closure',
                        done: isDone,
                        active: false,
                      },
                    ];

                    return (
                      <div
                        key={t.id}
                        className="bg-white rounded-[16px] border border-[#E2E7EF] p-5 space-y-4"
                      >
                        <div className="flex flex-wrap justify-between items-start gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-[12px] font-semibold text-[#1B49A8] bg-[#EAF0FC] px-2.5 py-0.5 rounded-[7px] border border-[#C6D6F5]">
                                {t.id}
                              </span>
                              {t.order_id && (
                                <span className="font-mono-num text-[12px] text-[#414D63] bg-[#EDF1F6] px-2 py-0.5 rounded-[6px]">
                                  Order {t.order_id}
                                </span>
                              )}
                              <span className="text-[12px] text-[#7C8798]">
                                {t.category}
                              </span>
                            </div>
                            <h4 className="text-[16px] font-semibold text-[#0F1728] pt-0.5">
                              {t.subject}
                            </h4>
                            <p className="text-[13px] text-[#414D63] line-clamp-2">
                              {t.description}
                            </p>
                          </div>

                          <div className="flex flex-col items-end space-y-2">
                            <span
                              className={`text-[11.5px] font-semibold px-3 py-1 rounded-full ${
                                TICKET_STATUS_STYLE[t.status] || 'bg-[#EDF1F6] text-[#414D63]'
                              }`}
                            >
                              {TICKET_STATUS_LABEL[t.status] || t.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenTicketChat(t.id)}
                              className="inline-flex items-center space-x-1 text-xs font-medium text-[#1B49A8] hover:underline"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>View Conversation</span>
                            </button>
                          </div>
                        </div>

                        {t.closing_note && (
                          <div className="p-3 rounded-[10px] bg-[#F5F7FA] border border-[#E2E7EF] text-[13px] text-[#0F1728]">
                            <span className="font-semibold text-[#158256]">
                              Support Closing Note:{' '}
                            </span>
                            <span>{t.closing_note}</span>
                          </div>
                        )}

                        <div className="border-t border-[#E2E7EF] pt-3.5">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                            {steps.map((s, idx) => (
                              <div key={s.title} className="flex flex-col items-center">
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold mb-1 ${
                                    s.done
                                      ? 'bg-[#158256] text-white'
                                      : s.active
                                      ? 'bg-[#EAF0FC] text-[#1B49A8] border border-[#2A62D9]'
                                      : 'bg-[#EDF1F6] text-[#7C8798]'
                                  }`}
                                >
                                  {s.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <span className="text-[12px] font-medium text-[#0F1728]">
                                  {s.title}
                                </span>
                                <span className="text-[11px] text-[#7C8798]">{s.sub}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Refund Payout Tracker */}
          {showRefunds && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7C8798]">
                  Refund Payout Trackers ({refunds.length})
                </h3>
              </div>

              {refunds.length === 0 ? (
                <div className="p-10 bg-white border border-[#E2E7EF] rounded-[14px] text-center text-[#7C8798]">
                  <Receipt className="w-8 h-8 mx-auto mb-2 text-[#CBD3DF]" />
                  <p className="font-medium text-sm text-[#414D63]">
                    No refunds requested yet.
                  </p>
                  <p className="text-xs text-[#7C8798] mt-1">
                    Open the Support Bot whenever you want to start a return or refund.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {refunds.map((r) => {
                    const isApproved = r.status === 'approved';
                    const isEscalated = r.status === 'escalated' || r.status === 'pending';
                    const linkedTicket = ticketById[r.ticket_id];

                    const statusBadge = isApproved
                      ? 'bg-[#E6F4EE] text-[#158256]'
                      : isEscalated
                      ? 'bg-[#FBEFE6] text-[#B4531B]'
                      : 'bg-[#FBEAEA] text-[#B42323]';

                    const steps = [
                      { title: 'Requested', sub: 'Logged safely', done: true, active: false },
                      { title: 'Policy check', sub: 'Window & owner', done: true, active: false },
                      {
                        title: isEscalated ? 'Staff review' : 'Threshold check',
                        sub: isEscalated ? 'Over ₹5,000' : 'Auto checked',
                        done: isApproved || r.status === 'rejected',
                        active: isEscalated,
                      },
                      {
                        title: linkedTicket?.status === 'closed' ? 'Ticket Closed' : 'Settlement',
                        sub: isApproved
                          ? 'Credited (3-5d)'
                          : r.status === 'rejected'
                          ? 'Rejected'
                          : 'Awaiting final',
                        done: isApproved || linkedTicket?.status === 'closed',
                        active: false,
                      },
                    ];

                    return (
                      <div
                        key={r.id}
                        className="bg-white rounded-[16px] border border-[#E2E7EF] p-6 space-y-5"
                      >
                        <div className="flex flex-wrap justify-between items-start gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-[12px] font-semibold text-[#0F1728] bg-[#EDF1F6] px-2.5 py-0.5 rounded-[7px]">
                                {r.id}
                              </span>
                              <span className="font-mono-num text-[12px] text-[#2A62D9] font-medium">
                                Order {r.order_id}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenTicketChat(r.ticket_id)}
                                className="font-mono-num text-[12px] text-[#7C8798] hover:text-[#2A62D9] hover:underline"
                              >
                                Ticket {r.ticket_id}
                                {linkedTicket ? ` (${linkedTicket.status})` : ''}
                              </button>
                            </div>
                            <h4 className="text-xl font-semibold text-[#0F1728] num mt-2">
                              ₹{r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </h4>
                            <p className="text-[13px] text-[#414D63] mt-0.5">{r.reason}</p>
                          </div>
                          <div className="text-right">
                            <span
                              className={`text-[12px] font-semibold capitalize px-3 py-1 rounded-full ${statusBadge}`}
                            >
                              {r.status}
                            </span>
                            <div className="text-[11.5px] text-[#7C8798] mt-1.5 num">
                              {new Date(r.created_at).toLocaleString()}
                            </div>
                          </div>
                        </div>

                        {linkedTicket?.closing_note && (
                          <div className="p-3 rounded-[10px] bg-[#F5F7FA] border border-[#E2E7EF] text-[13px] text-[#0F1728]">
                            <span className="font-semibold text-[#158256]">
                              Staff Note:{' '}
                            </span>
                            <span>{linkedTicket.closing_note}</span>
                          </div>
                        )}

                        <div className="border-t border-[#E2E7EF] pt-4">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                            {steps.map((s, idx) => (
                              <div key={s.title} className="flex flex-col items-center">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold mb-1.5 ${
                                    s.done
                                      ? 'bg-[#158256] text-white'
                                      : s.active
                                      ? 'bg-[#FBEFE6] text-[#B4531B] border border-[#B4531B]'
                                      : 'bg-[#EDF1F6] text-[#7C8798]'
                                  }`}
                                >
                                  {s.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                                </div>
                                <span className="text-[12.5px] font-medium text-[#0F1728]">
                                  {s.title}
                                </span>
                                <span className="text-[11px] text-[#7C8798]">{s.sub}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};
