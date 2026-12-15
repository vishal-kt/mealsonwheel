import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatPaise } from '../../shared/pricing.ts';
import type { DeliveryZone, RestaurantSettings } from '../../shared/types.ts';

export function AdminSettings() {
  const { apiFetch, notify, refreshBootstrap } = useApp();
  const [form, setForm] = useState<RestaurantSettings | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [staff, setStaff] = useState<Array<{ id: number; email: string; fullName: string; role: string }>>([]);
  const [saving, setSaving] = useState(false);

  // New Zone Form
  const [zoneName, setZoneName] = useState('');
  const [zonePins, setZonePins] = useState('');
  const [zoneFeeInr, setZoneFeeInr] = useState('49');
  const [zoneMinInr, setZoneMinInr] = useState('250');
  const [zoneFreeInr, setZoneFreeInr] = useState('799');

  // New Staff Form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPass, setStaffPass] = useState('');
  const [staffRole, setStaffRole] = useState<'staff' | 'admin'>('staff');

  const loadAll = useCallback(async () => {
    const [sRes, stRes] = await Promise.all([
      apiFetch('/api/admin/settings'),
      apiFetch('/api/admin/staff'),
    ]);
    if (sRes.ok) {
      const data = await sRes.json();
      setForm(data.settings);
      setZones(data.deliveryZones ?? []);
    }
    if (stRes.ok) {
      const data = await stRes.json();
      setStaff(data.staff ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        notify('Could not save store settings.', 'error');
        return;
      }
      notify('Store settings updated live.', 'success');
      await refreshBootstrap();
    } finally {
      setSaving(false);
    }
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/delivery-zones', {
      method: 'POST',
      body: JSON.stringify({
        name: zoneName,
        postalCodes: zonePins,
        deliveryFeePaise: Math.round((Number(zoneFeeInr) || 0) * 100),
        minimumOrderPaise: Math.round((Number(zoneMinInr) || 0) * 100),
        freeDeliveryThresholdPaise: zoneFreeInr ? Math.round(Number(zoneFreeInr) * 100) : null,
        estimatedMinutes: 35,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not add delivery zone.', 'error');
      return;
    }
    setZoneName('');
    setZonePins('');
    notify('Delivery zone added.', 'success');
    await loadAll();
    await refreshBootstrap();
  };

  const handleDeleteZone = async (id: number) => {
    const res = await apiFetch(`/api/admin/delivery-zones/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAll();
      await refreshBootstrap();
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify({
        fullName: staffName,
        email: staffEmail,
        password: staffPass,
        role: staffRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not add team account.', 'error');
      return;
    }
    setStaffName('');
    setStaffEmail('');
    setStaffPass('');
    notify(`Created ${staffRole} account.`, 'success');
    loadAll();
  };

  if (!form) return <p className="text-xs text-[#6B645D]">Loading settings...</p>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Store Settings & Zones</h2>
        <p className="text-xs text-[#6B645D]">
          Configure real business details, fulfilment availability, tax rate, and service PIN codes.
        </p>
      </div>

      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-[#E5E0D8] rounded-lg p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="st-brand" className="block text-xs font-medium text-[#524B44] mb-1">
              Brand Name
            </label>
            <input
              id="st-brand"
              type="text"
              value={form.brandName}
              onChange={(e) => setForm({ ...form, brandName: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="st-tagline" className="block text-xs font-medium text-[#524B44] mb-1">
              Tagline
            </label>
            <input
              id="st-tagline"
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="st-phone" className="block text-xs font-medium text-[#524B44] mb-1">
              Business Phone
            </label>
            <input
              id="st-phone"
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="st-wa" className="block text-xs font-medium text-[#524B44] mb-1">
              WhatsApp Support Number (with country code, e.g. 919876543210)
            </label>
            <input
              id="st-wa"
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="st-email" className="block text-xs font-medium text-[#524B44] mb-1">
              Support Email
            </label>
            <input
              id="st-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div>
            <label htmlFor="st-tax" className="block text-xs font-medium text-[#524B44] mb-1">
              Tax Rate (% — e.g. 5 for 5% GST, 0 to disable)
            </label>
            <input
              id="st-tax"
              type="number"
              step="0.5"
              min="0"
              max="30"
              value={(form.taxRateBps / 100).toString()}
              onChange={(e) =>
                setForm({ ...form, taxRateBps: Math.round((Number(e.target.value) || 0) * 100) })
              }
              className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="st-addr" className="block text-xs font-medium text-[#524B44] mb-1">
              Kitchen Address
            </label>
            <input
              id="st-addr"
              type="text"
              value={form.addressText}
              onChange={(e) => setForm({ ...form, addressText: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="st-hours" className="block text-xs font-medium text-[#524B44] mb-1">
              Opening Hours
            </label>
            <input
              id="st-hours"
              type="text"
              value={form.openingHoursText}
              onChange={(e) => setForm({ ...form, openingHoursText: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="st-notice" className="block text-xs font-medium text-[#524B44] mb-1">
              Storefront Operational Notice (leave blank to hide)
            </label>
            <input
              id="st-notice"
              type="text"
              value={form.operationalNotice}
              onChange={(e) => setForm({ ...form, operationalNotice: e.target.value })}
              className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-3 border-t border-[#E5E0D8] text-xs">
          {(
            [
              ['isOpen', 'Kitchen Open'],
              ['allowPreorders', 'Allow Preorders When Closed'],
              ['allowGuestCheckout', 'Allow Guest Checkout'],
              ['deliveryEnabled', 'Delivery Enabled'],
              ['pickupEnabled', 'Pickup Enabled'],
              ['codEnabled', 'Cash on Delivery Enabled'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={Boolean(form[key])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="accent-[#C2410C]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#C2410C] text-white text-xs font-semibold rounded-lg"
          >
            {saving ? 'Saving...' : 'Save Store Settings'}
          </button>
        </div>
      </form>

      {/* Delivery Zones */}
      <section className="bg-white border border-[#E5E0D8] rounded-lg p-6 space-y-5">
        <h3 className="text-sm font-semibold text-[#1A1817]">Delivery Zones & PIN Codes</h3>
        <div className="space-y-2">
          {zones.map((z) => (
            <div
              key={z.id}
              className="p-3.5 bg-[#FAF9F6] border border-[#E5E0D8] rounded-md flex items-center justify-between gap-4 text-xs"
            >
              <div>
                <p className="font-semibold text-[#1A1817]">{z.name}</p>
                <p className="text-[#524B44] mt-0.5">
                  Fee: {formatPaise(z.deliveryFeePaise)} · Min: {formatPaise(z.minimumOrderPaise)} ·
                  Free over:{' '}
                  {z.freeDeliveryThresholdPaise
                    ? formatPaise(z.freeDeliveryThresholdPaise)
                    : 'None'}
                </p>
                <p className="font-mono text-[11px] text-[#6B645D] mt-0.5">
                  PINs: {z.postalCodes.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteZone(z.id)}
                aria-label={`Delete zone ${z.name}`}
                className="text-[#B91C1C]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddZone} className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-3 border-t border-[#E5E0D8]">
          <input
            type="text"
            required
            placeholder="Zone Name"
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value)}
            className="px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
          <input
            type="text"
            required
            placeholder="PINs (comma separated)"
            value={zonePins}
            onChange={(e) => setZonePins(e.target.value)}
            className="px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
          <input
            type="number"
            placeholder="Fee (INR)"
            value={zoneFeeInr}
            onChange={(e) => setZoneFeeInr(e.target.value)}
            className="px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
          <input
            type="number"
            placeholder="Min Order (INR)"
            value={zoneMinInr}
            onChange={(e) => setZoneMinInr(e.target.value)}
            className="px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-[#1A1817] text-white text-xs font-semibold rounded-md"
          >
            Add Zone
          </button>
        </form>
      </section>

      {/* Staff Accounts */}
      <section className="bg-white border border-[#E5E0D8] rounded-lg p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#1A1817]">Staff & Admin Access</h3>
        <ul className="divide-y divide-[#F0ECE4] text-xs">
          {staff.map((m) => (
            <li key={m.id} className="py-2 flex justify-between">
              <span>
                <strong>{m.fullName}</strong> ({m.email})
              </span>
              <span className="font-mono uppercase text-[#6B645D]">{m.role}</span>
            </li>
          ))}
        </ul>
        <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-3 border-t border-[#E5E0D8]">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className="px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
          <input
            type="email"
            required
            placeholder="Email"
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            className="px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (8+ chars)"
            value={staffPass}
            onChange={(e) => setStaffPass(e.target.value)}
            className="px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
          <select
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as 'staff' | 'admin')}
            className="px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          >
            <option value="staff">Staff (Orders only)</option>
            <option value="admin">Admin (Full access)</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 bg-[#1A1817] text-white text-xs font-semibold rounded-md"
          >
            Add Member
          </button>
        </form>
      </section>
    </div>
  );
}
