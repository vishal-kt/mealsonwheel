import { useCallback, useEffect, useState } from 'react';
import { Printer, RefreshCw, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  getAllowedNextStatuses,
  ORDER_STATUS_LABELS,
  requiresReasonForStatus,
} from '../../shared/orderStateMachine.ts';
import { formatPaise } from '../../shared/pricing.ts';
import type { OrderRecord, OrderStatus } from '../../shared/types.ts';

export function AdminOrders() {
  const { apiFetch, notify } = useApp();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [reasonInput, setReasonInput] = useState('');
  const [pendingNegativeStatus, setPendingNegativeStatus] = useState<OrderStatus | null>(null);
  const [updating, setUpdating] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (query.trim()) qs.set('q', query.trim());
      const res = await apiFetch(`/api/admin/orders?${qs.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      const list: OrderRecord[] = data.orders ?? [];
      setOrders(list);
      setSelectedOrder((prev) =>
        prev ? list.find((o) => o.id === prev.id) ?? list[0] ?? null : list[0] ?? null,
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, statusFilter, query]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const executeStatusTransition = async (orderId: number, status: OrderStatus, note = '') => {
    try {
      setUpdating(true);
      const res = await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Status update rejected.', 'error');
        return;
      }
      setSelectedOrder(data.order);
      setPendingNegativeStatus(null);
      setReasonInput('');
      notify(`Order moved to ${ORDER_STATUS_LABELS[status]}.`, 'success');
      loadOrders();
    } finally {
      setUpdating(false);
    }
  };

  const allowedNext = selectedOrder
    ? getAllowedNextStatuses(selectedOrder.status, selectedOrder.fulfilmentType)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Incoming Orders</h2>
          <p className="text-xs text-[#6B645D]">
            Status changes are validated server-side and recorded in the order audit timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOrders}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#D8D2C8] hover:bg-[#F2EFE9] rounded-lg"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 no-print">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6B645D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order reference, customer, or phone..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#D8D2C8] rounded-lg"
          />
        </div>
        <select
          aria-label="Filter orders by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-[#D8D2C8] rounded-lg"
        >
          <option value="all">All Statuses</option>
          <option value="placed">Placed (New)</option>
          <option value="confirmed">Confirmed</option>
          <option value="preparing">Preparing</option>
          <option value="ready_for_pickup">Ready for Pickup</option>
          <option value="out_for_delivery">Out for Delivery</option>
          <option value="delivered">Delivered</option>
          <option value="picked_up">Picked Up</option>
          <option value="cancelled">Cancelled</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Order Queue List */}
        <div className="lg:col-span-5 bg-white border border-[#E5E0D8] rounded-lg divide-y divide-[#F0ECE4] no-print">
          {loading && orders.length === 0 ? (
            <p className="p-6 text-xs text-[#6B645D]">Loading orders...</p>
          ) : orders.length === 0 ? (
            <p className="p-6 text-sm text-[#6B645D]">No orders match the current filter.</p>
          ) : (
            orders.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => {
                  setSelectedOrder(ord);
                  setPendingNegativeStatus(null);
                  setReasonInput('');
                }}
                className={`w-full text-left p-4 transition-colors ${
                  selectedOrder?.id === ord.id ? 'bg-[#FFF7F3]' : 'hover:bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#1A1817]">
                    {ord.orderReference}
                  </span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#1A1817]">
                    {formatPaise(ord.grandTotalPaise, ord.currency)}
                  </span>
                </div>
                <p className="text-xs text-[#524B44] mt-1">
                  {ord.guestName} · {ord.fulfilmentType} · {ORDER_STATUS_LABELS[ord.status]}
                </p>
                <p className="text-[11px] text-[#857D74] mt-0.5 font-mono">
                  Payment: {ord.paymentStatus.toUpperCase()} ({ord.paymentMethod})
                </p>
              </button>
            ))
          )}
        </div>

        {/* Selected Order Detail & Status Transitions */}
        <div className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-lg p-6 space-y-5">
          {!selectedOrder ? (
            <p className="text-sm text-[#6B645D]">Select an order from the queue to inspect or update.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E0D8]">
                <div>
                  <h3 className="font-mono text-xl font-semibold text-[#1A1817]">
                    {selectedOrder.orderReference}
                  </h3>
                  <p className="text-xs text-[#524B44] mt-0.5">
                    {selectedOrder.guestName} · {selectedOrder.guestPhone} · {selectedOrder.guestEmail}
                  </p>
                  <p className="text-xs text-[#6B645D] mt-0.5">
                    Fulfilment: <strong className="capitalize">{selectedOrder.fulfilmentType}</strong> ·
                    Payment:{' '}
                    <strong className="font-mono uppercase">{selectedOrder.paymentStatus}</strong> (
                    {selectedOrder.paymentMethod})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#D8D2C8] hover:bg-[#F2EFE9] rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Ticket</span>
                </button>
              </div>

              {selectedOrder.deliveryAddress && (
                <div className="text-xs text-[#524B44] bg-[#FAF9F6] border border-[#E5E0D8] rounded-lg p-3.5">
                  <strong className="text-[#1A1817]">Delivery Address:</strong>{' '}
                  {selectedOrder.deliveryAddress.addressLine1}
                  {selectedOrder.deliveryAddress.area ? `, ${selectedOrder.deliveryAddress.area}` : ''}
                  , {selectedOrder.deliveryAddress.city} - {selectedOrder.deliveryAddress.postalCode}
                  {selectedOrder.deliveryAddress.landmark
                    ? ` (Landmark: ${selectedOrder.deliveryAddress.landmark})`
                    : ''}
                </div>
              )}

              {/* Validated Status Controls */}
              <div className="space-y-3 no-print">
                <p className="text-xs font-semibold text-[#1A1817]">
                  Current Status: {ORDER_STATUS_LABELS[selectedOrder.status]}
                </p>
                {allowedNext.length === 0 ? (
                  <p className="text-xs text-[#6B645D]">
                    This order is in a terminal state and cannot be transitioned further.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allowedNext.map((next) => {
                      const isNegative = requiresReasonForStatus(next);
                      return (
                        <button
                          key={next}
                          type="button"
                          disabled={updating}
                          onClick={() => {
                            if (isNegative) {
                              setPendingNegativeStatus(next);
                            } else {
                              executeStatusTransition(selectedOrder.id, next);
                            }
                          }}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors ${
                            isNegative
                              ? 'border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2]'
                              : 'bg-[#1A1817] hover:bg-[#C2410C] text-white'
                          }`}
                        >
                          Mark as {ORDER_STATUS_LABELS[next]}
                        </button>
                      );
                    })}
                  </div>
                )}

                {pendingNegativeStatus && (
                  <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-2.5">
                    <label htmlFor="admin-cancel-reason" className="block text-xs font-semibold text-[#991B1B]">
                      Reason for {ORDER_STATUS_LABELS[pendingNegativeStatus]} (required):
                    </label>
                    <input
                      id="admin-cancel-reason"
                      type="text"
                      value={reasonInput}
                      onChange={(e) => setReasonInput(e.target.value)}
                      placeholder="E.g. Item out of stock, customer requested cancellation"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#FCA5A5] rounded-md"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={updating || reasonInput.trim().length < 3}
                        onClick={() =>
                          executeStatusTransition(
                            selectedOrder.id,
                            pendingNegativeStatus,
                            reasonInput.trim(),
                          )
                        }
                        className="px-3.5 py-1.5 bg-[#B91C1C] text-white text-xs font-semibold rounded-md disabled:opacity-50"
                      >
                        Confirm {ORDER_STATUS_LABELS[pendingNegativeStatus]}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingNegativeStatus(null)}
                        className="px-3 py-1.5 text-xs text-[#524B44]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Order Items */}
              <div className="pt-3 border-t border-[#E5E0D8] space-y-2">
                <h4 className="text-xs font-semibold text-[#1A1817]">Items</h4>
                <ul className="divide-y divide-[#F0ECE4] text-xs">
                  {selectedOrder.items.map((item) => (
                    <li key={item.id} className="py-2 flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#1A1817]">
                          {item.quantity} × {item.productNameSnapshot}
                        </p>
                        {(item.variantSnapshot || item.customizationsSnapshot.length > 0) && (
                          <p className="text-[#6B645D]">
                            {[
                              item.variantSnapshot?.name,
                              ...item.customizationsSnapshot.map((c) => c.optionName),
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        {item.itemNotes && <p className="italic text-[#6B645D]">Note: {item.itemNotes}</p>}
                      </div>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatPaise(item.lineTotalPaise, selectedOrder.currency)}
                      </span>
                    </li>
                  ))}
                </ul>

                {selectedOrder.customerNotes && (
                  <p className="text-xs text-[#524B44] bg-[#FAF9F6] p-2.5 rounded">
                    <strong>Order Note:</strong> {selectedOrder.customerNotes}
                  </p>
                )}

                <div className="pt-3 border-t border-[#E5E0D8] space-y-1.5 text-xs text-[#524B44]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatPaise(selectedOrder.subtotalPaise, selectedOrder.currency)}
                    </span>
                  </div>
                  {selectedOrder.discountTotalPaise > 0 && (
                    <div className="flex justify-between text-[#166534]">
                      <span>
                        Discount
                        {selectedOrder.couponCodeSnapshot
                          ? ` (${selectedOrder.couponCodeSnapshot})`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums">
                        −{formatPaise(selectedOrder.discountTotalPaise, selectedOrder.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Delivery Fee</span>
                    <span className="font-mono tabular-nums">
                      {selectedOrder.deliveryFeePaise === 0
                        ? 'Free'
                        : formatPaise(selectedOrder.deliveryFeePaise, selectedOrder.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span className="font-mono tabular-nums">
                      {formatPaise(selectedOrder.taxTotalPaise, selectedOrder.currency)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#E5E0D8] flex justify-between text-sm font-semibold text-[#1A1817]">
                    <span>Grand Total</span>
                    <span className="font-mono tabular-nums">
                      {formatPaise(selectedOrder.grandTotalPaise, selectedOrder.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Audit Trail */}
              <div className="pt-3 border-t border-[#E5E0D8] space-y-2">
                <h4 className="text-xs font-semibold text-[#1A1817]">Status History</h4>
                <ul className="space-y-1.5 text-xs text-[#524B44]">
                  {selectedOrder.events.map((ev) => (
                    <li key={ev.id} className="flex justify-between gap-2">
                      <span>
                        <strong>{ORDER_STATUS_LABELS[ev.toStatus]}</strong> by {ev.changedByLabel}
                        {ev.note ? ` — ${ev.note}` : ''}
                      </span>
                      <span className="font-mono text-[11px] text-[#857D74] shrink-0">
                        {new Date(ev.createdAt + 'Z').toLocaleTimeString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
