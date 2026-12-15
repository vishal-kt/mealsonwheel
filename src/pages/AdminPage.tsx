import { useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Tag,
  UtensilsCrossed,
} from 'lucide-react';
import { AdminCatalog } from '../components/admin/AdminCatalog.tsx';
import { AdminCoupons } from '../components/admin/AdminCoupons.tsx';
import { AdminOrders } from '../components/admin/AdminOrders.tsx';
import { AdminOverview } from '../components/admin/AdminOverview.tsx';
import { AdminReports } from '../components/admin/AdminReports.tsx';
import { AdminSettings } from '../components/admin/AdminSettings.tsx';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';

type AdminTab = 'overview' | 'orders' | 'catalog' | 'coupons' | 'settings' | 'reports';

export function AdminPage() {
  const { user, hasAdmin, requiresPasscode, setSession, clearSession, notify } = useApp();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // Auth / First-run bootstrap state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password, passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Admin initialization failed.');
        return;
      }
      setSession(data.token, data.user);
      notify('Administrator account created and signed in.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign-in failed.');
        return;
      }
      if (data.user.role !== 'admin' && data.user.role !== 'staff') {
        setError('This account does not have staff or administrator permissions.');
        return;
      }
      setSession(data.token, data.user);
      notify(`Signed in as ${data.user.fullName} (${data.user.role}).`, 'success');
    } finally {
      setBusy(false);
    }
  };

  // Unauthenticated gate: show First-Run Admin Claim if no admin exists yet, otherwise Staff Sign-In
  if (!user) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-[#F8F9FA]">
        <div className="max-w-md w-full bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#C2410C]">Protected Operations Console</p>
            <h1 className="font-display text-2xl font-semibold text-[#1A1817]">
              {hasAdmin ? 'Staff & Admin Sign In' : 'Initialize First Admin Account'}
            </h1>
            <p className="text-xs text-[#524B44] leading-relaxed">
              {hasAdmin
                ? 'Sign in with an authorized administrator or kitchen staff account.'
                : 'No administrator account exists yet. Complete this one-time setup to claim admin access. Once created, this setup form permanently locks.'}
            </p>
          </div>

          <form onSubmit={hasAdmin ? handleLogin : handleBootstrap} className="space-y-4">
            {!hasAdmin && (
              <div>
                <label htmlFor="adm-name" className="block text-xs font-medium text-[#524B44] mb-1">
                  Administrator Full Name *
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
                />
              </div>
            )}

            <div>
              <label htmlFor="adm-email" className="block text-xs font-medium text-[#524B44] mb-1">
                Email Address *
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="adm-pass" className="block text-xs font-medium text-[#524B44] mb-1">
                Password * {!hasAdmin && '(minimum 8 characters)'}
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                minLength={hasAdmin ? 1 : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
              />
            </div>

            {!hasAdmin && requiresPasscode && (
              <div>
                <label htmlFor="adm-code" className="block text-xs font-medium text-[#524B44] mb-1">
                  Bootstrap Passcode *
                </label>
                <input
                  id="adm-code"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg"
                />
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#1A1817] hover:bg-[#C2410C] text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {busy
                ? 'Authenticating...'
                : hasAdmin
                  ? 'Sign In to Dashboard'
                  : 'Create Admin Account'}
            </button>
          </form>

          <div className="pt-3 border-t border-[#E5E0D8] text-center">
            <Link to="/" className="text-xs text-[#6B645D] hover:text-[#1A1817]">
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Customer Role Forbidden Screen
  if (user.role !== 'admin' && user.role !== 'staff') {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-[#B91C1C] mx-auto" />
        <h1 className="font-display text-2xl font-semibold text-[#1A1817]">Access Restricted</h1>
        <p className="text-sm text-[#524B44]">
          You are signed in as a customer ({user.email}). Staff or administrator authorization is
          required to access kitchen operations.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link to="/" className="px-5 py-2.5 bg-[#1A1817] text-white text-xs font-semibold rounded-lg">
            Back to Storefront
          </Link>
          <button
            type="button"
            onClick={clearSession}
            className="px-5 py-2.5 border border-[#D8D2C8] text-xs font-semibold rounded-lg"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === 'admin';
  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders Queue', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'catalog', label: 'Menu & Catalog', icon: <UtensilsCrossed className="w-4 h-4" />, adminOnly: true },
    { id: 'coupons', label: 'Promotions', icon: <Tag className="w-4 h-4" />, adminOnly: true },
    { id: 'settings', label: 'Store Settings', icon: <Settings className="w-4 h-4" />, adminOnly: true },
    { id: 'reports', label: 'Reports & CSV', icon: <BarChart3 className="w-4 h-4" />, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);
  const activeLabel = visibleNav.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Sidebar (240px on desktop) */}
      <aside className="w-full lg:w-60 bg-[#1A1817] text-[#E8E2D9] flex flex-col justify-between shrink-0 no-print">
        <div className="p-5 space-y-6">
          <div>
            <Link to="/" className="font-display text-lg font-semibold text-white block">
              Meals of Wheels
            </Link>
            <p className="text-[11px] text-[#9C948A] mt-0.5 capitalize">{user.role} Console</p>
          </div>

          <nav aria-label="Admin sections" className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
            {visibleNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  activeTab === item.id
                    ? 'bg-[#C2410C] text-white'
                    : 'text-[#C9C1B8] hover:bg-[#2E2A27] hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="p-5 border-t border-[#2E2A27] flex lg:flex-col gap-3 items-center lg:items-stretch justify-between">
          <div className="text-xs truncate">
            <p className="font-semibold text-white truncate">{user.fullName}</p>
            <p className="text-[#9C948A] truncate">{user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="px-3 py-1.5 text-[11px] font-medium border border-[#3E3935] text-[#E8E2D9] hover:text-white rounded"
            >
              Storefront
            </Link>
            <button
              type="button"
              onClick={clearSession}
              aria-label="Sign out of admin dashboard"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-[#2E2A27] hover:bg-[#3E3935] text-white rounded"
            >
              <LogOut className="w-3 h-3" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#E5E0D8] px-6 flex items-center justify-between no-print">
          <p className="text-xs text-[#6B645D]">
            Admin <span aria-hidden="true">/</span>{' '}
            <strong className="text-[#1A1817] font-semibold">{activeLabel}</strong>
          </p>
          <span className="text-xs text-[#6B645D] capitalize">
            Kitchen Operations · {user.role}
          </span>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full">
          {activeTab === 'overview' && (
            <AdminOverview onSelectOrderTab={() => setActiveTab('orders')} />
          )}
          {activeTab === 'orders' && <AdminOrders />}
          {activeTab === 'catalog' && isAdmin && <AdminCatalog />}
          {activeTab === 'coupons' && isAdmin && <AdminCoupons />}
          {activeTab === 'settings' && isAdmin && <AdminSettings />}
          {activeTab === 'reports' && isAdmin && <AdminReports />}
        </main>
      </div>
    </div>
  );
}
