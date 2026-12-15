import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react';
import { DishImage } from '../components/DishImage.tsx';
import { FoodTypeIndicator } from '../components/ProductModal.tsx';
import { useApp } from '../context/AppContext.tsx';
import { Link } from '../context/RouterContext.tsx';
import {
  computeItemUnitPricePaise,
  formatPaise,
  validateCustomizationSelections,
} from '../shared/pricing.ts';
import type { Product } from '../shared/types.ts';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { addToCart, notify, setCartDrawerOpen } = useApp();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/menu/${encodeURIComponent(slug)}`);
        if (!res.ok) throw new Error('Dish not found.');
        const data = await res.json();
        if (!active) return;
        const p: Product = data.product;
        setProduct(p);

        const activeVars = p.variants.filter((v) => v.isActive);
        setSelectedVariantId(activeVars[0]?.id ?? null);
        const defaults: number[] = [];
        for (const g of p.customizationGroups) {
          if (g.isRequired && g.minSelections >= 1) {
            const opts = g.options.filter((o) => o.isActive);
            for (let i = 0; i < Math.min(g.minSelections, opts.length); i++) {
              defaults.push(opts[i].id);
            }
          }
        }
        setSelectedOptions(defaults);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dish.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  const selectedVariant = useMemo(() => {
    if (!product) return null;
    return product.variants.find((v) => v.id === selectedVariantId && v.isActive) ?? null;
  }, [product, selectedVariantId]);

  const resolvedOptions = useMemo(() => {
    if (!product) return [];
    return product.customizationGroups
      .flatMap((g) => g.options)
      .filter((o) => o.isActive && selectedOptions.includes(o.id));
  }, [product, selectedOptions]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-[460px] rounded-xl bg-[#EFECE5] animate-pulse" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#1A1817]">Dish not found</h1>
        <p className="text-sm text-[#524B44]">{error}</p>
        <Link
          to="/menu"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1A1817] text-white text-sm font-medium rounded-lg"
        >
          Back to Menu
        </Link>
      </div>
    );
  }

  const activeVariants = product.variants.filter((v) => v.isActive);
  const unitPrice = computeItemUnitPricePaise({
    basePricePaise: product.basePricePaise,
    salePricePaise: product.salePricePaise,
    variant: selectedVariant,
    selectedOptions: resolvedOptions,
  });

  const toggleOption = (groupId: number, optionId: number, maxSelections: number) => {
    setValidationError(null);
    const group = product.customizationGroups.find((g) => g.id === groupId);
    if (!group) return;
    const idsInGroup = new Set(group.options.map((o) => o.id));
    setSelectedOptions((prev) => {
      const has = prev.includes(optionId);
      if (maxSelections === 1) {
        if (has && !group.isRequired) return prev.filter((id) => id !== optionId);
        return [...prev.filter((id) => !idsInGroup.has(id)), optionId];
      }
      if (has) return prev.filter((id) => id !== optionId);
      const count = prev.filter((id) => idsInGroup.has(id)).length;
      if (count >= maxSelections) {
        setValidationError(`Select at most ${maxSelections} options for "${group.name}".`);
        return prev;
      }
      return [...prev, optionId];
    });
  };

  const handleAdd = () => {
    const check = validateCustomizationSelections(product.customizationGroups, selectedOptions);
    if (!check.valid) {
      setValidationError(check.errors[0]);
      return;
    }
    const sortedIds = [...selectedOptions].sort((a, b) => a - b);
    const notes = itemNotes.trim();
    addToCart({
      cartKey: `${product.id}-${selectedVariant?.id ?? 'base'}-${sortedIds.join(',')}-${notes}`,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      imageUrl: product.imageUrl,
      variantId: selectedVariant?.id ?? null,
      variantName: selectedVariant?.name ?? null,
      customizationOptionIds: sortedIds,
      customizationLabels: resolvedOptions.map((o) => o.name),
      unitPricePaiseHint: unitPrice,
      quantity,
      itemNotes: notes,
    });
    notify(`Added ${product.name} to your bag.`, 'success');
    setCartDrawerOpen(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <Link
        to="/menu"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#524B44] hover:text-[#1A1817]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Menu</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 lg:sticky lg:top-24">
          <DishImage
            src={product.imageUrl}
            alt={product.imageAlt || product.name}
            className="rounded-2xl border border-[#E5E0D8]"
            aspectClass="aspect-[4/3]"
            priority
          />
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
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
                  <span>Approx. {product.preparationMinutes} mins</span>
                </>
              )}
            </div>
            <h1 className="font-display text-3xl font-semibold text-[#1A1817]">
              {product.name}
            </h1>
            <p className="text-sm text-[#524B44] leading-relaxed">{product.description}</p>
            <div className="font-mono tabular-nums text-xl font-semibold text-[#1A1817]">
              {formatPaise(unitPrice)}
              {product.salePricePaise !== null && product.salePricePaise < product.basePricePaise && (
                <span className="ml-2 text-sm font-normal text-[#857D74] line-through">
                  {formatPaise(product.basePricePaise)}
                </span>
              )}
            </div>
          </div>

          {activeVariants.length > 0 && (
            <fieldset className="space-y-2.5 pt-4 border-t border-[#E5E0D8]">
              <legend className="text-sm font-semibold text-[#1A1817]">
                Portion / Size <span className="font-normal text-[#6B645D]">· Required</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeVariants.map((variant) => (
                  <label
                    key={variant.id}
                    className={`flex items-center justify-between px-4 py-3 rounded-lg border cursor-pointer ${
                      selectedVariantId === variant.id
                        ? 'border-[#C2410C] bg-[#FFF7F3]'
                        : 'border-[#E5E0D8] hover:border-[#CFC7BC]'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="radio"
                        name="pdp-variant"
                        checked={selectedVariantId === variant.id}
                        onChange={() => setSelectedVariantId(variant.id)}
                        className="accent-[#C2410C]"
                      />
                      <span>{variant.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-xs text-[#524B44]">
                      {variant.priceDeltaPaise > 0
                        ? `+${formatPaise(variant.priceDeltaPaise)}`
                        : 'Included'}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {product.customizationGroups.map((group) => (
            <fieldset key={group.id} className="space-y-2.5 pt-4 border-t border-[#E5E0D8]">
              <legend className="text-sm font-semibold text-[#1A1817]">
                {group.name}{' '}
                <span className="font-normal text-[#6B645D]">
                  · {group.isRequired ? 'Required' : 'Optional'} (
                  {group.maxSelections === 1 ? 'Choose 1' : `Up to ${group.maxSelections}`})
                </span>
              </legend>
              <div className="space-y-2">
                {group.options
                  .filter((o) => o.isActive)
                  .map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex items-center justify-between px-4 py-2.5 rounded-lg border cursor-pointer ${
                        selectedOptions.includes(opt.id)
                          ? 'border-[#C2410C] bg-[#FFF7F3]'
                          : 'border-[#E5E0D8] hover:border-[#CFC7BC]'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm">
                        <input
                          type={group.maxSelections === 1 ? 'radio' : 'checkbox'}
                          name={`pdp-group-${group.id}`}
                          checked={selectedOptions.includes(opt.id)}
                          onChange={() => toggleOption(group.id, opt.id, group.maxSelections)}
                          className="accent-[#C2410C]"
                        />
                        <span>{opt.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-xs text-[#524B44]">
                        {opt.priceDeltaPaise > 0
                          ? `+${formatPaise(opt.priceDeltaPaise)}`
                          : 'Included'}
                      </span>
                    </label>
                  ))}
              </div>
            </fieldset>
          ))}

          <div className="pt-4 border-t border-[#E5E0D8]">
            <label htmlFor="pdp-notes" className="block text-sm font-medium text-[#1A1817] mb-1.5">
              Special Instructions <span className="font-normal text-[#6B645D]">(optional)</span>
            </label>
            <input
              id="pdp-notes"
              type="text"
              maxLength={200}
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="Allergies, spice preferences, or packing notes"
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
            />
          </div>

          {validationError && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 rounded-lg">
              {validationError}
            </p>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="inline-flex items-center border border-[#D8D2C8] rounded-lg self-start">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-11 h-11 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-10 text-center font-mono tabular-nums text-sm font-semibold">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                aria-label="Increase quantity"
                className="w-11 h-11 inline-flex items-center justify-center hover:bg-[#F2EFE9]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!product.isAvailable}
              onClick={handleAdd}
              className="flex-1 py-3.5 px-6 min-h-[44px] bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-[#CFC7BC] text-white text-sm font-semibold rounded-lg transition-colors"
            >
              {product.isAvailable
                ? `Add to Bag · ${formatPaise(unitPrice * quantity)}`
                : 'Currently Unavailable'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
