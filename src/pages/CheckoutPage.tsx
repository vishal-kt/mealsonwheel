import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link, useRouter } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';
import type {
  CartQuoteResponse,
  CustomerAddress,
  FulfilmentType,
  OrderRecord,
  PaymentMethod,
} from '../shared/types.ts';

interface PendingPaymentSession {
  order: OrderRecord;
  provider: 'razorpay' | 'demo' | 'cod';
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  isDemo: boolean;
  razorpayKeyId: string | null;
  demoChallenge: {
    providerOrderId: string;
    providerPaymentId: string;
    amountPaise: number;
    signature: string;
  } | null;
}

export function CheckoutPage() {
  const {
    cart,
    settings,
    user,
    deliveryZones,
    paymentMode,
    appliedCouponCode,
    setAppliedCouponCode,
    apiFetch,
    clearCart,
    notify,
    setLastPlacedOrderRef,
  } = useApp();
  const { navigate } = useRouter();

  const [fulfilmentType, setFulfilmentType] = useState<FulfilmentType>(
    settings?.deliveryEnabled === false ? 'pickup' : 'delivery',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    paymentMode === 'razorpay' ? 'razorpay' : 'demo_online',
  );

  // Customer & delivery fields
  const [customerName, setCustomerName] = useState(user?.fullName ?? '');
  const [customerEmail, setCustomerEmail] = useState(user?.email ?? '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone ?? '');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [landmark, setLandmark] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [couponInput, setCouponInput] = useState(appliedCouponCode);

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [quote, setQuote] = useState<CartQuoteResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingSession, setPendingSession] = useState<PendingPaymentSession | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  // Stable idempotency key per checkout attempt so double-clicks/retries never duplicate orders
  const idempotencyKeyRef = useRef<string>(
    `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
  );

  useEffect(() => {
    if (user) {
      if (!customerName) setCustomerName(user.fullName);
      if (!customerEmail) setCustomerEmail(user.email);
      if (!customerPhone) setCustomerPhone(user.phone);
      (async () => {
        const res = await apiFetch('/api/account/addresses');
        if (res.ok) {
          const data = await res.json();
          setSavedAddresses(data.addresses ?? []);
          const def = (data.addresses ?? []).find((a: CustomerAddress) => a.isDefault);
          if (def && !addressLine1) {
            setAddressLine1(def.addressLine1);
            setAddressLine2(def.addressLine2);
            setArea(def.area);
            setCity(def.city);
            setStateName(def.state);
            setPostalCode(def.postalCode);
            setLandmark(def.landmark);
          }
        }
      })();
    }
  }, [user, apiFetch]);

  // Re-quote from server whenever cart, fulfilment, PIN, or coupon changes
  useEffect(() => {
    if (cart.length === 0) return;
    const controller = new AbortController();
    (async () => {
      try {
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
            fulfilmentType,
            postalCode: fulfilmentType === 'delivery' ? postalCode : '',
            couponCode: appliedCouponCode,
            guestEmail: customerEmail,
          }),
        });
        if (res.ok) {
          setQuote(await res.json());
        }
      } catch {
        // ignore abort
      }
    })();
    return () => controller.abort();
  }, [cart, fulfilmentType, postalCode, appliedCouponCode, customerEmail, apiFetch]);

  const applySavedAddress = (addr: CustomerAddress) => {
    setCustomerName(addr.recipientName);
    setCustomerPhone(addr.phone);
    setAddressLine1(addr.addressLine1);
    setAddressLine2(addr.addressLine2);
    setArea(addr.area);
    setCity(addr.city);
    setStateName(addr.state);
    setPostalCode(addr.postalCode);
    setLandmark(addr.landmark);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    try {
      setSubmitting(true);
      const res = await apiFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          fulfilmentType,
          paymentMethod,
          customerName,
          customerEmail,
          customerPhone,
          customerNotes,
          couponCode: appliedCouponCode,
          deliveryAddress:
            fulfilmentType === 'delivery'
              ? {
                  recipientName: customerName,
                  phone: customerPhone,
                  addressLine1,
                  addressLine2,
                  area,
                  city,
                  state: stateName,
                  postalCode,
                  landmark,
                }
              : null,
          items: cart.map((c) => ({
            cartKey: c.cartKey,
            productId: c.productId,
            variantId: c.variantId,
            customizationOptionIds: c.customizationOptionIds,
            quantity: c.quantity,
            itemNotes: c.itemNotes,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Could not place order. Please review your details.');
        if (data.quote) setQuote(data.quote);
        return;
      }

      const placedOrder: OrderRecord = data.order;
      setLastPlacedOrderRef({
        orderReference: placedOrder.orderReference,
        contact: placedOrder.guestPhone || placedOrder.guestEmail,
      });

      if (placedOrder.paymentMethod === 'cod') {
        clearCart();
        notify(`Order ${placedOrder.orderReference} placed with Cash on Delivery.`, 'success');
        navigate(`/order/${placedOrder.orderReference}`);
        return;
      }

      // Online payment (Demo Mode or Razorpay) requires server-verified completion
      setPendingSession({
        order: placedOrder,
        ...data.paymentSession,
      });
    } catch {
      setFormError('Network error while submitting order. Safe to retry without duplicates.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoVerification = async (outcome: 'paid' | 'failed' | 'cancelled') => {
    if (!pendingSession || verifyingPayment) return;
    try {
      setVerifyingPayment(true);
      setFormError(null);
      const challenge = pendingSession.demoChallenge;
      const res = await apiFetch('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderReference: pendingSession.order.orderReference,
          providerOrderId: pendingSession.providerOrderId,
          providerPaymentId: challenge?.providerPaymentId ?? '',
          amountPaise: pendingSession.amountPaise,
          signature: outcome === 'paid' ? challenge?.signature ?? '' : '',
          outcome,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Payment verification failed.');
        return;
      }

      if (outcome === 'paid') {
        clearCart();
        notify('Demo payment verified server-side. Redirecting to order tracking.', 'success');
        navigate(`/order/${pendingSession.order.orderReference}`);
      } else {
        setPendingSession((prev) => (prev ? { ...prev, order: data.order } : null));
        notify(
          outcome === 'cancelled'
            ? 'Checkout marked cancelled. Order remains unpaid.'
            : 'Payment failure recorded. Order remains unpaid.',
          'info',
        );
      }
    } finally {
      setVerifyingPayment(false);
    }
  };

  if (cart.length === 0 && !pendingSession) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Nothing to check out</h1>
        <p className="text-sm text-[#524B44]">Add dishes to your bag before checking out.</p>
        <Link
          to="/menu"
          className="inline-flex px-6 py-3 bg-[#1A1817] text-white text-sm font-semibold rounded-lg"
        >
          Go to Menu
        </Link>
      </div>
    );
  }

  // Step 2: Explicitly Labelled Payment Verification Screen (Demo or Razorpay)
  if (pendingSession) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#B45309] inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              {pendingSession.isDemo
                ? 'Demo Payment Mode — Not a Real Charge'
                : 'Razorpay Payment Checkout'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1817]">
              Complete Payment Verification
            </h1>
            <p className="text-sm text-[#524B44]">
              Order <span className="font-mono font-semibold">{pendingSession.order.orderReference}</span>{' '}
              created on the server for{' '}
              <span className="font-mono font-semibold tabular-nums">
                {formatPaise(pendingSession.amountPaise, pendingSession.currency)}
              </span>
              . Current payment status:{' '}
              <strong className="uppercase font-mono text-xs">
                {pendingSession.order.paymentStatus}
              </strong>
              .
            </p>
          </div>

          {pendingSession.isDemo ? (
            <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E] space-y-2">
              <p className="font-semibold">
                Sandbox / Demo Mode active (Razorpay credentials are not configured).
              </p>
              <p className="text-xs leading-relaxed">
                No real card or UPI charge will occur. Choose a simulated outcome below — the server
                verifies an HMAC signature and amount match before updating payment state.
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#F2EFE9] border border-[#E5E0D8] text-sm text-[#524B44]">
              Razorpay order <span className="font-mono">{pendingSession.providerOrderId}</span> is
              ready. Complete checkout via Razorpay SDK or webhook verification.
            </div>
          )}

          {formError && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 rounded-lg">
              {formError}
            </p>
          )}

          {pendingSession.isDemo && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => handleDemoVerification('paid')}
                className="py-3 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Verify Demo Payment
              </button>
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => handleDemoVerification('failed')}
                className="py-3 px-4 border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2] text-sm font-semibold rounded-lg transition-colors"
              >
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={verifyingPayment}
                onClick={() => handleDemoVerification('cancelled')}
                className="py-3 px-4 border border-[#D8D2C8] text-[#524B44] hover:bg-[#F2EFE9] text-sm font-semibold rounded-lg transition-colors"
              >
                Cancel Checkout
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-[#E5E0D8] flex items-center justify-between text-xs text-[#6B645D]">
            <span>Provider Order ID: {pendingSession.providerOrderId}</span>
            <Link
              to={`/order/${pendingSession.order.orderReference}`}
              className="font-semibold text-[#C2410C] hover:underline"
            >
              View Order Status
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const allSamplePins = Array.from(new Set(deliveryZones.flatMap((z) => z.postalCodes))).slice(0, 6);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Checkout</h1>
        <p className="text-sm text-[#524B44]">
          Every price, discount, and delivery zone is validated by our server before your order is confirmed.
        </p>
      </div>

      {!settings?.allowGuestCheckout && !user && (
        <div className="p-6 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-[#92400E]">
            Guest checkout is currently disabled. Please sign in to place your order.
          </p>
          <Link
            to="/account"
            className="px-4 py-2 bg-[#1A1817] text-white text-xs font-semibold rounded-lg"
          >
            Sign In / Register
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Fulfilment Choice */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#1A1817]">
              1. Fulfilment Method
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={settings?.deliveryEnabled === false}
                onClick={() => setFulfilmentType('delivery')}
                className={`p-4 text-left rounded-lg border transition-colors ${
                  fulfilmentType === 'delivery'
                    ? 'border-[#C2410C] bg-[#FFF7F3]'
                    : 'border-[#E5E0D8] hover:border-[#CFC7BC] disabled:opacity-40'
                }`}
              >
                <p className="text-sm font-semibold text-[#1A1817]">Delivery</p>
                <p className="text-xs text-[#6B645D] mt-0.5">To your doorstep within service zones</p>
              </button>
              <button
                type="button"
                disabled={settings?.pickupEnabled === false}
                onClick={() => setFulfilmentType('pickup')}
                className={`p-4 text-left rounded-lg border transition-colors ${
                  fulfilmentType === 'pickup'
                    ? 'border-[#C2410C] bg-[#FFF7F3]'
                    : 'border-[#E5E0D8] hover:border-[#CFC7BC] disabled:opacity-40'
                }`}
              >
                <p className="text-sm font-semibold text-[#1A1817]">Kitchen Pickup</p>
                <p className="text-xs text-[#6B645D] mt-0.5">Collect directly · No delivery fee</p>
              </button>
            </div>
          </section>

          {/* Customer Details */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#1A1817]">
              2. Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="chk-name" className="block text-xs font-medium text-[#524B44] mb-1">
                  Full Name *
                </label>
                <input
                  id="chk-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                />
              </div>
              <div>
                <label htmlFor="chk-phone" className="block text-xs font-medium text-[#524B44] mb-1">
                  Phone Number *
                </label>
                <input
                  id="chk-phone"
                  type="tel"
                  required
                  placeholder="10-digit mobile number"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="chk-email" className="block text-xs font-medium text-[#524B44] mb-1">
                  Email Address * (used for order verification & tracking)
                </label>
                <input
                  id="chk-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                />
              </div>
            </div>
          </section>

          {/* Delivery Address */}
          {fulfilmentType === 'delivery' && (
            <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-[#1A1817]">
                  3. Delivery Address
                </h2>
                {allSamplePins.length > 0 && (
                  <p className="text-xs text-[#6B645D]">
                    Serviceable PINs: <span className="font-mono">{allSamplePins.join(', ')}</span>
                  </p>
                )}
              </div>

              {savedAddresses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#524B44]">Use a saved address:</p>
                  <div className="flex flex-wrap gap-2">
                    {savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => applySavedAddress(addr)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#D8D2C8] hover:border-[#C2410C] rounded-lg"
                      >
                        {addr.label} · {addr.postalCode}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="chk-addr1" className="block text-xs font-medium text-[#524B44] mb-1">
                    Street Address / Flat / Building *
                  </label>
                  <input
                    id="chk-addr1"
                    type="text"
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-addr2" className="block text-xs font-medium text-[#524B44] mb-1">
                    Apartment / Floor (optional)
                  </label>
                  <input
                    id="chk-addr2"
                    type="text"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-area" className="block text-xs font-medium text-[#524B44] mb-1">
                    Neighborhood / Area
                  </label>
                  <input
                    id="chk-area"
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-[#524B44] mb-1">
                    City *
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-pin" className="block text-xs font-medium text-[#524B44] mb-1">
                    6-Digit PIN Code *
                  </label>
                  <input
                    id="chk-pin"
                    type="text"
                    required
                    maxLength={6}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-state" className="block text-xs font-medium text-[#524B44] mb-1">
                    State (optional)
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label htmlFor="chk-landmark" className="block text-xs font-medium text-[#524B44] mb-1">
                    Landmark (optional)
                  </label>
                  <input
                    id="chk-landmark"
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
              </div>
            </section>
          )}

          {/* Payment Method & Notes */}
          <section className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#1A1817]">
              {fulfilmentType === 'delivery' ? '4.' : '3.'} Payment Method
            </h2>
            <div className="space-y-2.5">
              <label
                className={`flex items-start gap-3 p-4 rounded-lg border cursor-pointer ${
                  paymentMethod !== 'cod'
                    ? 'border-[#C2410C] bg-[#FFF7F3]'
                    : 'border-[#E5E0D8] hover:border-[#CFC7BC]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod !== 'cod'}
                  onChange={() =>
                    setPaymentMethod(paymentMode === 'razorpay' ? 'razorpay' : 'demo_online')
                  }
                  className="mt-1 accent-[#C2410C]"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#1A1817]">
                    {paymentMode === 'razorpay'
                      ? 'Online Payment (UPI / Cards / Netbanking via Razorpay)'
                      : 'Online Payment — Demo / Sandbox Mode (No Real Charge)'}
                  </p>
                  <p className="text-xs text-[#524B44]">
                    {paymentMode === 'razorpay'
                      ? 'Verified server-side with Razorpay HMAC signatures and webhooks.'
                      : 'Razorpay credentials are not configured yet. Uses server-verified Demo Mode.'}
                  </p>
                </div>
              </label>

              {settings?.codEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 rounded-lg border cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'border-[#C2410C] bg-[#FFF7F3]'
                      : 'border-[#E5E0D8] hover:border-[#CFC7BC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 accent-[#C2410C]"
                  />
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#1A1817]">Cash on Delivery / Pickup</p>
                    <p className="text-xs text-[#524B44]">
                      Pay the verified order total directly upon delivery or collection.
                    </p>
                  </div>
                </label>
              )}
            </div>

            <div className="pt-2">
              <label htmlFor="chk-notes" className="block text-xs font-medium text-[#524B44] mb-1">
                Order / Delivery Instructions (optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                maxLength={400}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Ring bell once, leave at reception, cutlery request..."
                className="w-full px-3.5 py-2 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
              />
            </div>
          </section>
        </div>

        {/* Right: Server-Validated Order Review */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold text-[#1A1817]">Order Review</h2>

          <ul className="divide-y divide-[#F0ECE4] text-sm">
            {(quote?.lines ?? []).map((line) => (
              <li key={line.cartKey} className="py-3 first:pt-0 flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-[#1A1817]">
                    {line.quantity} × {line.productName}
                  </p>
                  {(line.variantName || line.customizations.length > 0) && (
                    <p className="text-xs text-[#6B645D]">
                      {[line.variantName, ...line.customizations.map((c) => c.optionName)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <span className="font-mono tabular-nums font-medium shrink-0">
                  {formatPaise(line.lineTotalPaise)}
                </span>
              </li>
            ))}
          </ul>

          {/* Inline Coupon */}
          <div className="flex gap-2 pt-3 border-t border-[#E5E0D8]">
            <label htmlFor="chk-coupon" className="sr-only">
              Promo code
            </label>
            <input
              id="chk-coupon"
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Promo code"
              className="flex-1 px-3 py-2 text-xs font-mono uppercase border border-[#D8D2C8] rounded-lg"
            />
            <button
              type="button"
              onClick={() => setAppliedCouponCode(couponInput)}
              className="px-3.5 py-2 text-xs font-semibold bg-[#1A1817] text-white rounded-lg"
            >
              Apply
            </button>
          </div>
          {quote?.couponError && <p className="text-xs text-[#B91C1C]">{quote.couponError}</p>}

          {quote && (
            <div className="space-y-2 pt-3 border-t border-[#E5E0D8] text-sm">
              <div className="flex justify-between text-[#524B44]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPaise(quote.subtotalPaise)}</span>
              </div>
              {quote.discountTotalPaise > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Promo ({quote.appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatPaise(quote.discountTotalPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#524B44]">
                <span>{fulfilmentType === 'pickup' ? 'Pickup' : 'Delivery Fee'}</span>
                <span className="font-mono tabular-nums">
                  {quote.deliveryFeePaise === 0 ? 'Free' : formatPaise(quote.deliveryFeePaise)}
                </span>
              </div>
              {quote.taxTotalPaise > 0 && (
                <div className="flex justify-between text-[#524B44]">
                  <span>Tax</span>
                  <span className="font-mono tabular-nums">{formatPaise(quote.taxTotalPaise)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#E5E0D8] text-base font-semibold text-[#1A1817]">
                <span>Total to Pay</span>
                <span className="font-mono tabular-nums">{formatPaise(quote.grandTotalPaise)}</span>
              </div>
            </div>
          )}

          {quote && quote.errors.length > 0 && (
            <div role="alert" className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-1">
              {quote.errors.map((err, i) => (
                <p key={i} className="text-xs text-[#991B1B]">
                  {err}
                </p>
              ))}
            </div>
          )}

          {formError && (
            <div role="alert" className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (!settings?.allowGuestCheckout && !user)}
            className="w-full py-3.5 min-h-[46px] bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-[#CFC7BC] text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {submitting
              ? 'Creating Verified Order...'
              : paymentMethod === 'cod'
                ? 'Place Order (Pay on Delivery)'
                : paymentMode === 'razorpay'
                  ? 'Continue to Razorpay Payment'
                  : 'Place Order (Demo Payment Mode)'}
          </button>

          <p className="text-xs text-[#6B645D] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#15803D]" />
            <span>Idempotent server-verified checkout. Retries will not double-create orders.</span>
          </p>
        </aside>
      </form>
    </div>
  );
}
