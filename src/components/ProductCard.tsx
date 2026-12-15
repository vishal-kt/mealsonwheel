import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';
import { formatPaise, getEffectiveProductPricePaise } from '../shared/pricing.ts';
import type { Product } from '../shared/types.ts';
import { DishImage } from './DishImage.tsx';
import { FoodTypeIndicator } from './ProductModal.tsx';

export function ProductCard({ product }: { product: Product }) {
  const { openProductModal } = useApp();
  const displayPrice = getEffectiveProductPricePaise(
    product.basePricePaise,
    product.salePricePaise,
  );
  const hasDiscount =
    product.salePricePaise !== null && product.salePricePaise < product.basePricePaise;

  return (
    <article className="group flex flex-col bg-white border border-[#E5E0D8] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/menu/${product.slug}`}
        ariaLabel={`View details for ${product.name}`}
        className="block relative"
      >
        <DishImage
          src={product.imageUrl}
          alt={product.imageAlt || product.name}
          aspectClass="aspect-[4/3]"
        />
        {!product.isAvailable && (
          <div className="absolute inset-0 bg-[#1A1817]/55 flex items-center justify-center">
            <span className="text-xs font-semibold tracking-wide text-white bg-[#1A1817]/90 px-3 py-1.5 rounded">
              Currently Sold Out
            </span>
          </div>
        )}
      </Link>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B645D]">
            {product.categoryName && <span>{product.categoryName}</span>}
            {product.foodType !== 'unspecified' && (
              <>
                <span aria-hidden="true">·</span>
                <FoodTypeIndicator type={product.foodType} />
              </>
            )}
            {product.preparationMinutes && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.preparationMinutes} min</span>
              </>
            )}
          </div>

          <h3 className="font-display text-lg font-semibold text-[#1A1817] leading-snug">
            <Link
              to={`/menu/${product.slug}`}
              className="hover:text-[#C2410C] transition-colors focus-visible:outline-2 focus-visible:outline-[#C2410C]"
            >
              {product.name}
            </Link>
          </h3>

          <p className="text-sm text-[#524B44] line-clamp-2 leading-relaxed">
            {product.description}
          </p>
        </div>

        <div className="pt-3 border-t border-[#F0ECE4] flex items-center justify-between gap-3">
          <div className="font-mono tabular-nums">
            <span className="text-base font-semibold text-[#1A1817]">
              {formatPaise(displayPrice)}
            </span>
            {hasDiscount && (
              <span className="ml-2 text-xs text-[#857D74] line-through">
                {formatPaise(product.basePricePaise)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!product.isAvailable}
            onClick={() => openProductModal(product)}
            aria-label={
              product.isAvailable
                ? `Customize and add ${product.name}`
                : `${product.name} is unavailable`
            }
            className="px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 bg-[#1A1817] text-white hover:bg-[#C2410C] disabled:bg-[#E5E0D8] disabled:text-[#857D74] disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
          >
            {product.isAvailable
              ? product.variants.length > 0 || product.customizationGroups.length > 0
                ? 'Customize'
                : 'Add to Bag'
              : 'Sold Out'}
          </button>
        </div>
      </div>
    </article>
  );
}
