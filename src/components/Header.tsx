import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link, useRouter } from '../context/RouterContext.tsx';

export function Header() {
  const { settings, cartCount, setCartDrawerOpen, user } = useApp();
  const { pathname } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const brandName = settings?.brandName || 'Meals of Wheels';

  const navItems = [
    { label: 'Menu', to: '/menu' },
    { label: 'Offers', to: '/offers' },
    { label: 'Track Order', to: '/track' },
    { label: 'About', to: '/about' },
    { label: user ? 'Account' : 'Sign In', to: '/account' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E0D8] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="font-display text-xl font-semibold tracking-tight text-[#1A1817] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C2410C]"
        >
          {brandName}
        </Link>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#524B44]"
        >
          {navItems.map((item) => {
            const active =
              item.to === '/'
                ? pathname === '/'
                : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C2410C] ${
                  active
                    ? 'text-[#1A1817] border-[#C2410C]'
                    : 'border-transparent hover:text-[#1A1817] hover:border-[#D6CFC4]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Bag) + Mobile Menu button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            aria-label={`Open shopping bag with ${cartCount} items`}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] text-sm font-medium text-white bg-[#1A1817] hover:bg-[#322E2B] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Bag</span>
            <span className="font-mono tabular-nums text-xs opacity-90">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E5E0D8] text-[#1A1817] hover:bg-[#F2EFE9] focus-visible:outline-2 focus-visible:outline-[#C2410C]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#E5E0D8] bg-[#FAF9F6] px-4 py-4 space-y-1"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={`block px-3 py-3 rounded-lg text-base font-medium transition-colors ${
                pathname === item.to
                  ? 'bg-[#F2EFE9] text-[#1A1817]'
                  : 'text-[#524B44] hover:bg-[#F2EFE9] hover:text-[#1A1817]'
              }`}
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/contact"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-3 rounded-lg text-base font-medium text-[#524B44] hover:bg-[#F2EFE9]"
          >
            Contact
          </Link>
          <Link
            to="/admin"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-3 rounded-lg text-sm font-medium text-[#6B645D] hover:bg-[#F2EFE9]"
          >
            Staff & Admin Portal
          </Link>
        </nav>
      )}
    </header>
  );
}
