import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';

export function AboutPage() {
  const { settings, deliveryZones } = useApp();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="space-y-3">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1817]">
          About {settings?.brandName || 'Meals of Wheels'}
        </h1>
        <p className="text-base text-[#524B44] leading-relaxed whitespace-pre-line">
          {settings?.aboutCopy ||
            'Configure your kitchen story and brand background inside Admin -> Store Settings.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-[#E5E0D8]">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-2">
          <h2 className="font-display text-lg font-semibold text-[#1A1817]">Kitchen Details</h2>
          <p className="text-sm text-[#524B44]">
            {settings?.addressText || 'Kitchen address pending owner configuration.'}
          </p>
          {settings?.openingHoursText && (
            <p className="text-sm text-[#524B44]">{settings.openingHoursText}</p>
          )}
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#1A1817]">Service Zones</h2>
          {deliveryZones.length === 0 ? (
            <p className="text-sm text-[#524B44]">Delivery zones will appear once configured.</p>
          ) : (
            <ul className="space-y-2 text-xs text-[#524B44]">
              {deliveryZones.map((z) => (
                <li key={z.id}>
                  <strong className="text-[#1A1817]">{z.name}</strong> · Fee{' '}
                  {formatPaise(z.deliveryFeePaise)} · Min {formatPaise(z.minimumOrderPaise)} · PINs:{' '}
                  <span className="font-mono">{z.postalCodes.join(', ')}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div>
        <Link
          to="/menu"
          className="inline-flex px-6 py-3 bg-[#C2410C] text-white text-sm font-semibold rounded-lg"
        >
          Browse Menu
        </Link>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { settings, notify } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanWhatsapp = (settings?.whatsappNumber ?? '').replace(/\D/g, '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send message.');
        return;
      }
      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      notify('Message received by our team.', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-5">
        <h1 className="font-display text-3xl font-semibold text-[#1A1817]">Contact & Support</h1>
        <p className="text-sm text-[#524B44] leading-relaxed">
          Have a question about an order, dietary requirements, or bulk catering? Reach out using the
          configured support details below.
        </p>
        <div className="space-y-2 text-sm text-[#524B44] pt-2">
          {settings?.addressText && <p>{settings.addressText}</p>}
          {settings?.openingHoursText && <p>{settings.openingHoursText}</p>}
          {settings?.phone && <p className="font-mono">{settings.phone}</p>}
          {settings?.email && <p>{settings.email}</p>}
        </div>
        {cleanWhatsapp.length >= 10 && (
          <a
            href={`https://wa.me/${cleanWhatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#15803D] text-white text-xs font-semibold rounded-lg"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Message on WhatsApp</span>
          </a>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-xl font-semibold text-[#1A1817]">Send a Message</h2>
        {sent && (
          <p className="text-sm text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-lg">
            Thank you. Your inquiry has been saved for the restaurant team.
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cnt-name" className="block text-xs font-medium text-[#524B44] mb-1">
              Your Name *
            </label>
            <input
              id="cnt-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cnt-email" className="block text-xs font-medium text-[#524B44] mb-1">
              Email *
            </label>
            <input
              id="cnt-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
            />
          </div>
        </div>
        <div>
          <label htmlFor="cnt-phone" className="block text-xs font-medium text-[#524B44] mb-1">
            Phone (optional)
          </label>
          <input
            id="cnt-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#D8D2C8] rounded-lg"
          />
        </div>
        <div>
          <label htmlFor="cnt-msg" className="block text-xs font-medium text-[#524B44] mb-1">
            Message *
          </label>
          <textarea
            id="cnt-msg"
            rows={4}
            required
            minLength={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg"
          />
        </div>
        {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-3 bg-[#1A1817] hover:bg-[#C2410C] text-white text-sm font-semibold rounded-lg"
        >
          {submitting ? 'Sending...' : 'Submit Inquiry'}
        </button>
      </form>
    </div>
  );
}

export function PolicyPage({ type }: { type: 'privacy' | 'terms' | 'refund' }) {
  const { settings } = useApp();
  const title =
    type === 'privacy'
      ? 'Privacy Policy'
      : type === 'terms'
        ? 'Terms of Service'
        : 'Cancellation & Refund Policy';
  const body =
    type === 'privacy'
      ? settings?.privacyPolicy
      : type === 'terms'
        ? settings?.termsPolicy
        : settings?.refundPolicy;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <h1 className="font-display text-3xl font-semibold text-[#1A1817]">{title}</h1>
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 text-sm text-[#524B44] leading-relaxed whitespace-pre-line">
        {body || 'Policy text has not been published yet. Configure it in Admin -> Store Settings.'}
      </div>
    </div>
  );
}
