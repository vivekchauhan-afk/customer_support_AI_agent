import React, { useState } from 'react';
import { Archive, Bot, Search, Shield, X } from 'lucide-react';
import { api } from '../api/client';
import { AuditLog, Ticket } from '../types';

interface StaffTicketsViewProps {
  tickets: Ticket[];
  auditLogs: AuditLog[];
  authToken: string;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  onInspectTicket: (ticketId: string) => void;
  onInspectBotDetails: (ticketId: string) => void;
  onTicketUpdated: () => void;
}

export const StaffTicketsView: React.FC<StaffTicketsViewProps> = ({
  tickets,
  auditLogs,
  authToken,
  statusFilter,
  onStatusFilterChange,
  onInspectTicket,
  onInspectBotDetails,
  onTicketUpdated,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [subTab, setSubTab] = useState<'tickets' | 'audit'>('tickets');
  const [closingTicket, setClosingTicket] = useState<Ticket | null>(null);
  const [closingNote, setClosingNote] = useState('');
  const [closingSaving, setClosingSaving] = useState(false);
  const [closeError, setCloseError] = useState('');

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingTicket) return;
    setClosingSaving(true);
    setCloseError('');
    try {
      await api.updateTicketStatus(
        authToken,
        closingTicket.id,
        'closed',
        closingNote.trim() || 'Issue reviewed and closed by support staff.'
      );
      setClosingTicket(null);
      setClosingNote('');
      onTicketUpdated();
    } catch (err) {
      setCloseError(err instanceof Error ? err.message : 'Failed to close ticket');
    } finally {
      setClosingSaving(false);
    }
  };

  const filteredTickets = tickets.filter((t) => {
    const q = searchQuery.toLowerCase();
    return (
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      (t.customer_display_name || '').toLowerCase().includes(q)
    );
  });

  return (
    <section className="max-w-6xl mx-auto space-y-5 animate-rise">
      <div className="flex flex-wrap justify-between items-end gap-3 border-b border-[#E2E7EF] pb-4">
        <div>
          <h2 className="font-serif-display text-3xl text-[#0F1728]">
            Support operations &amp; audit trail
          </h2>
          <p className="text-sm text-[#414D63] mt-1">
            Customer private data is masked in operational views.
          </p>
        </div>

        <div className="flex items-center space-x-1.5 bg-[#EDF1F6] p-1 rounded-[10px]">
          <button
            type="button"
            onClick={() => setSubTab('tickets')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] transition ${
              subTab === 'tickets'
                ? 'bg-white text-[#0F1728] shadow-sm'
                : 'text-[#414D63] hover:text-[#0F1728]'
            }`}
          >
            All Tickets ({filteredTickets.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] flex items-center space-x-1 transition ${
              subTab === 'audit'
                ? 'bg-white text-[#0F1728] shadow-sm'
                : 'text-[#414D63] hover:text-[#0F1728]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-[#158256]" />
            <span>Audit Trail ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'tickets' ? (
        <>
          <div className="flex flex-wrap gap-2.5 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#7C8798] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ticket ID, subject, or masked customer..."
                className="w-full text-[13px] border border-[#E2E7EF] rounded-[10px] pl-9 pr-3 py-2 bg-white focus:outline-none focus:border-[#2A62D9]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="text-[13px] border border-[#E2E7EF] rounded-[10px] px-3 py-2 bg-white font-medium text-[#414D63]"
            >
              <option value="">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <div className="bg-white rounded-[14px] border border-[#E2E7EF] overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2E7EF] text-sm">
              <thead className="bg-[#F5F7FA] text-[#7C8798] font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 text-left">Ticket</th>
                  <th className="py-3 px-4 text-left">Subject</th>
                  <th className="py-3 px-4 text-left">Customer (Masked PII)</th>
                  <th className="py-3 px-4 text-left">Category</th>
                  <th className="py-3 px-4 text-left">Priority</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E7EF]">
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-[#7C8798]">
                      No matching tickets found.
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F5F7FA] transition">
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold text-[#1B49A8]">
                        {t.id}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#0F1728]">
                        {t.subject}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-[#0F1728]">
                          {t.customer_display_name || `Customer #${t.customer_id}`}
                        </div>
                        <div className="text-[11px] text-[#7C8798] font-mono-num">
                          {t.customer_masked_email || ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#414D63] text-xs">{t.category}</td>
                      <td className="py-3 px-4 text-xs font-medium capitalize text-[#414D63]">
                        {t.priority}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-[11px] font-semibold capitalize px-2.5 py-0.5 rounded-full ${
                            t.status === 'escalated'
                              ? 'bg-[#FBEFE6] text-[#B4531B]'
                              : t.status === 'resolved'
                              ? 'bg-[#E6F4EE] text-[#158256]'
                              : 'bg-[#EDF1F6] text-[#414D63]'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectBotDetails(t.id)}
                            className="inline-flex items-center space-x-1 text-xs text-[#414D63] hover:text-[#0F1728] font-medium px-2.5 py-1 rounded-[8px] bg-[#F5F7FA] border border-[#E2E7EF] transition"
                          >
                            <Bot className="w-3.5 h-3.5 text-[#2A62D9]" />
                            <span>Bot Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectTicket(t.id)}
                            className="text-xs text-[#1B49A8] hover:text-[#2A62D9] font-semibold px-2.5 py-1 rounded-[8px] bg-[#EAF0FC] border border-[#C6D6F5]"
                          >
                            Inspect
                          </button>
                          {t.status !== 'closed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setClosingTicket(t);
                                setClosingNote('');
                                setCloseError('');
                              }}
                              className="inline-flex items-center space-x-1 text-xs text-white bg-[#0F1728] hover:bg-[#1B49A8] font-semibold px-2.5 py-1 rounded-[8px] transition"
                            >
                              <Archive className="w-3 h-3" />
                              <span>Close</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-[14px] border border-[#E2E7EF] overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E2E7EF] text-xs">
            <thead className="bg-[#F5F7FA] text-[#7C8798] font-semibold text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4 text-left">Timestamp</th>
                <th className="py-3 px-4 text-left">Event</th>
                <th className="py-3 px-4 text-left">Entity</th>
                <th className="py-3 px-4 text-left">Actor Role</th>
                <th className="py-3 px-4 text-left">Scrubbed Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7EF]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#7C8798]">
                    No audit events recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F5F7FA]">
                    <td className="py-2.5 px-4 text-[#7C8798] font-mono-num">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#1B49A8]">
                      {log.event_type}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num">{log.entity_id}</td>
                    <td className="py-2.5 px-4 capitalize text-[#414D63]">
                      {log.actor_role}
                    </td>
                    <td className="py-2.5 px-4 font-mono-num text-[#414D63]">
                      {JSON.stringify(log.details || {})}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Close Issue with Closing Note Modal */}
      {closingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1728]/40 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-white rounded-[16px] border border-[#E2E7EF] shadow-xl overflow-hidden animate-rise">
            <div className="px-5 py-4 border-b border-[#E2E7EF] bg-[#F5F7FA] flex items-center justify-between">
              <div>
                <span className="font-mono-num text-[11px] font-semibold text-[#1B49A8]">
                  {closingTicket.id}
                </span>
                <h3 className="text-base font-semibold text-[#0F1728]">
                  Close issue with note
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setClosingTicket(null)}
                className="w-8 h-8 rounded-[8px] grid place-items-center text-[#7C8798] hover:bg-[#EDF1F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmClose} className="p-5 space-y-4">
              <p className="text-xs text-[#414D63]">
                Closing <b>{closingTicket.subject}</b> updates the ticket to{' '}
                <b>Closed</b> and shares your closing note on the customer tracker.
              </p>
              {closeError && (
                <div className="p-2.5 bg-[#FBEAEA] border border-[#E4C3C3] rounded-[8px] text-xs text-[#B42323]">
                  {closeError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#414D63] mb-1.5">
                  Closing note for customer &amp; audit log
                </label>
                <textarea
                  rows={3}
                  required
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  placeholder="e.g. Refund verified and closed. Payout will arrive in 3 to 5 business days."
                  className="w-full text-[13.5px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] p-3 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setClosingTicket(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#414D63] border border-[#E2E7EF] rounded-[9px] hover:bg-[#F5F7FA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={closingSaving}
                  className="px-4 py-2 text-xs font-semibold bg-[#0F1728] hover:bg-[#1B49A8] disabled:opacity-50 text-white rounded-[9px] flex items-center space-x-1.5"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{closingSaving ? 'Closing...' : 'Confirm Close Issue'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
