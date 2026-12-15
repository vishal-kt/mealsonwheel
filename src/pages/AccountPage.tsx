import { useCallback, useEffect, useState } from 'react';
import { LogOut, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link, useRouter } from '../context/RouterContext.tsx';
import { ORDER_STATUS_LABELS } from '../shared/orderStateMachine.ts';
import { formatPaise } from '../shared/pricing.ts';
import type { CustomerAddress, OrderRecord } from '../shared/types.ts';

export function AccountPage() {
  const { user, setSession, clearSession, apiFetch, replaceCart, notify, setCartDrawerOpen } =
    useApp();
  const { navigate } = useRouter();

  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Logged-in dashboard state
  const [activeTab, setActiveTab] = useState<'orders' | 'addresses' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [profileName, setProfileName] = useState(user?.fullName ?? '');
  const [profilePhone, setProfilePhone] = useState(user?.phone ?? '');

  // New Address Form
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrArea, setAddrArea] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrPin, setAddrPin] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setProfileName(user.fullName);
    setProfilePhone(user.phone);
    setAddrPhone(user.phone);
    const [ordRes, addrRes] = await Promise.all([
      apiFetch('/api/account/orders'),
      apiFetch('/api/account/addresses'),
    ]);
    if (ordRes.ok) {
      const data = await ordRes.json();
      setOrders(data.orders ?? []);
    }
    if (addrRes.ok) {
      const data = await addrRes.json();
      setAddresses(data.addresses ?? []);
    }
  }, [user, apiFetch]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMessage(null);
    setBusy(true);
    try {
      if (authTab === 'reset') {
        const res = await fetch('/api/auth/password-reset/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) setAuthError(data.error || 'Password reset unavailable.');
        else setAuthMessage(data.message);
        return;
      }

      const endpoint = authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        authTab === 'login' ? { email, password } : { email, password, fullName, phone };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setSession(data.token, data.user);
      notify(`Welcome, ${data.user.fullName}.`, 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/account/profile', {
      method: 'PUT',
      body: JSON.stringify({ fullName: profileName, phone: profilePhone }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Unable to update profile.', 'error');
      return;
    }
    if (user) {
      // Keep token, refresh user fields
      setProfileName(data.user.fullName);
      setProfilePhone(data.user.phone);
    }
    notify('Profile updated.', 'success');
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError(null);
    const res = await apiFetch('/api/account/addresses', {
      method: 'POST',
      body: JSON.stringify({
        label: addrLabel,
        recipientName: user?.fullName || profileName,
        phone: addrPhone || profilePhone,
        addressLine1: addrLine1,
        area: addrArea,
        city: addrCity,
        postalCode: addrPin,
        isDefault: addresses.length === 0,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAddrError(data.error || 'Could not save address.');
      return;
    }
    setAddrLine1('');
    setAddrArea('');
    setAddrCity('');
    setAddrPin('');
    notify('Address saved.', 'success');
    loadAccountData();
  };

  const handleDeleteAddress = async (id: number) => {
    const res = await apiFetch(`/api/account/addresses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      notify('Address removed.', 'info');
      loadAccountData();
    }
  };

  const handleReorder = async (orderReference: string) => {
    const res = await apiFetch(`/api/account/orders/${encodeURIComponent(orderReference)}/reorder`, {
      method: 'POST',
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not reorder items.', 'error');
      return;
    }
    if ((data.cartItems ?? []).length === 0) {
      notify('None of the items from this order are currently available.', 'error');
      return;
    }
    replaceCart(data.cartItems);
    if (data.warnings?.length) {
      notify(data.warnings[0], 'info');
    } else {
      notify('Cart populated using current live prices and availability.', 'success');
    }
    setCartDrawerOpen(true);
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Customer Account</h1>
          <p className="text-sm text-[#524B44]">
            Manage saved addresses, view your order history, and reorder past meals.
          </p>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2EFE9] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md ${
                authTab === 'login' ? 'bg-white text-[#1A1817] shadow-xs' : 'text-[#524B44]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setAuthError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md ${
                authTab === 'register' ? 'bg-white text-[#1A1817] shadow-xs' : 'text-[#524B44]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authTab === 'register' && (
              <>
                <div>
                  <label htmlFor="acc-name" className="block text-xs font-medium text-[#524B44] mb-1">
                    Full Name
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="acc-phone" className="block text-xs font-medium text-[#524B44] mb-1">
                    Phone Number
                  </label>
                  <input
                    id="acc-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="acc-email" className="block text-xs font-medium text-[#524B44] mb-1">
                Email Address
              </label>
              <input
                id="acc-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
              />
            </div>

            {authTab !== 'reset' && (
              <div>
                <label htmlFor="acc-pass" className="block text-xs font-medium text-[#524B44] mb-1">
                  Password {authTab === 'register' && '(min 8 characters)'}
                </label>
                <input
                  id="acc-pass"
                  type="password"
                  required
                  minLength={authTab === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
                />
              </div>
            )}

            {authError && (
              <p role="alert" className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
                {authError}
              </p>
            )}
            {authMessage && (
              <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-3 py-2 rounded-lg">
                {authMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold rounded-lg"
            >
              {busy
                ? 'Please wait...'
                : authTab === 'login'
                  ? 'Sign In'
                  : authTab === 'register'
                    ? 'Create Account'
                    : 'Request Password Reset'}
            </button>
          </form>

          {authTab === 'login' && (
            <button
              type="button"
              onClick={() => {
                setAuthTab('reset');
                setAuthError(null);
              }}
              className="text-xs text-[#6B645D] hover:text-[#1A1817] underline block mx-auto"
            >
              Forgot your password?
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#E5E0D8]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1A1817]">{user.fullName}</h1>
          <p className="text-sm text-[#524B44]">
            {user.email} · Role: <span className="capitalize font-medium">{user.role}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          {(user.role === 'admin' || user.role === 'staff') && (
            <Link
              to="/admin"
              className="px-4 py-2 text-xs font-semibold bg-[#1A1817] text-white rounded-lg"
            >
              Open Admin Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              clearSession();
              notify('Signed out.', 'info');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[#D8D2C8] bg-white hover:bg-[#F2EFE9] rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2">
        {(['orders', 'addresses', 'profile'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg capitalize ${
              activeTab === tab
                ? 'bg-[#1A1817] text-white'
                : 'bg-[#F2EFE9] text-[#524B44] hover:text-[#1A1817]'
            }`}
          >
            {tab === 'orders'
              ? `Order History (${orders.length})`
              : tab === 'addresses'
                ? `Saved Addresses (${addresses.length})`
                : 'Profile'}
          </button>
        ))}
      </div>

      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="p-10 bg-white border border-[#E5E0D8] rounded-xl text-center space-y-3">
              <p className="text-sm text-[#524B44]">You have not placed any orders yet.</p>
              <Link
                to="/menu"
                className="inline-flex px-5 py-2.5 bg-[#C2410C] text-white text-xs font-semibold rounded-lg"
              >
                Explore Menu
              </Link>
            </div>
          ) : (
            orders.map((ord) => (
              <div
                key={ord.id}
                className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-semibold text-[#1A1817]">
                      {ord.orderReference}
                    </span>
                    <span className="text-[#6B645D]">·</span>
                    <span className="font-medium text-[#1A1817]">
                      {ORDER_STATUS_LABELS[ord.status]}
                    </span>
                    <span className="text-[#6B645D]">·</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatPaise(ord.grandTotalPaise, ord.currency)}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B645D]">
                    {ord.items.map((i) => `${i.quantity}× ${i.productNameSnapshot}`).join(', ')}
                  </p>
                  <p className="text-xs text-[#857D74]">
                    {new Date(ord.createdAt + 'Z').toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/order/${ord.orderReference}`)}
                    className="px-3.5 py-2 text-xs font-semibold border border-[#D8D2C8] hover:bg-[#F2EFE9] rounded-lg"
                  >
                    Track / Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReorder(ord.orderReference)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1A1817] text-white hover:bg-[#C2410C] rounded-lg"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reorder</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-3">
            {addresses.length === 0 ? (
              <p className="p-6 bg-white border border-[#E5E0D8] rounded-xl text-sm text-[#524B44]">
                No saved addresses yet. Add one on the right for faster checkout.
              </p>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-[#1A1817]">
                      {addr.label} {addr.isDefault ? '· Default' : ''}
                    </p>
                    <p className="text-xs text-[#524B44]">
                      {addr.addressLine1}
                      {addr.area ? `, ${addr.area}` : ''}, {addr.city} - {addr.postalCode}
                    </p>
                    <p className="text-xs font-mono text-[#6B645D]">{addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label={`Delete ${addr.label} address`}
                    className="p-2 text-[#6B645D] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="lg:col-span-6 bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display text-lg font-semibold text-[#1A1817]">Add New Address</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-addr-label" className="block text-xs text-[#524B44] mb-1">
                  Label
                </label>
                <input
                  id="new-addr-label"
                  type="text"
                  required
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D8D2C8] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-addr-phone" className="block text-xs text-[#524B44] mb-1">
                  Phone *
                </label>
                <input
                  id="new-addr-phone"
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8D2C8] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="new-addr-line1" className="block text-xs text-[#524B44] mb-1">
                Street Address *
              </label>
              <input
                id="new-addr-line1"
                type="text"
                required
                value={addrLine1}
                onChange={(e) => setAddrLine1(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D8D2C8] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="new-addr-area" className="block text-xs text-[#524B44] mb-1">
                  Area
                </label>
                <input
                  id="new-addr-area"
                  type="text"
                  value={addrArea}
                  onChange={(e) => setAddrArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D8D2C8] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-addr-city" className="block text-xs text-[#524B44] mb-1">
                  City *
                </label>
                <input
                  id="new-addr-city"
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D8D2C8] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="new-addr-pin" className="block text-xs text-[#524B44] mb-1">
                  PIN Code *
                </label>
                <input
                  id="new-addr-pin"
                  type="text"
                  required
                  maxLength={6}
                  value={addrPin}
                  onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8D2C8] rounded-lg"
                />
              </div>
            </div>
            {addrError && <p className="text-xs text-[#B91C1C]">{addrError}</p>}
            <button
              type="submit"
              className="px-4 py-2.5 bg-[#1A1817] text-white text-xs font-semibold rounded-lg"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4"
        >
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-[#524B44] mb-1">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs font-medium text-[#524B44] mb-1">
              Phone Number
            </label>
            <input
              id="prof-phone"
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 bg-[#C2410C] text-white text-sm font-semibold rounded-lg"
          >
            Update Profile
          </button>
        </form>
      )}
    </div>
  );
}
