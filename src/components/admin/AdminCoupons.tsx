import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatPaise } from '../../shared/pricing.ts';
import type { Coupon } from '../../shared/types.ts';

export function AdminCoupons() {
  const { apiFetch, notify, refreshBootstrap } = useApp();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [minSubtotalInr, setMinSubtotalInr] = useState('300');
  const [maxDiscountInr, setMaxDiscountInr] = useState('150');
  const [expiresAt, setExpiresAt] = useState('2028-12-31');
  const [usageLimit, setUsageLimit] = useState('100');

  const loadCoupons = useCallback(async () => {
    const res = await apiFetch('/api/admin/coupons');
    if (res.ok) {
      const data = await res.json();
      setCoupons(data.coupons ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({
        code,
        description,
        discountType,
        discountValue:
          discountType === 'percentage'
            ? Number(discountValue)
            : Math.round(Number(discountValue) * 100),
        minimumSubtotalPaise: Math.round((Number(minSubtotalInr) || 0) * 100),
        maximumDiscountPaise: maxDiscountInr
          ? Math.round(Number(maxDiscountInr) * 100)
          : null,
        expiresAt: expiresAt ? `${expiresAt}T23:59:59Z` : null,
        usageLimit: usageLimit ? Number(usageLimit) : null,
        isActive: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Could not create coupon.', 'error');
      return;
    }
    setCode('');
    setDescription('');
    notify('Coupon created.', 'success');
    await loadCoupons();
    await refreshBootstrap();
  };

  const toggleActive = async (coupon: Coupon) => {
    const res = await apiFetch(`/api/admin/coupons/${coupon.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !coupon.isActive }),
    });
    if (res.ok) {
      await loadCoupons();
      await refreshBootstrap();
    }
  };

  const deleteCoupon = async (id: number) => {
    const res = await apiFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
    if (res.ok) {
      notify('Coupon deleted.', 'info');
      await loadCoupons();
      await refreshBootstrap();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1A1817]">Promotions & Coupons</h2>
        <p className="text-xs text-[#6B645D]">
          All coupon validity dates, minimum orders, and usage caps are enforced server-side.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white border border-[#E5E0D8] rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div>
          <label htmlFor="cp-code" className="block text-xs font-medium text-[#524B44] mb-1">
            Code *
          </label>
          <input
            id="cp-code"
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="FESTIVE20"
            className="w-full px-3 py-2 text-xs font-mono uppercase border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-type" className="block text-xs font-medium text-[#524B44] mb-1">
            Type
          </label>
          <select
            id="cp-type"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'percentage' | 'fixed')}
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          >
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed Amount (INR)</option>
          </select>
        </div>
        <div>
          <label htmlFor="cp-val" className="block text-xs font-medium text-[#524B44] mb-1">
            {discountType === 'percentage' ? 'Percent Off *' : 'Flat INR Off *'}
          </label>
          <input
            id="cp-val"
            type="number"
            min="1"
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-min" className="block text-xs font-medium text-[#524B44] mb-1">
            Min Subtotal (INR)
          </label>
          <input
            id="cp-min"
            type="number"
            min="0"
            value={minSubtotalInr}
            onChange={(e) => setMinSubtotalInr(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-max" className="block text-xs font-medium text-[#524B44] mb-1">
            Max Discount (INR)
          </label>
          <input
            id="cp-max"
            type="number"
            min="0"
            value={maxDiscountInr}
            onChange={(e) => setMaxDiscountInr(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-exp" className="block text-xs font-medium text-[#524B44] mb-1">
            Expires On
          </label>
          <input
            id="cp-exp"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-lim" className="block text-xs font-medium text-[#524B44] mb-1">
            Usage Limit
          </label>
          <input
            id="cp-lim"
            type="number"
            min="1"
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div>
          <label htmlFor="cp-desc" className="block text-xs font-medium text-[#524B44] mb-1">
            Description
          </label>
          <input
            id="cp-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Shown on Offers page"
            className="w-full px-3 py-2 text-xs border border-[#D8D2C8] rounded-md"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 bg-[#C2410C] text-white text-xs font-semibold rounded-md"
          >
            Create Coupon
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E0D8] rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] text-[#6B645D] border-b border-[#E5E0D8]">
            <tr>
              <th className="py-2.5 px-4 font-medium">Code</th>
              <th className="py-2.5 px-4 font-medium">Discount</th>
              <th className="py-2.5 px-4 font-medium">Min Spend</th>
              <th className="py-2.5 px-4 font-medium">Uses</th>
              <th className="py-2.5 px-4 font-medium">Status</th>
              <th className="py-2.5 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE4]">
            {coupons.map((c) => (
              <tr key={c.id}>
                <td className="py-3 px-4 font-mono font-semibold text-[#1A1817]">{c.code}</td>
                <td className="py-3 px-4 font-mono">
                  {c.discountType === 'percentage'
                    ? `${c.discountValue}%`
                    : formatPaise(c.discountValue)}
                </td>
                <td className="py-3 px-4 font-mono">{formatPaise(c.minimumSubtotalPaise)}</td>
                <td className="py-3 px-4 font-mono tabular-nums">
                  {c.usageCount} / {c.usageLimit ?? '∞'}
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => toggleActive(c)}
                    className={`font-semibold underline ${
                      c.isActive ? 'text-[#15803D]' : 'text-[#6B645D]'
                    }`}
                  >
                    {c.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => deleteCoupon(c.id)}
                    aria-label={`Delete coupon ${c.code}`}
                    className="text-[#B91C1C] hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
