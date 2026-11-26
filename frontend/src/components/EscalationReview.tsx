'use client';
import React, { useState } from 'react';
import { Escalation } from '../types';

interface EscalationReviewProps {
  escalations: Escalation[];
  authToken: string;
  onDecisionSubmitted: () => void;
}

export const EscalationReview: React.FC<EscalationReviewProps> = ({
  escalations,
  authToken,
  onDecisionSubmitted
}) => {
  const [internalNotes, setInternalNotes] = useState<Record<string, string>>({});

  const handleDecision = async (id: string, decision: 'approved' | 'rejected' | 'info_requested') => {
    try {
      await fetch(`/api/v1/escalations/${id}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          decision,
          internal_note: internalNotes[id] || ''
        })
      });
      onDecisionSubmitted();
    } catch (err) {
      console.error('Error submitting decision:', err);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-800">Support Staff Escalation Review</h2>
      {escalations.length === 0 ? (
        <div className="p-6 bg-white border border-slate-200 rounded-xl text-center text-slate-400">
          No escalations in queue. All refund thresholds verified.
        </div>
      ) : (
        escalations.map(esc => (
          <div key={esc.id} className="p-5 bg-white border border-slate-200 rounded-xl shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                {esc.id} (Ticket {esc.ticket_id})
              </span>
              <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                Decision: {esc.decision}
              </span>
            </div>
            <h4 className="text-sm font-semibold text-slate-800">{esc.summary}</h4>

            {esc.decision === 'pending' && (
              <div className="pt-2 flex items-center space-x-2">
                <input
                  type="text"
                  placeholder="Internal review note..."
                  value={internalNotes[esc.id] || ''}
                  onChange={e => setInternalNotes({ ...internalNotes, [esc.id]: e.target.value })}
                  className="flex-1 text-xs border border-slate-300 rounded px-3 py-1.5"
                />
                <button
                  onClick={() => handleDecision(esc.id, 'approved')}
                  className="px-3 py-1.5 bg-emerald-600 text-white rounded text-xs font-medium hover:bg-emerald-700"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleDecision(esc.id, 'rejected')}
                  className="px-3 py-1.5 bg-rose-600 text-white rounded text-xs font-medium hover:bg-rose-700"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
};
