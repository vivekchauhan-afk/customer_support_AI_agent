import React from 'react';
import { Check, Receipt, RefreshCw } from 'lucide-react';
import { Refund } from '../types';

interface RefundsTrackerProps {
  refunds: Refund[];
  loading: boolean;
  onRefresh: () => void;
}

export const RefundsTracker: React.FC<RefundsTrackerProps> = ({
  refunds,
  loading,
  onRefresh,
}) => {
  return (
    <section className="max-w-4xl mx-auto space-y-6 animate-rise">
      <div className="flex flex-wrap justify-between items-end gap-3 border-b border-[#E2E7EF] pb-4">
        <div>
          <h2 className="font-serif-display text-3xl text-[#0F1728]">
            Refund trackers
          </h2>
          <p className="text-sm text-[#414D63] mt-1">
            Follow each refund from request through policy check and settlement.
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

      {loading ? (
        <div className="p-10 text-center text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
          Loading refund records...
        </div>
      ) : refunds.length === 0 ? (
        <div className="p-12 bg-white border border-[#E2E7EF] rounded-[14px] text-center text-[#7C8798]">
          <Receipt className="w-9 h-9 mx-auto mb-2 text-[#CBD3DF]" />
          <p className="font-medium text-sm text-[#414D63]">No refunds requested yet.</p>
          <p className="text-xs text-[#7C8798] mt-1">
            Open the Support Bot whenever you want to start a return or refund.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {refunds.map((r) => {
            const isApproved = r.status === 'approved';
            const isEscalated = r.status === 'escalated' || r.status === 'pending';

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
                done: isApproved,
                active: isEscalated,
              },
              {
                title: 'Settlement',
                sub: isApproved ? 'Credited (3-5d)' : 'Awaiting final',
                done: isApproved,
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
                      <span className="font-mono-num text-[12px] text-[#7C8798]">
                        Ticket {r.ticket_id}
                      </span>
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

                {/* Calm 4-step Stepper */}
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
    </section>
  );
};
