'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Message, Ticket } from '../types';

interface ChatWidgetProps {
  ticket: Ticket;
  authToken: string;
  onTicketUpdated: () => void;
}

export const ChatWidget: React.FC<ChatWidgetProps> = ({ ticket, authToken, onTicketUpdated }) => {
  const [messages, setMessages] = useState<Message[]>(ticket.messages || []);
  const [inputMsg, setInputMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages(ticket.messages || []);
  }, [ticket]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMsg.trim() || isLoading) return;

    const userText = inputMsg;
    setInputMsg('');
    setIsLoading(true);

    try {
      const res = await fetch(`/api/v1/chat/${ticket.id}/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ message: userText })
      });
      const data = await res.json();
      if (data.agent_message && data.agent_message.id !== data.user_message.id) {
        setMessages(prev => [...prev, data.user_message, data.agent_message]);
      } else {
        setMessages(prev => [...prev, data.user_message]);
      }
      onTicketUpdated();
    } catch (err) {
      console.error('Failed to send chat message:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
        <div>
          <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
            {ticket.id}
          </span>
          <h3 className="font-bold text-sm text-slate-800 mt-1">{ticket.subject}</h3>
        </div>
        <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
          {ticket.status}
        </span>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/50">
        {messages.map(m => {
          const isUser = m.sender_type === 'customer';
          return (
            <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-md rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  isUser
                    ? 'bg-indigo-600 text-white rounded-tr-none'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                }`}
              >
                {!isUser && (
                  <div className="text-[11px] font-bold text-indigo-600 mb-1">
                    {m.sender_type === 'ai_agent' ? 'AI Support Agent' : 'Support Representative'}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{m.content}</p>
                <div className="text-[10px] text-right opacity-70 mt-1">
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={scrollRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 bg-white flex space-x-2">
        <input
          type="text"
          value={inputMsg}
          onChange={e => setInputMsg(e.target.value)}
          placeholder="Ask AI agent about orders, refunds, return window..."
          disabled={isLoading}
          className="flex-1 text-sm border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={isLoading || !inputMsg.trim()}
          className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm rounded-lg disabled:opacity-50"
        >
          {isLoading ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
};
