import React, { useEffect, useState } from 'react';
import { CheckCircle, Sparkles, X, Zap } from 'lucide-react';
import { api } from '../api/client';
import { Order } from '../types';

interface NewTicketModalProps {
  isOpen: boolean;
  authToken: string;
  orders: Order[];
  presetOrderId?: string;
  presetCategory?: string;
  presetIssueDate?: string;
  presetSubject?: string;
  presetDescription?: string;
  presetAnswers?: Record<string, string>;
  onClose: () => void;
  onSubmit: (payload: {
    order_id: string | null;
    category: string;
    subject: string;
    description: string;
  }) => Promise<void>;
}

export const NewTicketModal: React.FC<NewTicketModalProps> = ({
  isOpen,
  authToken,
  orders,
  presetOrderId = '',
  presetCategory = 'Refunds & Returns',
  presetIssueDate = '',
  presetSubject = '',
  presetDescription = '',
  presetAnswers = {},
  onClose,
  onSubmit,
}) => {
  const [orderId, setOrderId] = useState(presetOrderId);
  const [category, setCategory] = useState(presetCategory);
  const [issueDate, setIssueDate] = useState(presetIssueDate);
  const [subject, setSubject] = useState(presetSubject);
  const [description, setDescription] = useState(presetDescription);
  const [submitting, setSubmitting] = useState(false);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setOrderId(presetOrderId);
      setCategory(presetCategory || 'Refunds & Returns');
      const matchedOrder = orders.find((o) => o.id === presetOrderId);
      const defaultDate =
        presetIssueDate ||
        (matchedOrder?.delivery_date
          ? matchedOrder.delivery_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10));
      setIssueDate(defaultDate);
      setSubject(presetSubject);
      setDescription(presetDescription);
      setError('');
    }
  }, [
    isOpen,
    orders,
    presetOrderId,
    presetCategory,
    presetIssueDate,
    presetSubject,
    presetDescription,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, submitting, onClose]);

  const handleOrderChange = (newOid: string) => {
    setOrderId(newOid);
    const matched = orders.find((o) => o.id === newOid);
    if (matched?.delivery_date) {
      setIssueDate(matched.delivery_date.slice(0, 10));
    }
  };

  const handleWriteWithAI = async () => {
    setAiDrafting(true);
    setError('');
    try {
      const draft = await api.draftTicketWithAi(authToken, {
        order_id: orderId || null,
        category,
        issue_date: issueDate,
        answers: presetAnswers,
        raw_notes: description,
      });
      setSubject(draft.subject);
      setDescription(draft.description);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI draft failed');
    } finally {
      setAiDrafting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        order_id: orderId || null,
        category,
        subject: subject.trim(),
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ticket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Backdrop Scrim */}
      <div
        onClick={() => !submitting && onClose()}
        className={`fixed inset-0 bg-[#0F1728]/25 backdrop-blur-[2px] z-40 transition-opacity duration-200 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Right Slide-Over Panel (inspired by Freshservice TicketPanel) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-hidden={!isOpen}
        className={`fixed top-0 right-0 bottom-0 w-full max-w-[460px] bg-white border-l border-[#E2E7EF] shadow-[-12px_0_36px_-12px_rgba(15,23,40,0.18)] z-50 flex flex-col transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Head */}
        <div className="px-6 py-4 border-b border-[#E2E7EF] flex items-center justify-between bg-[#F5F7FA]">
          <div>
            <h3 className="text-[15.5px] font-semibold text-[#0F1728]">
              Hand this to support
            </h3>
            <p className="text-xs text-[#7C8798] mt-0.5">
              Pre-filled from your troubleshooting check. Review or polish with AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[8px] grid place-items-center text-[#7C8798] hover:text-[#0F1728] hover:bg-white border border-transparent hover:border-[#E2E7EF] transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleFormSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-4 chat-scroll"
        >
          {error && (
            <div className="p-3 bg-[#FBEAEA] border border-[#E4C3C3] text-[#B42323] text-xs rounded-[10px]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#414D63] mb-1.5">
                Order ID
              </label>
              <select
                value={orderId}
                onChange={(e) => handleOrderChange(e.target.value)}
                className="w-full text-[13.5px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3 py-2 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
              >
                <option value="">General inquiry</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} (₹{o.total_amount.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#414D63] mb-1.5">
                Issue / Delivery Date
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full text-[13.5px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3 py-2 text-[#0F1728] font-mono-num focus:bg-white focus:outline-none focus:border-[#2A62D9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#414D63] mb-1.5">
              Category / Issue Type
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full text-[13.5px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3 py-2 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
            >
              <option value="Refunds & Returns">Refunds &amp; Returns</option>
              <option value="Damaged / Defective Item">Damaged / Defective Item</option>
              <option value="Delivery Delay">Delivery Delay</option>
              <option value="Wrong Item Received">Wrong Item Received</option>
              <option value="Billing / Payment">Billing / Payment</option>
              <option value="Electronics">Electronics</option>
              <option value="Clothing">Clothing</option>
              <option value="General Support">General Support</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#414D63] mb-1.5">
              Subject, drafted from your session
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Refund request for Order ORD-1001"
              className="w-full text-[14px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3.5 py-2.5 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label className="block text-[12px] font-medium text-[#414D63]">
                What support will read first
              </label>
              <button
                type="button"
                disabled={aiDrafting}
                onClick={handleWriteWithAI}
                className="px-2.5 py-1 bg-[#EAF0FC] hover:bg-[#dce6fa] text-[#1B49A8] border border-[#C6D6F5] rounded-[8px] text-[12px] font-medium flex items-center space-x-1 transition disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiDrafting ? 'Writing with AI...' : 'Write with AI'}</span>
              </button>
            </div>
            <textarea
              required
              minLength={5}
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue or click Write with AI..."
              className="w-full text-[14px] leading-relaxed bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3.5 py-2.5 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
            />
          </div>

          {/* Info Callout */}
          <div className="p-3.5 rounded-[12px] bg-[#F5F7FA] border border-[#E2E7EF] flex items-start space-x-3">
            <div className="w-7 h-7 rounded-[8px] bg-[#EAF0FC] text-[#2A62D9] grid place-items-center flex-none mt-0.5">
              <Zap className="w-4 h-4" />
            </div>
            <p className="text-[12.5px] text-[#414D63] leading-relaxed">
              Your order details, return window check, and troubleshooting notes travel
              with the ticket. Refunds over ₹5,000 are routed to senior staff for approval.
            </p>
          </div>

          <div className="pt-3 border-t border-[#E2E7EF] flex justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[13.5px] font-medium text-[#414D63] hover:bg-[#F5F7FA] rounded-[10px] border border-[#E2E7EF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-[13.5px] font-semibold bg-[#2A62D9] hover:bg-[#1B49A8] disabled:opacity-50 text-white rounded-[10px] flex items-center space-x-1.5"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{submitting ? 'Finalizing...' : 'Finalize Ticket'}</span>
            </button>
          </div>
        </form>
      </aside>
    </>
  );
};
