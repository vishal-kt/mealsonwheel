import { useCallback, useEffect, useState } from 'react';
import { Check, Printer, RefreshCw, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';
import { getProgressSteps, ORDER_STATUS_LABELS } from '../shared/orderStateMachine.ts';
import { formatPaise } from '../shared/pricing.ts';
import type { OrderRecord } from '../shared/types.ts';

export function OrderTrackingPage({ initialReference = '' }: { initialReference?: string }) {
  const { user, apiFetch, lastPlacedOrderRef } = useApp();

  const [orderRefInput, setOrderRefInput] = useState(
    initialReference || lastPlacedOrderRef?.orderReference || '',
  );
  const [contactInput, setContactInput] = useState(lastPlacedOrderRef?.contact || '');
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAuthenticatedOrder = useCallback(
    async (ref: string) => {
      try {
        setLoading(true);
        setError(null);
        const res = await apiFetch(`/api/orders/${encodeURIComponent(ref)}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error || 'Could not load this order.');
          return;
        }
        const data = await res.json();
        setOrder(data.order);
      } finally {
        setLoading(false);
      }
    },
    [apiFetch],
  );

  const loadGuestOrder = useCallback(async (ref: string, contact: string) => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderReference: ref, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrder(null);
        setError(data.error || 'Order verification failed.');
        return;
      }
      setOrder(data.order);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialReference) return;
    setOrderRefInput(initialReference);
    if (user) {
      loadAuthenticatedOrder(initialReference);
    } else if (
      lastPlacedOrderRef &&
      lastPlacedOrderRef.orderReference.toUpperCase() === initialReference.toUpperCase()
    ) {
      setContactInput(lastPlacedOrderRef.contact);
      loadGuestOrder(initialReference, lastPlacedOrderRef.contact);
    }
  }, [initialReference, user, lastPlacedOrderRef, loadAuthenticatedOrder, loadGuestOrder]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderRefInput.trim()) return;
    if (user && !contactInput.trim()) {
      loadAuthenticatedOrder(orderRefInput.trim());
    } else {
      loadGuestOrder(orderRefInput.trim(), contactInput.trim());
    }
  };

  const handleRefresh = () => {
    if (!order) return;
    if (user) loadAuthenticatedOrder(order.orderReference);
    else if (contactInput.trim()) loadGuestOrder(order.orderReference, contactInput.trim());
  };

  const steps = order ? getProgressSteps(order.fulfilmentType) : [];
  const currentStepIdx = order ? steps.indexOf(order.status) : -1;
  const isTerminalNegative =
    order?.status === 'cancelled' || order?.status === 'rejected';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 no-print">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-semibold text-[#1A1817]">
            Order Tracking & Receipt
          </h1>
          <p className="text-sm text-[#524B44]">
            Displays live persisted kitchen status and status event history. For guest orders, enter
            your order reference and the email or phone used at checkout.
          </p>
        </div>
        {order && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#D8D2C8] bg-white hover:bg-[#F2EFE9] rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1A1817] text-white hover:bg-[#322E2B] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>
          </div>
        )}
      </div>

      {/* Verification Lookup Form */}
      <form
        onSubmit={handleTrackSubmit}
        className="bg-white border border-[#E5E0D8] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end no-print"
      >
        <div className="sm:col-span-5">
          <label htmlFor="track-ref" className="block text-xs font-medium text-[#524B44] mb-1">
            Order Reference
          </label>
          <input
            id="track-ref"
            type="text"
            required
            value={orderRefInput}
            onChange={(e) => setOrderRefInput(e.target.value.toUpperCase())}
            placeholder="e.g. MOW-A1B2C3D4E5"
            className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
          />
        </div>
        <div className="sm:col-span-5">
          <label htmlFor="track-contact" className="block text-xs font-medium text-[#524B44] mb-1">
            Phone or Email Used at Checkout {user ? '(optional if your order)' : '*'}
          </label>
          <input
            id="track-contact"
            type="text"
            required={!user}
            value={contactInput}
            onChange={(e) => setContactInput(e.target.value)}
            placeholder="Phone number or email"
            className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 min-h-[42px] bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? '...' : 'Track'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div role="alert" className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {order && (
        <div className="space-y-6">
          {/* Header Status Card */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E5E0D8]">
              <div className="space-y-1">
                <p className="text-xs text-[#6B645D]">Order Reference</p>
                <h2 className="font-mono text-2xl font-semibold text-[#1A1817]">
                  {order.orderReference}
                </h2>
                <p className="text-xs text-[#6B645D]">
                  Placed {new Date(order.createdAt + 'Z').toLocaleString()} ·{' '}
                  {order.fulfilmentType === 'delivery' ? 'Delivery' : 'Kitchen Pickup'}
                </p>
              </div>
              <div className="text-left sm:text-right space-y-1">
                <p className="text-sm font-semibold text-[#1A1817]">
                  Status: {ORDER_STATUS_LABELS[order.status]}
                </p>
                <p className="text-xs text-[#524B44]">
                  Payment:{' '}
                  <span className="font-mono uppercase font-semibold">
                    {order.paymentStatus.replace('_', ' ')}
                  </span>{' '}
                  ({order.paymentMethod === 'demo_online'
                    ? 'Demo Payment Mode — Not a real charge'
                    : order.paymentMethod === 'cod'
                      ? 'Cash on Delivery'
                      : 'Razorpay'})
                </p>
              </div>
            </div>

            {isTerminalNegative ? (
              <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-1">
                <p className="text-sm font-semibold text-[#991B1B]">
                  Order {ORDER_STATUS_LABELS[order.status]}
                </p>
                {order.cancellationReason && (
                  <p className="text-xs text-[#7F1D1D]">Reason: {order.cancellationReason}</p>
                )}
              </div>
            ) : (
              <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3" aria-label="Order progress">
                {steps.map((step, idx) => {
                  const completed = idx <= currentStepIdx;
                  return (
                    <li
                      key={step}
                      className={`p-3 rounded-lg border text-xs ${
                        completed
                          ? 'border-[#15803D] bg-[#F0FDF4] text-[#14532D]'
                          : 'border-[#E5E0D8] bg-[#FAF9F6] text-[#6B645D]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span
                          className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] ${
                            completed ? 'bg-[#15803D] text-white' : 'bg-[#D8D2C8] text-[#524B44]'
                          }`}
                        >
                          {completed ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                        </span>
                        <span>{ORDER_STATUS_LABELS[step]}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {/* Delivery or Pickup Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 text-sm">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#6B645D]">Customer</h3>
                <p className="font-medium text-[#1A1817]">{order.guestName}</p>
                <p className="text-xs text-[#524B44]">{order.guestEmail}</p>
                <p className="text-xs font-mono text-[#524B44]">{order.guestPhone}</p>
              </div>
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#6B645D]">
                  {order.fulfilmentType === 'delivery' ? 'Delivery Address' : 'Pickup Instructions'}
                </h3>
                {order.fulfilmentType === 'delivery' && order.deliveryAddress ? (
                  <p className="text-xs text-[#524B44] leading-relaxed">
                    {order.deliveryAddress.addressLine1}
                    {order.deliveryAddress.addressLine2 ? `, ${order.deliveryAddress.addressLine2}` : ''}
                    {order.deliveryAddress.area ? `, ${order.deliveryAddress.area}` : ''},{' '}
                    {order.deliveryAddress.city} - {order.deliveryAddress.postalCode}
                    {order.deliveryAddress.landmark ? ` (Near ${order.deliveryAddress.landmark})` : ''}
                  </p>
                ) : (
                  <p className="text-xs text-[#524B44]">
                    Collect your order from the kitchen counter once status shows &ldquo;Ready for Pickup&rdquo;.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Itemized Receipt Snapshot */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1A1817]">
              Itemized Order Snapshot
            </h3>
            <ul className="divide-y divide-[#F0ECE4] text-sm">
              {order.items.map((item) => (
                <li key={item.id} className="py-3 flex justify-between gap-4">
                  <div className="space-y-0.5">
                    <p className="font-medium text-[#1A1817]">
                      {item.quantity} × {item.productNameSnapshot}
                    </p>
                    {(item.variantSnapshot || item.customizationsSnapshot.length > 0) && (
                      <p className="text-xs text-[#6B645D]">
                        {[
                          item.variantSnapshot?.name,
                          ...item.customizationsSnapshot.map((c) => c.optionName),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {item.itemNotes && (
                      <p className="text-xs text-[#6B645D] italic">Note: {item.itemNotes}</p>
                    )}
                  </div>
                  <span className="font-mono tabular-nums font-medium shrink-0">
                    {formatPaise(item.lineTotalPaise, order.currency)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pt-4 border-t border-[#E5E0D8] space-y-1.5 text-sm">
              <div className="flex justify-between text-[#524B44]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatPaise(order.subtotalPaise, order.currency)}
                </span>
              </div>
              {order.discountTotalPaise > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Discount {order.couponCodeSnapshot ? `(${order.couponCodeSnapshot})` : ''}</span>
                  <span className="font-mono tabular-nums">
                    -{formatPaise(order.discountTotalPaise, order.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#524B44]">
                <span>Delivery Fee</span>
                <span className="font-mono tabular-nums">
                  {order.deliveryFeePaise === 0
                    ? 'Free'
                    : formatPaise(order.deliveryFeePaise, order.currency)}
                </span>
              </div>
              {order.taxTotalPaise > 0 && (
                <div className="flex justify-between text-[#524B44]">
                  <span>Tax</span>
                  <span className="font-mono tabular-nums">
                    {formatPaise(order.taxTotalPaise, order.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2.5 border-t border-[#E5E0D8] font-semibold text-base text-[#1A1817]">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatPaise(order.grandTotalPaise, order.currency)}
                </span>
              </div>
            </div>
          </section>

          {/* Real Persisted Event Audit Timeline */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1A1817]">
              Status Event History
            </h3>
            <ul className="divide-y divide-[#F0ECE4] text-sm">
              {order.events.map((ev) => (
                <li key={ev.id} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#1A1817]">
                      {ORDER_STATUS_LABELS[ev.toStatus]}
                      <span className="ml-2 text-xs font-normal text-[#6B645D]">
                        by {ev.changedByLabel}
                      </span>
                    </p>
                    {ev.note && <p className="text-xs text-[#524B44] mt-0.5">{ev.note}</p>}
                  </div>
                  <time className="font-mono tabular-nums text-xs text-[#6B645D] shrink-0">
                    {new Date(ev.createdAt + 'Z').toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          </section>

          <div className="flex justify-center no-print">
            <Link to="/menu" className="text-sm font-semibold text-[#C2410C] hover:underline">
              Continue browsing menu
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
