import { MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';

export function Footer() {
  const { settings } = useApp();
  const brandName = settings?.brandName || 'Meals of Wheels';
  const cleanWhatsapp = (settings?.whatsappNumber ?? '').replace(/\D/g, '');

  return (
    <footer className="bg-[#1A1817] text-[#E8E2D9] border-t border-[#2E2A27] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-white">{brandName}</h2>
            {settings?.tagline && (
              <p className="text-sm text-[#B8B0A6] leading-relaxed max-w-xs">
                {settings.tagline}
              </p>
            )}
            {cleanWhatsapp.length >= 10 && (
              <a
                href={`https://wa.me/${cleanWhatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#F5D0A9] hover:text-white pt-1 transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp Support</span>
              </a>
            )}
          </div>

          {/* Explore Links */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Order & Explore</h3>
            <ul className="space-y-2.5 text-sm text-[#B8B0A6]">
              <li>
                <Link to="/menu" className="hover:text-white transition-colors">
                  Full Menu
                </Link>
              </li>
              <li>
                <Link to="/offers" className="hover:text-white transition-colors">
                  Active Offers
                </Link>
              </li>
              <li>
                <Link to="/track" className="hover:text-white transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-white transition-colors">
                  Customer Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Kitchen Info (strictly configured values, graceful when unset) */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Kitchen Information</h3>
            <div className="space-y-2.5 text-sm text-[#B8B0A6]">
              {settings?.addressText ? (
                <p className="leading-relaxed">{settings.addressText}</p>
              ) : (
                <p>Address will appear here once configured by the owner.</p>
              )}
              {settings?.openingHoursText && (
                <p className="leading-relaxed">{settings.openingHoursText}</p>
              )}
              {settings?.phone && <p className="font-mono tabular-nums">{settings.phone}</p>}
              {settings?.email && <p>{settings.email}</p>}
            </div>
          </div>

          {/* Policies & Staff */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Policies & Operations</h3>
            <ul className="space-y-2.5 text-sm text-[#B8B0A6]">
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Support
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-white transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-white transition-colors">
                  Cancellation & Refund Policy
                </Link>
              </li>
              <li className="pt-2 border-t border-[#2E2A27]">
                <Link to="/admin" className="text-[#F5D0A9] hover:text-white transition-colors">
                  Staff & Admin Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#2E2A27] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9C948A]">
          <p>
            © {new Date().getFullYear()} {brandName}. All rights reserved.
          </p>
          <p>
            {settings?.isOpen
              ? 'Kitchen currently accepting orders'
              : settings?.allowPreorders
                ? 'Kitchen closed · Preorders enabled'
                : 'Kitchen currently closed'}
          </p>
        </div>
      </div>
    </footer>
  );
}
