'use client';

import React, { useState, useEffect } from 'react';
import { User, Order, Ticket, Escalation } from '../types';
import { ChatWidget } from '../components/ChatWidget';
import { EscalationReview } from '../components/EscalationReview';
import {
  ShieldCheck,
  Package,
  MessageSquare,
  AlertTriangle,
  Receipt,
  Inbox,
  PlusCircle,
  LogOut,
  RefreshCw,
  CornerDownLeft,
  User as UserIcon,
  ShieldAlert,
  Bot
} from 'lucide-react';

export default function Home() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'orders' | 'tickets' | 'refunds' | 'escalations' | 'all-tickets'>('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTicketOrder, setNewTicketOrder] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState('Refunds & Returns');
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketDesc, setNewTicketDesc] = useState('');

  useEffect(() => {
    // Quick login as Alice on initial load for instant evaluation
    quickLogin('alice@example.com', 'password123');
  }, []);

  const quickLogin = async (email: string, pass: string) => {
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pass })
      });
      if (!res.ok) throw new Error('Login failed');
      const data = await res.json();
      setAuthToken(data.access_token);
      setCurrentUser(data.user);
      if (data.user.role === 'customer') {
        setActiveTab('orders');
        loadCustomerData(data.access_token);
      } else {
        setActiveTab('escalations');
        loadStaffData(data.access_token);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadCustomerData = async (token: string) => {
    try {
      const [ordRes, tckRes, refRes] = await Promise.all([
        fetch('/api/v1/orders', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/tickets', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/refunds', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const ordData = await ordRes.json();
      const tckData = await tckRes.json();
      const refData = await refRes.json();

      setOrders(Array.isArray(ordData) ? ordData : []);
      setTickets(Array.isArray(tckData) ? tckData : []);
      setRefunds(Array.isArray(refData) ? refData : []);

      if (tckData.length > 0 && !selectedTicket) {
        setSelectedTicket(tckData[0]);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadStaffData = async (token: string) => {
    try {
      const [escRes, tckRes] = await Promise.all([
        fetch('/api/v1/escalations', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/tickets', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const escData = await escRes.json();
      const tckData = await tckRes.json();
      setEscalations(Array.isArray(escData) ? escData : []);
      setTickets(Array.isArray(tckData) ? tckData : []);
      if (tckData.length > 0 && !selectedTicket) {
        setSelectedTicket(tckData[0]);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          order_id: newTicketOrder || null,
          category: newTicketCategory,
          subject: newTicketSubject,
          description: newTicketDesc
        })
      });
      if (!res.ok) throw new Error('Failed to create ticket');
      const newTck = await res.json();
      setIsModalOpen(false);
      setNewTicketSubject('');
      setNewTicketDesc('');
      loadCustomerData(authToken);
      setSelectedTicket(newTck);
      setActiveTab('tickets');
    } catch (err) {
      alert('Error creating ticket');
    }
  };

  const isStaff = currentUser?.role === 'support_agent' || currentUser?.role === 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* Top Navbar */}
      <header className="bg-indigo-900 text-white shadow-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">DevSecOps E-Commerce</h1>
              <p className="text-xs text-indigo-200">AI Support & Refund Management System</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => quickLogin('alice@example.com', 'password123')}
              className="px-2.5 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-xs font-medium rounded transition border border-indigo-500 flex items-center space-x-1"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Alice (Cust 1)</span>
            </button>
            <button
              onClick={() => quickLogin('bob@example.com', 'password123')}
              className="px-2.5 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-xs font-medium rounded transition border border-indigo-500 flex items-center space-x-1"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Bob (Cust 2)</span>
            </button>
            <button
              onClick={() => quickLogin('support@example.com', 'agent123')}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold rounded transition border border-emerald-400 flex items-center space-x-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Staff Portal</span>
            </button>
            {currentUser && (
              <div className="ml-3 pl-3 border-l border-indigo-700 text-right">
                <span className="block text-xs font-bold">{currentUser.name}</span>
                <span className="text-[10px] text-emerald-300 uppercase">{currentUser.role}</span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Tabs Subheader */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center h-12">
          {!isStaff ? (
            <nav className="flex space-x-6">
              <button
                onClick={() => setActiveTab('orders')}
                className={`py-3 text-sm font-medium border-b-2 flex items-center space-x-2 ${
                  activeTab === 'orders' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>My Orders</span>
              </button>
              <button
                onClick={() => setActiveTab('tickets')}
                className={`py-3 text-sm font-medium border-b-2 flex items-center space-x-2 ${
                  activeTab === 'tickets' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Support Tickets & AI Chat</span>
              </button>
              <button
                onClick={() => setActiveTab('refunds')}
                className={`py-3 text-sm font-medium border-b-2 flex items-center space-x-2 ${
                  activeTab === 'refunds' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                }`}
              >
                <Receipt className="w-4 h-4" />
                <span>Refunds Tracker</span>
              </button>
              <button
                onClick={() => setIsModalOpen(true)}
                className="my-auto px-3 py-1.5 text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md font-medium flex items-center space-x-1"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New Ticket</span>
              </button>
            </nav>
          ) : (
            <nav className="flex space-x-6">
              <button
                onClick={() => setActiveTab('escalations')}
                className={`py-3 text-sm font-medium border-b-2 flex items-center space-x-2 ${
                  activeTab === 'escalations' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Escalation Review Queue</span>
                <span className="ml-1 px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] rounded-full font-bold">
                  {escalations.filter(e => e.decision === 'pending').length}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('all-tickets')}
                className={`py-3 text-sm font-medium border-b-2 flex items-center space-x-2 ${
                  activeTab === 'all-tickets' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500'
                }`}
              >
                <Inbox className="w-4 h-4" />
                <span>All Customer Tickets</span>
              </button>
            </nav>
          )}

          <div className="text-xs text-slate-500 flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Policy Engine & Guardrails Online</span>
          </div>
        </div>
      </div>

      {/* Main View */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        {/* Orders Tab */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Your Recent Orders</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {orders.map(o => (
                <div key={o.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <div className="flex justify-between items-start">
                    <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {o.id}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded font-semibold bg-emerald-100 text-emerald-800 uppercase">
                      {o.status}
                    </span>
                  </div>
                  <h4 className="text-lg font-bold">₹{o.total_amount.toLocaleString('en-IN')}</h4>
                  <div className="text-xs text-slate-500 space-y-1">
                    <div>Category: {o.category}</div>
                    <div>Delivered: {o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : 'N/A'}</div>
                  </div>
                  <button
                    onClick={() => {
                      setNewTicketOrder(o.id);
                      setNewTicketSubject(`Return request for ${o.id}`);
                      setIsModalOpen(true);
                    }}
                    className="w-full py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded text-xs font-semibold flex items-center justify-center space-x-1"
                  >
                    <CornerDownLeft className="w-3.5 h-3.5" />
                    <span>Request Return / Refund</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tickets & Live Chat Tab */}
        {activeTab === 'tickets' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[720px]">
            <div className="bg-white rounded-xl border border-slate-200 p-4 overflow-y-auto space-y-2">
              <h3 className="font-bold text-sm mb-3">Support Tickets</h3>
              {tickets.map(t => (
                <div
                  key={t.id}
                  onClick={() => setSelectedTicket(t)}
                  className={`p-3 rounded-lg border cursor-pointer text-xs space-y-1 ${
                    selectedTicket?.id === t.id ? 'bg-indigo-50 border-indigo-300' : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex justify-between font-bold">
                    <span>{t.id}</span>
                    <span className="uppercase text-[10px] text-slate-500">{t.status}</span>
                  </div>
                  <div className="font-medium text-slate-800">{t.subject}</div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-2">
              {selectedTicket ? (
                <ChatWidget
                  ticket={selectedTicket}
                  authToken={authToken}
                  onTicketUpdated={() => loadCustomerData(authToken)}
                />
              ) : (
                <div className="h-full bg-white rounded-xl border border-slate-200 flex flex-col items-center justify-center text-slate-400">
                  <Bot className="w-12 h-12 mb-2" />
                  <p>Select a ticket to begin chatting</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Refunds Tracker */}
        {activeTab === 'refunds' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Refunds Tracker</h2>
            <div className="space-y-3">
              {refunds.map(r => (
                <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="font-mono text-xs font-bold">{r.id}</span>
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {r.status}
                    </span>
                  </div>
                  <h4 className="text-base font-bold">₹{r.amount}</h4>
                  <p className="text-xs text-slate-500">{r.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Staff Escalations */}
        {activeTab === 'escalations' && (
          <EscalationReview
            escalations={escalations}
            authToken={authToken}
            onDecisionSubmitted={() => loadStaffData(authToken)}
          />
        )}

        {/* Staff All Tickets */}
        {activeTab === 'all-tickets' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="p-3 text-left">ID</th>
                  <th className="p-3 text-left">Subject</th>
                  <th className="p-3 text-left">Category</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map(t => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold">{t.id}</td>
                    <td className="p-3 font-medium">{t.subject}</td>
                    <td className="p-3">{t.category}</td>
                    <td className="p-3 uppercase font-semibold">{t.status}</td>
                    <td className="p-3 uppercase">{t.priority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* New Ticket Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-bold text-base">Create Support Ticket</h3>
            <form onSubmit={handleCreateTicket} className="space-y-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Order (Optional)</label>
                <select
                  value={newTicketOrder}
                  onChange={e => setNewTicketOrder(e.target.value)}
                  className="w-full text-xs border rounded p-2"
                >
                  <option value="">None / General Inquiry</option>
                  {orders.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.id} - ₹{o.total_amount} ({o.category})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={newTicketSubject}
                  onChange={e => setNewTicketSubject(e.target.value)}
                  className="w-full text-xs border rounded p-2"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  value={newTicketDesc}
                  onChange={e => setNewTicketDesc(e.target.value)}
                  className="w-full text-xs border rounded p-2"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs text-slate-600"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-xs bg-indigo-600 text-white rounded font-medium">
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
