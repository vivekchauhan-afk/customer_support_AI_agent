import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  CreditCard,
  History,
  PackageCheck,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Ticket as TicketIcon,
  Truck,
  Wrench,
} from 'lucide-react';
import { api } from '../api/client';
import { Order, Ticket } from '../types';
import { ChatWidget } from './ChatWidget';
import { MarkdownText, stripMarkdownPreview } from './MarkdownText';

interface SupportBotViewProps {
  authToken: string;
  orders: Order[];
  tickets: Ticket[];
  selectedTicket: Ticket | null;
  presetOrderId?: string;
  openPastChatsKey?: number;
  onSelectTicket: (ticketId: string) => void;
  onTicketUpdated: () => void;
  onOpenRaiseTicket: (prefill: {
    orderId: string;
    category: string;
    issueDate: string;
    subject: string;
    description: string;
    answers: Record<string, string>;
  }) => void;
}

interface BotChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools?: string[];
  shouldEscalate?: boolean;
  escalationReason?: string | null;
  resolved?: 'solved' | 'not_yet' | null;
}

const TOPICS = [
  {
    id: 'Refunds & Returns',
    label: 'Refunds & Returns',
    desc: 'Check eligibility and start a return',
    color: 'bg-[#2A62D9]',
    Icon: RotateCcw,
  },
  {
    id: 'Damaged / Defective Item',
    label: 'Damaged or Defective',
    desc: 'Broken item or hardware issue',
    color: 'bg-[#B4531B]',
    Icon: Wrench,
  },
  {
    id: 'Delivery Delay',
    label: 'Delivery & Shipping',
    desc: 'Late parcel or tracking help',
    color: 'bg-[#158256]',
    Icon: Truck,
  },
  {
    id: 'Wrong Item Received',
    label: 'Wrong Item Received',
    desc: 'Different item or missing parts',
    color: 'bg-[#5B3BBD]',
    Icon: PackageCheck,
  },
  {
    id: 'Billing / Payment',
    label: 'Billing & Payment',
    desc: 'Charges, bank hold, or payout status',
    color: 'bg-[#0A9A9C]',
    Icon: CreditCard,
  },
  {
    id: 'General Support',
    label: 'Other Order Question',
    desc: 'Policy rules or account support',
    color: 'bg-[#414D63]',
    Icon: Sparkles,
  },
];

const TROUBLESHOOT_TIPS: Record<string, string[]> = {
  'Refunds & Returns': [
    'Keep the item unused with original packaging and brand tags attached.',
    'Return windows by category: Electronics (14 days), Clothing (30 days), Books (7 days), Perishables (1 day).',
    'Refunds up to ₹5,000 can be processed quickly after checks. Amounts over ₹5,000 go to senior staff review.',
  ],
  'Damaged / Defective Item': [
    'Inspect the outer carton and inner product seal for shipping damage.',
    'For electronics, test with another cable or restart the device first.',
    'Keep a quick photo of the shipping label and item handy for review.',
  ],
  'Delivery Delay': [
    'Verify the current order status under Orders before requesting cancellation.',
    'Check if building security or a household member accepted the parcel.',
    'Allow 24 hours if tracking shows out for delivery today.',
  ],
  'Wrong Item Received': [
    'Compare the product label on the box with your order details.',
    'Avoid opening sealed accessories if you plan to return the wrong item.',
  ],
  'Billing / Payment': [
    'Pending bank authorizations usually clear automatically in 2 to 3 business days.',
    'Approved refunds settle to your original payment method in 3 to 5 business days.',
  ],
  'General Support': [
    'Share your Order ID (for example ORD-1001) for specific policy and delivery checks.',
    'Never share full card numbers, PINs, or Aadhaar in chat. Sensitive PII is automatically masked.',
  ],
};

const STATUS_PILL: Record<string, string> = {
  open: 'bg-[#EAF0FC] text-[#1B49A8]',
  in_progress: 'bg-[#EDF1F6] text-[#414D63]',
  escalated: 'bg-[#FBEFE6] text-[#B4531B]',
  resolved: 'bg-[#E6F4EE] text-[#158256]',
  closed: 'bg-[#0F1728] text-white',
};

const STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  escalated: 'Escalated',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const SupportBotView: React.FC<SupportBotViewProps> = ({
  authToken,
  orders,
  tickets,
  selectedTicket,
  presetOrderId = '',
  openPastChatsKey = 0,
  onSelectTicket,
  onTicketUpdated,
  onOpenRaiseTicket,
}) => {
  const [showPreviousChats, setShowPreviousChats] = useState(openPastChatsKey > 0);
  const [ticketSearch, setTicketSearch] = useState('');

  useEffect(() => {
    if (openPastChatsKey > 0) {
      setShowPreviousChats(true);
    }
  }, [openPastChatsKey]);

  // Guided Clarification & Troubleshooting state
  const [category, setCategory] = useState('Refunds & Returns');
  const [selectedOrderId, setSelectedOrderId] = useState(presetOrderId);
  const [deliveredStatus, setDeliveredStatus] = useState('Yes, delivered');
  const [itemCondition, setItemCondition] = useState('Unused with original packaging');
  const [desiredOutcome, setDesiredOutcome] = useState('Full Refund');
  const [questionnaireLocked, setQuestionnaireLocked] = useState(false);

  // Interactive Bot Conversation
  const [botMessages, setBotMessages] = useState<BotChatItem[]>([]);
  const [botInput, setBotInput] = useState('');
  const [botLoading, setBotLoading] = useState(false);
  const [escalateUnlocked, setEscalateUnlocked] = useState(false);
  const [escalationNotice, setEscalationNotice] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (presetOrderId) {
      setSelectedOrderId(presetOrderId);
    }
  }, [presetOrderId]);

  useEffect(() => {
    if (botMessages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [botMessages.length, botLoading, escalateUnlocked]);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId);

  const askBot = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || botLoading) return;

    const userBubble: BotChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...botMessages, userBubble];
    setBotMessages(nextHistory);
    setBotLoading(true);

    try {
      const res = await api.supportAssist(authToken, {
        message: trimmed,
        order_id: selectedOrderId || null,
        category,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
      });
      const flagged = Boolean(res.should_escalate || res.kind === 'escalate');
      if (flagged) {
        setEscalateUnlocked(true);
        setEscalationNotice(
          res.escalation_reason ||
            'Your issue needs direct attention from our support team.'
        );
      }
      setBotMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          tools: res.tools_called?.map((t) => t.tool) || [],
          shouldEscalate: flagged,
          escalationReason: res.escalation_reason || null,
          resolved: null,
        },
      ]);
    } catch (err) {
      setEscalateUnlocked(true);
      setEscalationNotice('Assistant connection interrupted. You can raise a ticket directly.');
      setBotMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Could not reach the assistant right now. You can raise a ticket below.',
          shouldEscalate: true,
        },
      ]);
    } finally {
      setBotLoading(false);
    }
  };

  const handleRunCheck = async () => {
    setQuestionnaireLocked(true);
    const summaryPrompt = `Check ${category} for ${
      selectedOrderId ? `order ${selectedOrderId}` : 'my order'
    }. Delivery: ${deliveredStatus}. Condition: ${itemCondition}. Goal: ${desiredOutcome}.`;
    await askBot(summaryPrompt);
  };

  const handleSendInput = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = botInput.trim();
    if (!text || botLoading) return;
    setBotInput('');
    setQuestionnaireLocked(true);
    await askBot(text);
  };

  const handleResolutionChoice = (msgId: string, choice: 'solved' | 'not_yet') => {
    setBotMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, resolved: choice } : m))
    );
    if (choice === 'not_yet') {
      setEscalateUnlocked(true);
      setEscalationNotice(
        'Troubleshooting steps did not resolve the issue. Ready to send your details to support.'
      );
    }
  };

  const handleTriggerRaiseTicket = () => {
    const issueDate = selectedOrder?.delivery_date
      ? selectedOrder.delivery_date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const oidText = selectedOrderId ? ` for Order ${selectedOrderId}` : '';
    const autoSubject = `${category}${oidText}`;
    const lastUserNote = [...botMessages]
      .reverse()
      .find((m) => m.role === 'user')?.content;

    const autoDescription = [
      `Issue: ${category}`,
      selectedOrderId ? `Order ID: ${selectedOrderId}` : null,
      `Date: ${issueDate}`,
      `Delivery status: ${deliveredStatus}`,
      `Condition: ${itemCondition}`,
      `Requested outcome: ${desiredOutcome}`,
      lastUserNote ? `Customer note: ${lastUserNote}` : null,
    ]
      .filter(Boolean)
      .join('. ');

    onOpenRaiseTicket({
      orderId: selectedOrderId,
      category,
      issueDate,
      subject: autoSubject,
      description: autoDescription,
      answers: {
        delivered: deliveredStatus,
        condition: itemCondition,
        goal: desiredOutcome,
      },
    });
  };

  // --- Redesigned Past Chats & Tickets View (Inspired by Freshservice MyTickets + Workspace) ---
  if (showPreviousChats) {
    const q = ticketSearch.trim().toLowerCase();
    const filteredTickets = tickets.filter(
      (t) =>
        !q ||
        t.id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        (t.order_id || '').toLowerCase().includes(q)
    );

    return (
      <div className="max-w-6xl mx-auto h-full flex flex-col space-y-4 animate-rise">
        {/* Clean Editorial Sub-header */}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E2E7EF] pb-4">
          <div>
            <h2 className="font-serif-display text-3xl text-[#0F1728] leading-tight">
              Your past chats &amp; tickets
            </h2>
            <p className="text-[13.5px] text-[#414D63] mt-1">
              Review earlier bot conversations, check ticket progress, or send a follow-up note.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPreviousChats(false)}
            className="h-9 px-3.5 bg-white hover:bg-[#EDF1F6] text-[#0F1728] border border-[#CBD3DF] rounded-[10px] text-[13px] font-medium flex items-center space-x-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Support Bot</span>
          </button>
        </div>

        {/* Split Queue + Thread Pane (Freshservice .work / .mine pattern) */}
        <div className="flex-1 min-h-[540px] max-h-[680px] grid grid-cols-1 lg:grid-cols-[330px_1fr] bg-white rounded-[16px] border border-[#E2E7EF] overflow-hidden">
          {/* Queue List */}
          <div className="bg-[#F5F7FA] border-b lg:border-b-0 lg:border-r border-[#E2E7EF] flex flex-col min-h-0">
            <div className="p-3 border-b border-[#E2E7EF] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7C8798] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  placeholder="Search past chats or tickets..."
                  className="w-full h-9 pl-8 pr-3 bg-white border border-[#E2E7EF] focus:border-[#2A62D9] rounded-[10px] text-[13px] text-[#0F1728] placeholder-[#7C8798] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between px-1 text-[11.5px] text-[#7C8798]">
                <span>Showing {filteredTickets.length} ticket(s)</span>
                {selectedTicket && (
                  <span className="font-mono-num text-[#1B49A8]">
                    {selectedTicket.id}
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto chat-scroll p-2.5 space-y-2">
              {filteredTickets.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#7C8798]">
                  No past tickets found.
                </div>
              ) : (
                filteredTickets.map((t) => {
                  const isSelected = t.id === selectedTicket?.id;
                  const cleanPreview = stripMarkdownPreview(t.description || '');
                  const dateLabel = new Date(
                    t.updated_at || t.created_at
                  ).toLocaleDateString([], { month: 'short', day: 'numeric' });
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTicket(t.id)}
                      className={`w-full text-left p-3 rounded-[12px] border transition grid gap-1 ${
                        isSelected
                          ? 'bg-white border-[#2A62D9] shadow-[0_6px_18px_-12px_rgba(42,98,217,0.3)] ring-1 ring-[#C6D6F5]'
                          : 'bg-white/75 border-[#E2E7EF] hover:bg-white hover:border-[#CBD3DF]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-mono-num font-semibold text-[#7C8798]">
                          {t.id}
                        </span>
                        <span className="text-[#7C8798]">{dateLabel}</span>
                      </div>
                      <div className="text-[13.5px] font-semibold text-[#0F1728] leading-snug line-clamp-1">
                        {t.subject}
                      </div>
                      <div className="text-[12px] text-[#414D63] line-clamp-1">
                        {cleanPreview}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-[6px] ${
                            STATUS_PILL[t.status] || 'bg-[#EDF1F6] text-[#414D63]'
                          }`}
                        >
                          {STATUS_LABEL[t.status] || t.status}
                        </span>
                        {t.order_id && (
                          <span className="font-mono-num text-[11px] text-[#7C8798]">
                            {t.order_id}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Conversation Detail */}
          <div className="min-h-0 h-full overflow-hidden bg-white">
            {selectedTicket ? (
              <ChatWidget
                ticket={selectedTicket}
                authToken={authToken}
                isStaff={false}
                onTicketUpdated={onTicketUpdated}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-[#7C8798]">
                <div className="w-11 h-11 rounded-[12px] bg-[#F5F7FA] border border-[#E2E7EF] grid place-items-center mb-3">
                  <Bot className="w-5 h-5 text-[#2A62D9]" />
                </div>
                <h3 className="text-sm font-semibold text-[#0F1728]">
                  Select a ticket from the list
                </h3>
                <p className="text-xs text-[#7C8798] mt-1 max-w-xs">
                  Read earlier troubleshooting answers from the AI assistant or reply directly to support staff.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- Main Editorial Support Bot Screen ---
  const tips = TROUBLESHOOT_TIPS[category] || TROUBLESHOOT_TIPS['Refunds & Returns'];

  return (
    <div className="relative flex flex-col h-full">
      {/* Compact Top Action Strip with Previous Chats Button */}
      <div className="max-w-[780px] w-full mx-auto flex justify-between items-center pb-3">
        <div className="inline-flex items-center space-x-2 text-xs text-[#7C8798]">
          <span className="w-2 h-2 rounded-full bg-[#158256]" />
          <span>AI Support Bot · Plain-language troubleshooting</span>
        </div>
        <button
          type="button"
          onClick={() => setShowPreviousChats(true)}
          className="h-8 px-3 bg-white hover:bg-[#EDF1F6] text-[#414D63] border border-[#E2E7EF] rounded-[9px] text-[12.5px] font-medium flex items-center space-x-1.5 transition"
        >
          <History className="w-3.5 h-3.5 text-[#7C8798]" />
          <span>Past Chats ({tickets.length})</span>
        </button>
      </div>

      {/* Centered Editorial Thread */}
      <div className="flex-1 overflow-y-auto chat-scroll pb-32">
        <div className="max-w-[780px] mx-auto space-y-6">
          {/* Hero Header */}
          <div className="pt-2 animate-rise">
            <h2 className="font-serif-display text-[38px] sm:text-[42px] leading-[1.08] text-[#0F1728]">
              What can we help you with today?
            </h2>
            <p className="mt-2.5 text-[15px] text-[#414D63] max-w-[58ch] leading-relaxed">
              Pick a topic and answer a few quick questions. I will check your order
              and store return policy first, and escalate to a support ticket only when
              needed.
            </p>

            {/* 3x2 Topic Grid */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {TOPICS.map(({ id, label, desc, color, Icon }) => {
                const active = category === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setCategory(id);
                      setQuestionnaireLocked(false);
                    }}
                    className={`text-left p-3.5 rounded-[14px] bg-white border transition grid grid-cols-[36px_1fr] gap-3 items-center ${
                      active
                        ? 'border-[#2A62D9] ring-[3px] ring-[#EAF0FC]'
                        : 'border-[#E2E7EF] hover:border-[#CBD3DF] hover:shadow-sm'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-[10px] ${color} text-white grid place-items-center`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-[#0F1728] leading-tight">
                        {label}
                      </span>
                      <span className="block text-[12px] text-[#7C8798] truncate mt-0.5">
                        {desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clarification & Questionnaire Card */}
          <div className="relative rounded-[16px] bg-white border border-[#C6D6F5] shadow-[0_14px_34px_-18px_rgba(42,98,217,0.25)] overflow-hidden">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#2A62D9]" />
            <div className="flex items-center justify-between px-5 py-2.5 bg-[#EAF0FC] border-b border-[#C6D6F5] text-[12.5px] font-medium text-[#1B49A8]">
              <div className="flex items-center space-x-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#2A62D9] text-white grid place-items-center text-[11px] font-bold">
                  ?
                </span>
                <span>Quick clarification before troubleshooting</span>
              </div>
              <span className="text-xs opacity-80">
                {questionnaireLocked ? 'Checked' : 'Select details below'}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Order Selector */}
              <div>
                <label className="block text-[12.5px] font-medium text-[#414D63] mb-1.5">
                  1. Which order is this about?
                </label>
                <select
                  value={selectedOrderId}
                  onChange={(e) => {
                    setSelectedOrderId(e.target.value);
                    setQuestionnaireLocked(false);
                  }}
                  className="w-full text-[13.5px] bg-[#F5F7FA] border border-[#E2E7EF] rounded-[10px] px-3 py-2 text-[#0F1728] focus:bg-white focus:outline-none focus:border-[#2A62D9]"
                >
                  <option value="">No specific order / general question</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} · ₹{o.total_amount.toLocaleString('en-IN')} · {o.category} ({o.status})
                    </option>
                  ))}
                </select>
              </div>

              {/* Numbered Choice Pills */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <div className="text-[12.5px] font-medium text-[#414D63] mb-1.5">
                    2. Delivered yet?
                  </div>
                  <div className="space-y-1.5">
                    {['Yes, delivered', 'Not delivered yet', 'Partially delivered'].map(
                      (opt, idx) => {
                        const picked = deliveredStatus === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setDeliveredStatus(opt)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-[10px] border text-[12.5px] flex items-center space-x-2 transition ${
                              picked
                                ? 'bg-[#EAF0FC] border-[#2A62D9] text-[#0F1728] font-medium'
                                : 'bg-[#F5F7FA] border-[#E2E7EF] text-[#414D63] hover:bg-white'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-[6px] grid place-items-center text-[11px] flex-none ${
                                picked
                                  ? 'bg-[#2A62D9] text-white'
                                  : 'bg-[#EDF1F6] text-[#7C8798]'
                              }`}
                            >
                              {picked ? <Check className="w-3 h-3" /> : idx + 1}
                            </span>
                            <span className="truncate">{opt}</span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-[12.5px] font-medium text-[#414D63] mb-1.5">
                    3. Item condition?
                  </div>
                  <div className="space-y-1.5">
                    {[
                      'Unused with original packaging',
                      'Opened and defective',
                      'Damaged on arrival',
                    ].map((opt, idx) => {
                      const picked = itemCondition === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setItemCondition(opt)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-[10px] border text-[12.5px] flex items-center space-x-2 transition ${
                            picked
                              ? 'bg-[#EAF0FC] border-[#2A62D9] text-[#0F1728] font-medium'
                              : 'bg-[#F5F7FA] border-[#E2E7EF] text-[#414D63] hover:bg-white'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-[6px] grid place-items-center text-[11px] flex-none ${
                              picked
                                ? 'bg-[#2A62D9] text-white'
                                : 'bg-[#EDF1F6] text-[#7C8798]'
                            }`}
                          >
                            {picked ? <Check className="w-3 h-3" /> : idx + 1}
                          </span>
                          <span className="truncate">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[12.5px] font-medium text-[#414D63] mb-1.5">
                    4. Desired outcome?
                  </div>
                  <div className="space-y-1.5">
                    {['Full Refund', 'Replacement', 'Delivery Update'].map((opt, idx) => {
                      const picked = desiredOutcome === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDesiredOutcome(opt)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-[10px] border text-[12.5px] flex items-center space-x-2 transition ${
                            picked
                              ? 'bg-[#EAF0FC] border-[#2A62D9] text-[#0F1728] font-medium'
                              : 'bg-[#F5F7FA] border-[#E2E7EF] text-[#414D63] hover:bg-white'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-[6px] grid place-items-center text-[11px] flex-none ${
                              picked
                                ? 'bg-[#2A62D9] text-white'
                                : 'bg-[#EDF1F6] text-[#7C8798]'
                            }`}
                          >
                            {picked ? <Check className="w-3 h-3" /> : idx + 1}
                          </span>
                          <span className="truncate">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Numbered Troubleshooting Steps */}
              <div className="pt-3 border-t border-[#E2E7EF] space-y-2.5">
                <div className="text-[12.5px] font-semibold text-[#0F1728]">
                  Quick checks to try first ({category}):
                </div>
                <ol className="space-y-2">
                  {tips.map((tip, i) => (
                    <li
                      key={i}
                      className="grid grid-cols-[22px_1fr] gap-2.5 items-start text-[13px] text-[#414D63]"
                    >
                      <span className="w-[22px] h-[22px] rounded-full bg-[#EAF0FC] border border-[#C6D6F5] text-[#1B49A8] text-[11.5px] font-semibold grid place-items-center">
                        {i + 1}
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={botLoading}
                  onClick={handleRunCheck}
                  className="px-4 py-2 bg-[#2A62D9] hover:bg-[#1B49A8] disabled:opacity-50 text-white text-[13px] font-semibold rounded-[10px] transition"
                >
                  {botLoading ? 'Checking...' : 'Check with Support Bot'}
                </button>
                <span className="text-[12px] text-[#7C8798]">
                  Or type your own question below.
                </span>
              </div>
            </div>
          </div>

          {/* Bot Conversation Thread */}
          {botMessages.length > 0 && (
            <div className="space-y-5 pt-2">
              {botMessages.map((m, idx) => {
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="flex flex-col items-end animate-rise">
                      <div className="max-w-[78%] bg-[#EDF1F6] text-[#0F1728] px-4 py-2.5 rounded-[16px_16px_4px_16px] text-[14.5px] leading-relaxed">
                        {m.content}
                      </div>
                    </div>
                  );
                }

                const isLastBotMsg =
                  idx === botMessages.length - 1 && !botLoading;

                return (
                  <div key={m.id} className="space-y-2.5 animate-rise">
                    <div className="flex items-center space-x-2 text-[12px] text-[#7C8798]">
                      <span className="w-5 h-5 rounded-[6px] bg-[#2A62D9] text-white grid place-items-center">
                        <Bot className="w-3.5 h-3.5" />
                      </span>
                      <span className="font-medium text-[#414D63]">Support Agent</span>
                      {m.tools && m.tools.length > 0 && (
                        <span className="text-[11px] font-mono-num text-[#7C8798]">
                          · checked {m.tools.join(', ')}
                        </span>
                      )}
                    </div>
                    <div className="max-w-[66ch] pl-7">
                      <MarkdownText content={m.content} />
                    </div>

                    {/* Resolution confirmation pills when not already escalated */}
                    {!m.shouldEscalate && (isLastBotMsg || m.resolved) && (
                      <div className="pl-7 flex flex-wrap items-center gap-2.5 pt-1">
                        {m.resolved === 'solved' ? (
                          <span className="inline-flex items-center space-x-1.5 text-xs font-medium text-[#158256] bg-[#E6F4EE] px-3 py-1 rounded-full">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Marked as solved. Glad we could help!</span>
                          </span>
                        ) : (
                          <>
                            <span className="text-[13px] text-[#414D63]">
                              Did this solve it?
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(m.resolved)}
                              onClick={() => handleResolutionChoice(m.id, 'solved')}
                              className={`h-8 px-3.5 rounded-full text-[13px] font-medium border transition ${
                                m.resolved
                                  ? 'opacity-40 border-[#E2E7EF] bg-white'
                                  : 'bg-[#2A62D9] text-white border-[#2A62D9] hover:bg-[#1B49A8]'
                              }`}
                            >
                              Yes, solved
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(m.resolved)}
                              onClick={() => handleResolutionChoice(m.id, 'not_yet')}
                              className={`h-8 px-3.5 rounded-full text-[13px] font-medium border transition ${
                                m.resolved === 'not_yet'
                                  ? 'border-[#0F1728] bg-[#EDF1F6] text-[#0F1728]'
                                  : 'bg-white text-[#0F1728] border-[#CBD3DF] hover:border-[#0F1728]'
                              }`}
                            >
                              Not yet, escalate to support
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {botLoading && (
                <div className="flex items-center space-x-2 text-xs text-[#7C8798]">
                  <span className="w-2 h-2 rounded-full bg-[#2A62D9] animate-ping" />
                  <span>Checking order and policy...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}

          {/* Conditional Handoff Card — ONLY appears when bot escalates or customer clicks "Not yet" */}
          {escalateUnlocked && (
            <div className="relative rounded-[16px] bg-white border border-[#E2E7EF] shadow-sm overflow-hidden animate-rise">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#414D63]" />
              <div className="flex items-center justify-between px-5 py-2.5 bg-[#EDF1F6] border-b border-[#E2E7EF] text-[12.5px] font-medium text-[#414D63]">
                <div className="flex items-center space-x-2">
                  <span className="w-5 h-5 rounded-[6px] bg-[#414D63] text-white grid place-items-center">
                    <ShieldAlert className="w-3 h-3" />
                  </span>
                  <span>Ready to escalate to our support team</span>
                </div>
                <span className="text-[11.5px] text-[#7C8798]">
                  Auto-fills your ticket details
                </span>
              </div>
              <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="text-[13.5px] text-[#414D63] max-w-[52ch] space-y-1">
                  {escalationNotice && (
                    <p className="font-medium text-[#0F1728]">{escalationNotice}</p>
                  )}
                  <p>
                    Clicking <b>Raise a Ticket</b> opens the final review drawer with
                    your <b>{category}</b> category,{' '}
                    {selectedOrderId ? <b>{selectedOrderId}</b> : 'order selection'},
                    date, and troubleshooting notes already filled in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTriggerRaiseTicket}
                  className="px-4 py-2.5 bg-[#0F1728] hover:bg-[#1B49A8] text-white text-[13.5px] font-semibold rounded-[10px] flex items-center space-x-2 transition shadow-sm"
                >
                  <TicketIcon className="w-4 h-4" />
                  <span>Raise a Ticket</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Pill Composer */}
      <div className="sticky bottom-0 pt-3 pb-1 bg-gradient-to-t from-[#F5F7FA] via-[#F5F7FA] to-transparent">
        <form
          onSubmit={handleSendInput}
          className="max-w-[780px] mx-auto bg-white border border-[#CBD3DF] focus-within:border-[#2A62D9] focus-within:ring-[3px] focus-within:ring-[#EAF0FC] rounded-[20px] pl-4 pr-2 py-2 shadow-[0_12px_32px_-12px_rgba(15,23,40,0.16)] flex items-center space-x-2 transition"
        >
          <input
            type="text"
            value={botInput}
            onChange={(e) => setBotInput(e.target.value)}
            placeholder="Ask about your order, return window, or troubleshooting steps..."
            disabled={botLoading}
            className="flex-1 text-[14.5px] bg-transparent text-[#0F1728] placeholder-[#7C8798] focus:outline-none py-1"
          />
          <button
            type="submit"
            disabled={botLoading || !botInput.trim()}
            aria-label="Send"
            className="w-9 h-9 rounded-[12px] bg-[#2A62D9] hover:bg-[#1B49A8] disabled:bg-[#CBD3DF] text-white grid place-items-center transition flex-none"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
