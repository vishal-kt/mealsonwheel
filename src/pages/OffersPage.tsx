import { useApp } from '../context/AppContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';

export function OffersPage() {
  const { activeCoupons, setAppliedCouponCode, notify } = useApp();
  const { navigate } = useRouter();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1A1817]">
          Active Offers & Promotions
        </h1>
        <p className="text-sm text-[#524B44]">
          All promotional codes are validated directly against live store rules at checkout.
        </p>
      </div>

      {activeCoupons.length === 0 ? (
        <div className="p-12 bg-white border border-[#E5E0D8] rounded-xl text-center text-sm text-[#524B44]">
          No active promo codes are currently running.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {activeCoupons.map((coupon) => (
            <article
              key={coupon.id}
              className="bg-white border border-[#E5E0D8] rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-mono text-xl font-semibold text-[#C2410C]">{coupon.code}</h2>
                  <span className="font-mono text-xs font-semibold text-[#1A1817]">
                    {coupon.discountType === 'percentage'
                      ? `${coupon.discountValue}% OFF`
                      : `${formatPaise(coupon.discountValue)} OFF`}
                  </span>
                </div>
                <p className="text-sm text-[#524B44] leading-relaxed">{coupon.description}</p>
                <p className="text-xs text-[#6B645D]">
                  Minimum order: {formatPaise(coupon.minimumSubtotalPaise)}
                  {coupon.maximumDiscountPaise !== null
                    ? ` · Max discount ${formatPaise(coupon.maximumDiscountPaise)}`
                    : ''}
                  {coupon.expiresAt
                    ? ` · Valid until ${new Date(coupon.expiresAt).toLocaleDateString()}`
                    : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAppliedCouponCode(coupon.code);
                  notify(`Promo code ${coupon.code} applied to your bag.`, 'success');
                  navigate('/cart');
                }}
                className="self-start px-4 py-2.5 bg-[#1A1817] hover:bg-[#C2410C] text-white text-xs font-semibold rounded-lg transition-colors"
              >
                Apply to Cart
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
