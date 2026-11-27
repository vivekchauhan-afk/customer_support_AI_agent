import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  Inbox,
  LogOut,
  MessageSquare,
  Package,
  Receipt,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api } from './api/client';
import { AdminBotDetailsDrawer } from './components/AdminBotDetailsDrawer';
import { ChatWidget } from './components/ChatWidget';
import { EscalationReview } from './components/EscalationReview';
import { LoginScreen } from './components/LoginScreen';
import { NewTicketModal } from './components/NewTicketModal';
import { OrdersView } from './components/OrdersView';
import { RefundsTracker } from './components/RefundsTracker';
import { StaffTicketsView } from './components/StaffTicketsView';
import { SupportBotView } from './components/SupportBotView';
import { AuditLog, Escalation, Order, Refund, Ticket, User } from './types';

type RoutePath =
  | '/orders'
  | '/support'
  | '/refunds'
  | '/admin'
  | '/admin/tickets'
  | '/admin/inspect';

const STATUS_PILL: Record<string, string> = {
  open: 'bg-[#EAF0FC] text-[#1B49A8]',
  in_progress: 'bg-[#EDF1F6] text-[#414D63]',
  escalated: 'bg-[#FBEFE6] text-[#B4531B]',
  resolved: 'bg-[#E6F4EE] text-[#158256]',
  closed: 'bg-[#EDF1F6] text-[#7C8798]',
};

const ROUTE_META: Record<RoutePath, { title: string; sub: string }> = {
  '/support': { title: 'Support assistant', sub: 'Troubleshooting, policy check & tickets' },
  '/orders': { title: 'My orders', sub: 'Purchases, delivery dates & returns' },
  '/refunds': { title: 'Refund trackers', sub: 'Live resolution & payout status' },
  '/admin': { title: 'Escalation queue', sub: 'High-value refunds (> ₹5,000) & reviews' },
  '/admin/tickets': { title: 'All complaints & audit', sub: 'Ticket history & privacy-safe logs' },
  '/admin/inspect': { title: 'Ticket inspector', sub: 'Conversation context & staff reply' },
};

function normalizeRoute(rawPath: string): RoutePath {
  const path = rawPath.replace(/\/+$/, '') || '/';
  if (path === '/admin' || path === '/admin/escalations') return '/admin';
  if (path === '/admin/tickets' || path === '/admin/audit') return '/admin/tickets';
  if (path === '/admin/inspect') return '/admin/inspect';
  if (path === '/orders') return '/orders';
  if (path === '/refunds') return '/refunds';
  // Default landing for customers is the Support Bot
  return '/support';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function App() {
  const [route, setRoute] = useState<RoutePath>(() =>
    normalizeRoute(window.location.pathname)
  );
  const isAdminRoute = route.startsWith('/admin');
  const storageKey = isAdminRoute ? 'admin_token' : 'user_token';

  const [railWide, setRailWide] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string>(
    () => localStorage.getItem(storageKey) || ''
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);

  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staffStatusFilter, setStaffStatusFilter] = useState('');

  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [botDetailsTicketId, setBotDetailsTicketId] = useState<string | null>(null);

  const [botPresetOrderId, setBotPresetOrderId] = useState('');
  const [openPastChatsKey, setOpenPastChatsKey] = useState(0);
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [ticketPreset, setTicketPreset] = useState<{
    orderId: string;
    category: string;
    issueDate: string;
    subject: string;
    description: string;
    answers: Record<string, string>;
  }>({
    orderId: '',
    category: 'Refunds & Returns',
    issueDate: '',
    subject: '',
    description: '',
    answers: {},
  });

  const isStaff =
    currentUser?.role === 'support_agent' || currentUser?.role === 'admin';

  const navigate = useCallback((target: RoutePath) => {
    const normalized = normalizeRoute(target);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(normalized);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadCustomerData = useCallback(async (token: string) => {
    setLoadingOrders(true);
    setOrdersError('');
    try {
      const [ordData, tckData, refData] = await Promise.all([
        api.getOrders(token),
        api.getTickets(token),
        api.getRefunds(token),
      ]);
      setOrders(ordData);
      setTickets(tckData);
      setRefunds(refData);
      if (tckData.length > 0) {
        setSelectedTicket((prev) => {
          const match = prev ? tckData.find((t) => t.id === prev.id) : undefined;
          return match || tckData[0];
        });
      } else {
        setSelectedTicket(null);
      }
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  const loadStaffData = useCallback(
    async (token: string, filterStatus = staffStatusFilter) => {
      try {
        const [escData, tckData, auditData] = await Promise.all([
          api.getEscalations(token),
          api.getTickets(token, filterStatus || undefined),
          api.getAuditLogs(token),
        ]);
        setEscalations(escData);
        setTickets(tckData);
        setAuditLogs(auditData);
        if (tckData.length > 0) {
          setSelectedTicket((prev) => {
            const match = prev ? tckData.find((t) => t.id === prev.id) : undefined;
            return match || tckData[0];
          });
        }
      } catch (err) {
        console.error(err);
      }
    },
    [staffStatusFilter]
  );

  const handleAuthSuccess = useCallback(
    (token: string, user: User) => {
      const key = isAdminRoute ? 'admin_token' : 'user_token';
      localStorage.setItem(key, token);
      setAuthToken(token);
      setCurrentUser(user);
      setSelectedTicket(null);

      if (isAdminRoute) {
        loadStaffData(token, '');
      } else {
        loadCustomerData(token);
      }
    },
    [isAdminRoute, loadCustomerData, loadStaffData]
  );

  useEffect(() => {
    const verifyPortalSession = async () => {
      setAuthChecking(true);
      const key = isAdminRoute ? 'admin_token' : 'user_token';
      const token = localStorage.getItem(key) || '';
      if (!token) {
        setAuthToken('');
        setCurrentUser(null);
        setAuthChecking(false);
        return;
      }

      try {
        const user = await api.getMe(token);
        const userIsStaff =
          user.role === 'support_agent' || user.role === 'admin';
        if ((isAdminRoute && !userIsStaff) || (!isAdminRoute && userIsStaff)) {
          localStorage.removeItem(key);
          setAuthToken('');
          setCurrentUser(null);
        } else {
          handleAuthSuccess(token, user);
        }
      } catch {
        localStorage.removeItem(key);
        setAuthToken('');
        setCurrentUser(null);
      } finally {
        setAuthChecking(false);
      }
    };
    verifyPortalSession();
  }, [isAdminRoute, handleAuthSuccess]);

  const handleLogout = () => {
    localStorage.removeItem(storageKey);
    setAuthToken('');
    setCurrentUser(null);
    setOrders([]);
    setTickets([]);
    setSelectedTicket(null);
    setRefunds([]);
    setEscalations([]);
    setAuditLogs([]);
  };

  const handleSelectTicket = async (ticketId: string) => {
    if (!authToken) return;
    try {
      const fullTicket = await api.getTicketById(authToken, ticketId);
      setSelectedTicket(fullTicket);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateTicket = async (payload: {
    order_id: string | null;
    category: string;
    subject: string;
    description: string;
  }) => {
    const created = await api.createTicket(authToken, payload);
    await loadCustomerData(authToken);
    setSelectedTicket(created);
    navigate('/support');
  };

  const refreshActiveUser = async () => {
    if (!authToken) return;
    if (isStaff) {
      await loadStaffData(authToken, staffStatusFilter);
    } else {
      await loadCustomerData(authToken);
    }
    if (selectedTicket) {
      await handleSelectTicket(selectedTicket.id);
    }
  };

  const pendingEscalationsCount = escalations.filter(
    (e) => e.decision === 'pending'
  ).length;

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] text-[#7C8798] text-sm">
        Verifying session...
      </div>
    );
  }

  if (!authToken || !currentUser) {
    return (
      <LoginScreen
        isAdminPortal={isAdminRoute}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const meta = ROUTE_META[route];

  const customerNavItems: Array<{
    path: RoutePath;
    label: string;
    desc: string;
    badge?: number;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      path: '/support',
      label: 'Support Bot',
      desc: 'Troubleshoot & raise tickets',
      Icon: Bot,
    },
    {
      path: '/orders',
      label: 'Orders',
      desc: 'Purchases & delivery status',
      badge: orders.length || undefined,
      Icon: Package,
    },
    {
      path: '/refunds',
      label: 'Refund Trackers',
      desc: 'Refunds & closed issues',
      badge: tickets.length + refunds.length || undefined,
      Icon: Receipt,
    },
  ];

  const adminNavItems: Array<{
    path: RoutePath;
    label: string;
    desc: string;
    badge?: number;
    Icon: React.FC<{ className?: string }>;
  }> = [
    {
      path: '/admin',
      label: 'Escalation Queue',
      desc: 'Approve or reject > ₹5,000',
      badge: pendingEscalationsCount || undefined,
      Icon: AlertTriangle,
    },
    {
      path: '/admin/tickets',
      label: 'All Complaints',
      desc: 'Search tickets & audit logs',
      badge: tickets.length || undefined,
      Icon: Inbox,
    },
    {
      path: '/admin/inspect',
      label: 'Ticket Inspector',
      desc: 'Conversation & staff reply',
      Icon: MessageSquare,
    },
  ];

  const navItems = isAdminRoute ? adminNavItems : customerNavItems;

  return (
    <div
      className={`h-screen flex flex-col md:grid ${
        railWide ? 'md:grid-cols-[260px_1fr]' : 'md:grid-cols-[64px_1fr]'
      } bg-[#F5F7FA] text-[#0F1728] overflow-hidden transition-all duration-200`}
    >
      {/* Left Navigation Rail (Freshservice .rail pattern) */}
      <aside className="hidden md:flex flex-col border-r border-[#E2E7EF] bg-[#F5F7FA] p-3 select-none min-h-0">
        {/* Brand */}
        <div className="flex items-center space-x-2.5 px-1 pb-4">
          <div
            className={`w-[34px] h-[34px] rounded-[10px] grid place-items-center text-white flex-none ${
              isAdminRoute ? 'bg-[#158256]' : 'bg-[#2A62D9]'
            }`}
          >
            {isAdminRoute ? (
              <ShieldAlert className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
          </div>
          {railWide && (
            <div className="min-w-0 leading-tight">
              <b className="block text-[13.5px] font-semibold text-[#0F1728] truncate">
                {isAdminRoute ? 'Support Desk Admin' : 'Customer Care'}
              </b>
              <small className="block text-[11.5px] text-[#7C8798] truncate">
                {isAdminRoute ? 'Internal Operations' : 'Orders & AI Support'}
              </small>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 flex-1">
          {navItems.map(({ path, label, desc, badge, Icon }) => {
            const active = route === path;
            return (
              <button
                key={path}
                type="button"
                onClick={() => navigate(path)}
                title={!railWide ? label : undefined}
                className={`w-full rounded-[11px] text-left transition relative flex items-center ${
                  railWide ? 'px-2.5 py-2.5 gap-3' : 'w-[42px] h-[42px] mx-auto justify-center'
                } ${
                  active
                    ? 'bg-white text-[#0F1728] shadow-[0_0_0_1px_#E2E7EF,0_6px_18px_-12px_rgba(15,23,40,0.2)]'
                    : 'text-[#7C8798] hover:bg-[#EDF1F6] hover:text-[#414D63]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] flex-none ${
                    active
                      ? isAdminRoute
                        ? 'text-[#158256]'
                        : 'text-[#2A62D9]'
                      : ''
                  }`}
                />
                {railWide && (
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[13.5px] font-semibold leading-tight ${
                        active
                          ? isAdminRoute
                            ? 'text-[#158256]'
                            : 'text-[#1B49A8]'
                          : 'text-[#0F1728]'
                      }`}
                    >
                      {label}
                    </div>
                    <div className="text-[11.5px] text-[#7C8798] truncate mt-0.5">
                      {desc}
                    </div>
                  </div>
                )}
                {badge !== undefined && badge > 0 && (
                  <span
                    className={`${
                      railWide
                        ? 'px-1.5 py-0.5 text-[10.5px]'
                        : 'absolute -top-1 -right-1 w-4 h-4 text-[10px] grid place-items-center'
                    } rounded-full font-semibold num ${
                      isAdminRoute
                        ? 'bg-[#158256] text-white'
                        : 'bg-[#2A62D9] text-white'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="h-px bg-[#E2E7EF] my-3" />

        {/* Footer: User & Collapse Toggle (Freshservice .rail-foot pattern) */}
        {railWide ? (
          <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#EAF0FC] text-[#1B49A8] border border-[#C6D6F5] grid place-items-center text-xs font-semibold flex-none">
                {getInitials(currentUser.name)}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[12.5px] font-semibold text-[#0F1728] truncate">
                  {currentUser.name}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[11.5px] text-[#7C8798] hover:text-[#0F1728] underline underline-offset-2"
                >
                  Sign out
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRailWide(false)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="w-[34px] h-[34px] rounded-[9px] border border-[#E2E7EF] bg-white grid place-items-center text-[#7C8798] hover:text-[#0F1728] flex-none transition"
            >
              <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleLogout}
              title={`${currentUser.name} · Sign out`}
              className="w-8 h-8 rounded-full bg-[#EAF0FC] text-[#1B49A8] border border-[#C6D6F5] grid place-items-center text-xs font-semibold hover:bg-[#dce6fa] transition"
            >
              {getInitials(currentUser.name)}
            </button>
            <button
              type="button"
              onClick={() => setRailWide(true)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="w-[34px] h-[34px] rounded-[9px] border border-[#E2E7EF] bg-white grid place-items-center text-[#7C8798] hover:text-[#0F1728] transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex flex-col min-w-0 min-h-0 flex-1">
        {/* Top Bar (60px Freshservice .top pattern) */}
        <header className="h-[60px] flex-none border-b border-[#E2E7EF] bg-[#F5F7FA] px-5 flex items-center justify-between gap-3">
          <div className="flex items-baseline space-x-2.5 min-w-0">
            <h1 className="text-[15.5px] font-semibold text-[#0F1728] truncate">
              {meta.title}
            </h1>
            <span className="hidden sm:inline text-[13px] text-[#7C8798] truncate">
              {meta.sub}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {/* Mobile compact nav */}
            <div className="flex md:hidden items-center space-x-1">
              {navItems.map(({ path, label }) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => navigate(path)}
                  className={`px-2.5 py-1 rounded-[8px] text-xs font-medium ${
                    route === path
                      ? 'bg-white text-[#0F1728] border border-[#E2E7EF]'
                      : 'text-[#7C8798]'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[#7C8798] hover:text-[#0F1728]"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            <div className="hidden md:flex items-center space-x-2 px-3 py-1 rounded-full bg-white border border-[#E2E7EF] text-[12px] text-[#414D63]">
              <span className="w-2 h-2 rounded-full bg-[#158256]" />
              <span>Guardrails &amp; PII Shield</span>
            </div>
          </div>
        </header>

        {/* Scrollable Screen Container */}
        <main className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 chat-scroll">
          {route === '/orders' && !isAdminRoute && (
            <OrdersView
              orders={orders}
              loading={loadingOrders}
              error={ordersError}
              onRefresh={() => authToken && loadCustomerData(authToken)}
              onRequestRefund={(order) => {
                setBotPresetOrderId(order.id);
                navigate('/support');
              }}
            />
          )}

          {route === '/support' && !isAdminRoute && (
            <SupportBotView
              authToken={authToken}
              orders={orders}
              tickets={tickets}
              selectedTicket={selectedTicket}
              presetOrderId={botPresetOrderId}
              openPastChatsKey={openPastChatsKey}
              onSelectTicket={handleSelectTicket}
              onTicketUpdated={refreshActiveUser}
              onOpenRaiseTicket={(prefill) => {
                setTicketPreset(prefill);
                setIsNewTicketOpen(true);
              }}
            />
          )}

          {route === '/refunds' && !isAdminRoute && (
            <RefundsTracker
              refunds={refunds}
              tickets={tickets}
              loading={loadingOrders}
              onRefresh={() => authToken && loadCustomerData(authToken)}
              onOpenTicketChat={(ticketId) => {
                handleSelectTicket(ticketId);
                setOpenPastChatsKey((k) => k + 1);
                navigate('/support');
              }}
            />
          )}

          {route === '/admin/inspect' && isAdminRoute && (
            <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-5 h-[680px]">
              <div className="bg-white rounded-[14px] border border-[#E2E7EF] flex flex-col h-full overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E2E7EF] bg-[#F5F7FA]">
                  <h3 className="font-semibold text-sm text-[#0F1728]">
                    Customer Complaints
                  </h3>
                  <p className="text-xs text-[#7C8798]">
                    Select a ticket to inspect or reply
                  </p>
                </div>
                <div className="overflow-y-auto flex-1 divide-y divide-[#E2E7EF] chat-scroll">
                  {tickets.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#7C8798]">
                      No customer complaints found.
                    </div>
                  ) : (
                    tickets.map((t) => {
                      const isSelected = t.id === selectedTicket?.id;
                      return (
                        <div
                          key={t.id}
                          onClick={() => handleSelectTicket(t.id)}
                          className={`p-3.5 cursor-pointer transition ${
                            isSelected
                              ? 'bg-[#EAF0FC] border-l-[3px] border-[#2A62D9]'
                              : 'hover:bg-[#F5F7FA]'
                          }`}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-mono-num text-[11px] font-semibold text-[#7C8798]">
                              {t.id}
                            </span>
                            <span
                              className={`text-[10.5px] font-semibold capitalize px-2 py-0.5 rounded-full ${
                                STATUS_PILL[t.status] || 'bg-[#EDF1F6] text-[#414D63]'
                              }`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <h5 className="text-[13px] font-semibold text-[#0F1728] truncate">
                            {t.subject}
                          </h5>
                          <p className="text-[12px] text-[#7C8798] truncate mt-0.5">
                            {t.description}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="lg:col-span-2 h-full overflow-hidden">
                {selectedTicket ? (
                  <ChatWidget
                    ticket={selectedTicket}
                    authToken={authToken}
                    isStaff={true}
                    onTicketUpdated={refreshActiveUser}
                  />
                ) : (
                  <div className="h-full bg-white rounded-[14px] border border-[#E2E7EF] flex flex-col items-center justify-center text-[#7C8798]">
                    <Bot className="w-10 h-10 mb-2 text-[#CBD3DF]" />
                    <p className="text-sm">Select a ticket to inspect conversation.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {route === '/admin' && isAdminRoute && (
            <EscalationReview
              escalations={escalations}
              tickets={tickets}
              authToken={authToken}
              loading={false}
              onRefresh={() => authToken && loadStaffData(authToken, staffStatusFilter)}
              onDecisionSubmitted={() =>
                authToken && loadStaffData(authToken, staffStatusFilter)
              }
              onInspectTicket={(ticketId) => {
                handleSelectTicket(ticketId);
                navigate('/admin/inspect');
              }}
              onInspectBotDetails={(ticketId) => setBotDetailsTicketId(ticketId)}
            />
          )}

          {route === '/admin/tickets' && isAdminRoute && (
            <StaffTicketsView
              tickets={tickets}
              auditLogs={auditLogs}
              authToken={authToken}
              statusFilter={staffStatusFilter}
              onStatusFilterChange={(newStatus) => {
                setStaffStatusFilter(newStatus);
                if (authToken) loadStaffData(authToken, newStatus);
              }}
              onInspectTicket={(ticketId) => {
                handleSelectTicket(ticketId);
                navigate('/admin/inspect');
              }}
              onInspectBotDetails={(ticketId) => setBotDetailsTicketId(ticketId)}
              onTicketUpdated={refreshActiveUser}
            />
          )}
        </main>
      </div>

      {isAdminRoute && (
        <AdminBotDetailsDrawer
          ticketId={botDetailsTicketId}
          authToken={authToken}
          onClose={() => setBotDetailsTicketId(null)}
          onOpenStaffChat={(tid) => {
            handleSelectTicket(tid);
            navigate('/admin/inspect');
          }}
          onTicketUpdated={refreshActiveUser}
        />
      )}

      {!isAdminRoute && (
        <NewTicketModal
          isOpen={isNewTicketOpen}
          authToken={authToken}
          orders={orders}
          presetOrderId={ticketPreset.orderId}
          presetCategory={ticketPreset.category}
          presetIssueDate={ticketPreset.issueDate}
          presetSubject={ticketPreset.subject}
          presetDescription={ticketPreset.description}
          presetAnswers={ticketPreset.answers}
          onClose={() => setIsNewTicketOpen(false)}
          onSubmit={handleCreateTicket}
        />
      )}
    </div>
  );
}

export default App;
