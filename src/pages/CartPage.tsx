import { useEffect, useState } from 'react';
import { Minus, Plus, Tag, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link, useRouter } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';
import type { CartQuoteResponse, FulfilmentType } from '../shared/types.ts';

export function CartPage() {
  const {
    cart,
    settings,
    deliveryZones,
    appliedCouponCode,
    setAppliedCouponCode,
    updateCartQuantity,
    removeFromCart,
    apiFetch,
  } = useApp();
  const { navigate } = useRouter();

  const [couponInput, setCouponInput] = useState(appliedCouponCode);
  const [fulfilment, setFulfilment] = useState<FulfilmentType>(
    settings?.deliveryEnabled === false ? 'pickup' : 'delivery',
  );
  const [postalCode, setPostalCode] = useState(deliveryZones[0]?.postalCodes[0] ?? '');
  const [quote, setQuote] = useState<CartQuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);

  useEffect(() => {
    setCouponInput(appliedCouponCode);
  }, [appliedCouponCode]);

  useEffect(() => {
    if (cart.length === 0) {
      setQuote(null);
      return;
    }
    const controller = new AbortController();
    (async () => {
      try {
        setQuoting(true);
        const res = await apiFetch('/api/cart/quote', {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({
            items: cart.map((c) => ({
              cartKey: c.cartKey,
              productId: c.productId,
              variantId: c.variantId,
              customizationOptionIds: c.customizationOptionIds,
              quantity: c.quantity,
              itemNotes: c.itemNotes,
            })),
            fulfilmentType: fulfilment,
            postalCode: fulfilment === 'delivery' ? postalCode : '',
            couponCode: appliedCouponCode,
          }),
        });
        if (res.ok) {
          setQuote(await res.json());
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        setQuoting(false);
      }
    })();
    return () => controller.abort();
  }, [cart, fulfilment, postalCode, appliedCouponCode, apiFetch]);

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-5">
        <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Your bag is empty</h1>
        <p className="text-sm text-[#524B44]">
          Add dishes from the kitchen menu to calculate server-verified totals and promo discounts.
        </p>
        <Link
          to="/menu"
          className="inline-flex items-center px-6 py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold rounded-lg"
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Your Cart</h1>
        <Link to="/menu" className="text-sm font-semibold text-[#C2410C] hover:underline">
          Add more dishes
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Line Items */}
        <div className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-xl divide-y divide-[#E5E0D8]">
          {cart.map((item) => {
            const serverLine = quote?.lines.find((l) => l.cartKey === item.cartKey);
            const displayLineTotal = serverLine
              ? serverLine.lineTotalPaise
              : item.unitPricePaiseHint * item.quantity;

            return (
              <div key={item.cartKey} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <Link
                    to={`/menu/${item.productSlug}`}
                    className="font-display text-base font-semibold text-[#1A1817] hover:text-[#C2410C]"
                  >
                    {item.productName}
                  </Link>
                  {(item.variantName || item.customizationLabels.length > 0) && (
                    <p className="text-xs text-[#6B645D]">
                      {[item.variantName, ...item.customizationLabels].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {item.itemNotes && (
                    <p className="text-xs text-[#6B645D] italic">Note: {item.itemNotes}</p>
                  )}
                  <div className="pt-2 flex items-center gap-4">
                    <div className="inline-flex items-center border border-[#D8D2C8] rounded-md">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity - 1)}
                        aria-label={`Decrease quantity for ${item.productName}`}
                        className="w-8 h-8 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono tabular-nums text-xs font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity + 1)}
                        aria-label={`Increase quantity for ${item.productName}`}
                        className="w-8 h-8 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.cartKey)}
                      className="inline-flex items-center gap-1 text-xs text-[#6B645D] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                <div className="font-mono tabular-nums text-sm font-semibold text-[#1A1817] shrink-0">
                  {formatPaise(displayLineTotal)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary & Coupon Sidebar */}
        <div className="lg:col-span-5 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
          <h2 className="font-display text-xl font-semibold text-[#1A1817]">Order Summary</h2>

          {/* Fulfilment preview */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2EFE9] rounded-lg">
              <button
                type="button"
                disabled={settings?.deliveryEnabled === false}
                onClick={() => setFulfilment('delivery')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  fulfilment === 'delivery'
                    ? 'bg-white text-[#1A1817] shadow-xs'
                    : 'text-[#524B44] disabled:opacity-40'
                }`}
              >
                Delivery
              </button>
              <button
                type="button"
                disabled={settings?.pickupEnabled === false}
                onClick={() => setFulfilment('pickup')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  fulfilment === 'pickup'
                    ? 'bg-white text-[#1A1817] shadow-xs'
                    : 'text-[#524B44] disabled:opacity-40'
                }`}
              >
                Pickup
              </button>
            </div>

            {fulfilment === 'delivery' && (
              <div>
                <label htmlFor="cart-pin" className="block text-xs font-medium text-[#524B44] mb-1">
                  Check Delivery PIN Code
                </label>
                <input
                  id="cart-pin"
                  type="text"
                  maxLength={6}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit PIN code (e.g. 560001)"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                />
                {quote?.matchedZone && (
                  <p className="text-xs text-[#15803D] mt-1">
                    Serviceable · {quote.matchedZone.name} (est. {quote.matchedZone.estimatedMinutes} mins)
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Coupon Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedCouponCode(couponInput);
            }}
            className="space-y-2 pt-4 border-t border-[#E5E0D8]"
          >
            <label htmlFor="coupon-input" className="block text-xs font-medium text-[#524B44]">
              Promo Code
            </label>
            <div className="flex gap-2">
              <input
                id="coupon-input"
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. WELCOME15)"
                className="flex-1 px-3.5 py-2 text-sm font-mono uppercase border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[#1A1817] hover:bg-[#322E2B] text-white rounded-lg whitespace-nowrap"
              >
                Apply
              </button>
            </div>
            {quote?.appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2 rounded-lg">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Tag className="w-3.5 h-3.5" />
                  {quote.appliedCoupon.code} applied (-{formatPaise(quote.appliedCoupon.discountPaise)})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCouponInput('');
                    setAppliedCouponCode('');
                  }}
                  className="underline font-semibold"
                >
                  Remove
                </button>
              </div>
            )}
            {quote?.couponError && (
              <p role="alert" className="text-xs text-[#B91C1C]">
                {quote.couponError}
              </p>
            )}
          </form>

          {/* Server-Calculated Breakdown */}
          {quote && (
            <div className="space-y-2.5 pt-4 border-t border-[#E5E0D8] text-sm">
              <div className="flex justify-between text-[#524B44]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPaise(quote.subtotalPaise)}</span>
              </div>
              {quote.discountTotalPaise > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Discount ({quote.appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatPaise(quote.discountTotalPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#524B44]">
                <span>{fulfilment === 'pickup' ? 'Pickup Fee' : 'Delivery Fee'}</span>
                <span className="font-mono tabular-nums">
                  {quote.deliveryFeePaise === 0 ? 'Free' : formatPaise(quote.deliveryFeePaise)}
                </span>
              </div>
              {quote.taxTotalPaise > 0 && (
                <div className="flex justify-between text-[#524B44]">
                  <span>Estimated Tax ({((settings?.taxRateBps ?? 0) / 100).toFixed(1)}%)</span>
                  <span className="font-mono tabular-nums">{formatPaise(quote.taxTotalPaise)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#E5E0D8] text-base font-semibold text-[#1A1817]">
                <span>Server-Verified Total</span>
                <span className="font-mono tabular-nums">{formatPaise(quote.grandTotalPaise)}</span>
              </div>
              {quote.freeDeliveryRemainingPaise !== null && quote.freeDeliveryRemainingPaise > 0 && (
                <p className="text-xs text-[#6B645D]">
                  Add {formatPaise(quote.freeDeliveryRemainingPaise)} more for free delivery in this zone.
                </p>
              )}
            </div>
          )}

          {quote && quote.errors.length > 0 && (
            <div role="alert" className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] space-y-1">
              {quote.errors.map((err, i) => (
                <p key={i} className="text-xs text-[#991B1B]">
                  {err}
                </p>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={quoting}
            onClick={() => navigate('/checkout')}
            className="w-full py-3.5 min-h-[46px] bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {quoting ? 'Verifying totals...' : 'Proceed to Checkout'}
          </button>
        </div>
      </div>
    </div>
  );
}
