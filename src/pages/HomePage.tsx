import { ArrowRight } from 'lucide-react';
import { DishImage } from '../components/DishImage.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';
import { formatPaise } from '../shared/pricing.ts';

export function HomePage() {
  const {
    settings,
    categories,
    featuredProducts,
    activeCoupons,
    deliveryZones,
    bootstrapLoading,
    bootstrapError,
    refreshBootstrap,
  } = useApp();

  if (bootstrapLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-12">
        <div className="h-[420px] rounded-2xl bg-[#EFECE5] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-xl bg-[#EFECE5] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (bootstrapError) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#1A1817]">
          Unable to load the kitchen storefront
        </h1>
        <p className="text-sm text-[#524B44]">{bootstrapError}</p>
        <button
          type="button"
          onClick={refreshBootstrap}
          className="px-5 py-2.5 bg-[#1A1817] text-white text-sm font-medium rounded-lg"
        >
          Try Again
        </button>
      </div>
    );
  }

  const lowestMinOrder =
    deliveryZones.length > 0
      ? Math.min(...deliveryZones.map((z) => z.minimumOrderPaise))
      : null;

  return (
    <div>
      {/* Operational Notice (only if configured) */}
      {settings?.operationalNotice && (
        <div className="bg-[#F2EFE9] border-b border-[#E5E0D8] py-2.5 px-4 text-center text-xs text-[#524B44]">
          {settings.operationalNotice}
        </div>
      )}

      <div className="space-y-20 pb-20">
      {/* Section 1: Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wider text-[#C2410C]">
              {settings?.isOpen
                ? 'Kitchen Open · Delivery & Pickup'
                : settings?.allowPreorders
                  ? 'Preorders Open'
                  : 'Kitchen Currently Closed'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1A1817] leading-[1.1] text-balance">
              Freshly prepared meals, customized to your table.
            </h1>
            <p className="text-base text-[#524B44] leading-relaxed max-w-lg">
              {settings?.tagline ||
                'Small-batch kitchen dishes prepared fresh to order with transparent customization and live kitchen status updates.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 px-6 py-3.5 min-h-[44px] bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Order Now</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/menu"
                className="inline-flex items-center px-6 py-3.5 min-h-[44px] border border-[#1A1817] text-[#1A1817] hover:bg-[#F2EFE9] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Explore Menu
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[300px] sm:min-h-[420px] rounded-2xl overflow-hidden border border-[#E5E0D8]">
              <img
                src="/src/assets/images/hero_meals_feast_1797328754152.jpg"
                alt="Freshly prepared artisanal flatbreads, slow-cooked curry, herb chutneys, and grilled skewers"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width Operational Facts Strip below the Hero split */}
        <div className="mt-10 pt-8 border-t border-[#E5E0D8] grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-[#6B645D]">Fulfilment</p>
            <p className="text-sm font-semibold text-[#1A1817] mt-1">
              {[
                settings?.deliveryEnabled ? 'Local Delivery' : null,
                settings?.pickupEnabled ? 'Kitchen Pickup' : null,
              ]
                .filter(Boolean)
                .join(' & ') || 'Configure in Admin'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B645D]">Prep Estimate</p>
            <p className="text-sm font-semibold text-[#1A1817] mt-1 tabular-nums">
              Approx. {settings?.defaultPrepMinutes ?? 25} mins
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B645D]">Delivery Zones</p>
            <p className="text-sm font-semibold text-[#1A1817] mt-1 tabular-nums">
              {deliveryZones.length} active zone{deliveryZones.length === 1 ? '' : 's'}
              {lowestMinOrder !== null ? ` · Min ${formatPaise(lowestMinOrder)}` : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B645D]">Active Offers</p>
            <p className="text-sm font-semibold text-[#1A1817] mt-1">
              {activeCoupons.length > 0 ? (
                <Link to="/offers" className="text-[#C2410C] hover:underline">
                  {activeCoupons.length} live promo code{activeCoupons.length === 1 ? '' : 's'}
                </Link>
              ) : (
                'Check Offers page'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Dynamic Categories */}
      {categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1817]">
                Browse by Category
              </h2>
              <p className="text-sm text-[#524B44]">
                Live categories managed directly from the kitchen catalog.
              </p>
            </div>
            <Link
              to="/menu"
              className="text-sm font-semibold text-[#C2410C] hover:underline whitespace-nowrap shrink-0"
            >
              View full menu
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/menu?category=${encodeURIComponent(cat.slug)}`}
                className="group block bg-white border border-[#E5E0D8] rounded-xl overflow-hidden hover:border-[#CFC7BC] transition-colors"
              >
                <DishImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-4 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-[#1A1817] group-hover:text-[#C2410C] transition-colors">
                      {cat.name}
                    </h3>
                    {cat.productCount !== undefined && (
                      <span className="font-mono tabular-nums text-xs text-[#6B645D]">
                        {cat.productCount}
                      </span>
                    )}
                  </div>
                  {cat.description && (
                    <p className="text-xs text-[#6B645D] line-clamp-2">{cat.description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Section 3: Featured Dishes from Database */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1817]">
              Featured from the Kitchen
            </h2>
            <p className="text-sm text-[#524B44]">
              Select any dish to choose portions, spice levels, and fresh accompaniments.
            </p>
          </div>
          <Link
            to="/menu"
            className="text-sm font-semibold text-[#C2410C] hover:underline whitespace-nowrap shrink-0"
          >
            See all dishes
          </Link>
        </div>

        {featuredProducts.length === 0 ? (
          <div className="border border-[#E5E0D8] rounded-xl p-10 text-center text-sm text-[#524B44]">
            No featured dishes configured yet. Add or feature items in the Admin Catalog.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Section 4: How Ordering Works & Active Offers */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border-t border-[#E5E0D8] pt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1817]">
              How Ordering Works
            </h2>
            <ol className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <li className="space-y-2">
                <span className="font-mono text-xs font-semibold text-[#C2410C]">01.</span>
                <h3 className="text-base font-semibold text-[#1A1817]">Customize Your Meal</h3>
                <p className="text-sm text-[#524B44] leading-relaxed">
                  Pick portion sizes, required spice or dip options, and optional add-ons with transparent pricing.
                </p>
              </li>
              <li className="space-y-2">
                <span className="font-mono text-xs font-semibold text-[#C2410C]">02.</span>
                <h3 className="text-base font-semibold text-[#1A1817]">Verified Checkout</h3>
                <p className="text-sm text-[#524B44] leading-relaxed">
                  Check delivery PIN serviceability or pickup, apply eligible promo codes, and complete checkout securely.
                </p>
              </li>
              <li className="space-y-2">
                <span className="font-mono text-xs font-semibold text-[#C2410C]">03.</span>
                <h3 className="text-base font-semibold text-[#1A1817]">Real Kitchen Tracking</h3>
                <p className="text-sm text-[#524B44] leading-relaxed">
                  Follow actual status updates recorded by the kitchen from confirmation through preparation and fulfilment.
                </p>
              </li>
            </ol>
          </div>

          <div className="lg:col-span-5 bg-[#F2EFE9] border border-[#E5E0D8] rounded-xl p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#1A1817]">
              Active Promotions
            </h3>
            {activeCoupons.length === 0 ? (
              <p className="text-sm text-[#524B44]">
                No promotional codes are active right now. Check back soon.
              </p>
            ) : (
              <ul className="divide-y divide-[#DFD8CC]">
                {activeCoupons.slice(0, 3).map((coupon) => (
                  <li key={coupon.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <p className="font-mono text-sm font-semibold text-[#1A1817]">
                        {coupon.code}
                      </p>
                      <p className="text-xs text-[#524B44]">{coupon.description}</p>
                    </div>
                    <Link
                      to="/offers"
                      className="text-xs font-semibold text-[#C2410C] hover:underline whitespace-nowrap shrink-0"
                    >
                      Details
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
