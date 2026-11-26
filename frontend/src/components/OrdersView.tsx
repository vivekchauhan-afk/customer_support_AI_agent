import React from 'react';
import { ArrowRight, Package, RefreshCw } from 'lucide-react';
import { Order } from '../types';

interface OrdersViewProps {
  orders: Order[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onRequestRefund: (order: Order) => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  loading,
  error,
  onRefresh,
  onRequestRefund,
}) => {
  return (
    <section className="max-w-5xl mx-auto space-y-6 animate-rise">
      <div className="flex flex-wrap justify-between items-end gap-3 border-b border-[#E2E7EF] pb-4">
        <div>
          <h2 className="font-serif-display text-3xl text-[#0F1728]">
            Your recent orders
          </h2>
          <p className="text-sm text-[#414D63] mt-1">
            Review items, delivery dates, and start a guided return or support check.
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
        <div className="p-4 bg-[#FBEAEA] border border-[#E4C3C3] rounded-[12px] text-[#B42323] text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
          Loading your orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="p-12 text-center text-[#7C8798] bg-white rounded-[14px] border border-[#E2E7EF]">
          <Package className="w-9 h-9 mx-auto mb-2 text-[#CBD3DF]" />
          <p className="font-medium text-sm text-[#414D63]">No orders found yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {orders.map((o) => {
            const dDate = o.delivery_date
              ? new Date(o.delivery_date).toLocaleDateString()
              : 'Pending';
            const itemsText = Array.isArray(o.item_details)
              ? o.item_details.map((i) => `${i.qty}x ${i.name}`).join(', ')
              : 'Order Items';

            const isDelivered = o.status === 'delivered';

            return (
              <div
                key={o.id}
                className="bg-white rounded-[14px] border border-[#E2E7EF] hover:border-[#CBD3DF] p-5 transition flex flex-col justify-between hover:shadow-[0_12px_32px_-12px_rgba(20,22,27,0.12)]"
              >
                <div>
                  <div className="flex justify-between items-center mb-3">
                    <span className="font-mono-num text-[12px] font-semibold text-[#1B49A8] bg-[#EAF0FC] px-2.5 py-0.5 rounded-[7px] border border-[#C6D6F5]">
                      {o.id}
                    </span>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium capitalize ${
                        isDelivered
                          ? 'bg-[#E6F4EE] text-[#158256]'
                          : 'bg-[#EDF1F6] text-[#414D63]'
                      }`}
                    >
                      {o.status}
                    </span>
                  </div>

                  <div className="text-xl font-semibold text-[#0F1728] num mb-1">
                    ₹{o.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <p className="text-[13px] text-[#414D63] line-clamp-2 mb-4">
                    {itemsText}
                  </p>

                  <div className="text-[12px] text-[#7C8798] space-y-1 border-t border-[#E2E7EF] pt-3">
                    <div className="flex justify-between">
                      <span>Category</span>
                      <span className="text-[#0F1728] font-medium">{o.category}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivered</span>
                      <span className="text-[#0F1728] font-medium num">{dDate}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 mt-4 border-t border-[#E2E7EF]">
                  <button
                    onClick={() => onRequestRefund(o)}
                    className="w-full py-2 px-3 rounded-[10px] bg-[#F5F7FA] hover:bg-[#EAF0FC] text-[#1B49A8] border border-[#E2E7EF] hover:border-[#C6D6F5] text-[12.5px] font-medium flex items-center justify-between transition group"
                  >
                    <span>Get help or request refund</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#7C8798] group-hover:text-[#2A62D9] group-hover:translate-x-0.5 transition" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
