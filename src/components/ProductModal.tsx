import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  computeItemUnitPricePaise,
  formatPaise,
  validateCustomizationSelections,
} from '../shared/pricing.ts';
import type { Product } from '../shared/types.ts';
import { DishImage } from './DishImage.tsx';

export function FoodTypeIndicator({ type }: { type: Product['foodType'] }) {
  if (type === 'unspecified') return null;
  const labels: Record<Product['foodType'], string> = {
    veg: 'Vegetarian',
    vegan: 'Vegan',
    egg: 'Contains Egg',
    non_veg: 'Non-Veg',
    unspecified: '',
  };
  const colorClass =
    type === 'veg' || type === 'vegan'
      ? 'border-[#15803D] text-[#15803D]'
      : type === 'egg'
        ? 'border-[#B45309] text-[#B45309]'
        : 'border-[#B91C1C] text-[#B91C1C]';

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#524B44]">
      <span
        className={`w-3.5 h-3.5 border rounded-[2px] inline-flex items-center justify-center shrink-0 ${colorClass}`}
        aria-hidden="true"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
      </span>
      <span>{labels[type]}</span>
    </span>
  );
}

export function ProductModal() {
  const { activeModalProduct, closeProductModal, addToCart, notify, setCartDrawerOpen } = useApp();

  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeModalProduct) return;
    const activeVariants = activeModalProduct.variants.filter((v) => v.isActive);
    setSelectedVariantId(activeVariants[0]?.id ?? null);

    // Preselect first option for required single-choice groups
    const defaults: number[] = [];
    for (const g of activeModalProduct.customizationGroups) {
      if (g.isRequired && g.minSelections >= 1) {
        const activeOpts = g.options.filter((o) => o.isActive);
        for (let i = 0; i < Math.min(g.minSelections, activeOpts.length); i++) {
          defaults.push(activeOpts[i].id);
        }
      }
    }
    setSelectedOptions(defaults);
    setQuantity(1);
    setItemNotes('');
    setValidationError(null);
  }, [activeModalProduct]);

  useEffect(() => {
    if (!activeModalProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProductModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModalProduct, closeProductModal]);

  const selectedVariant = useMemo(() => {
    if (!activeModalProduct) return null;
    return (
      activeModalProduct.variants.find((v) => v.id === selectedVariantId && v.isActive) ?? null
    );
  }, [activeModalProduct, selectedVariantId]);

  const resolvedOptionObjects = useMemo(() => {
    if (!activeModalProduct) return [];
    const all = activeModalProduct.customizationGroups.flatMap((g) => g.options);
    return all.filter((o) => o.isActive && selectedOptions.includes(o.id));
  }, [activeModalProduct, selectedOptions]);

  if (!activeModalProduct) return null;

  const activeVariants = activeModalProduct.variants.filter((v) => v.isActive);
  const unitPricePaise = computeItemUnitPricePaise({
    basePricePaise: activeModalProduct.basePricePaise,
    salePricePaise: activeModalProduct.salePricePaise,
    variant: selectedVariant,
    selectedOptions: resolvedOptionObjects,
  });
  const totalPricePaise = unitPricePaise * quantity;

  const toggleOption = (groupId: number, optionId: number, maxSelections: number) => {
    setValidationError(null);
    const group = activeModalProduct.customizationGroups.find((g) => g.id === groupId);
    if (!group) return;
    const groupOptionIds = new Set(group.options.map((o) => o.id));

    setSelectedOptions((prev) => {
      const isSelected = prev.includes(optionId);
      if (maxSelections === 1) {
        if (isSelected && !group.isRequired) {
          return prev.filter((id) => id !== optionId);
        }
        return [...prev.filter((id) => !groupOptionIds.has(id)), optionId];
      }
      if (isSelected) {
        return prev.filter((id) => id !== optionId);
      }
      const currentInGroup = prev.filter((id) => groupOptionIds.has(id));
      if (currentInGroup.length >= maxSelections) {
        setValidationError(`You can select up to ${maxSelections} options for "${group.name}".`);
        return prev;
      }
      return [...prev, optionId];
    });
  };

  const handleAddToCart = () => {
    if (!activeModalProduct.isAvailable) {
      setValidationError('This item is currently unavailable.');
      return;
    }

    const check = validateCustomizationSelections(
      activeModalProduct.customizationGroups,
      selectedOptions,
    );
    if (!check.valid) {
      setValidationError(check.errors[0]);
      return;
    }

    const sortedOptIds = [...selectedOptions].sort((a, b) => a - b);
    const trimmedNotes = itemNotes.trim();
    const cartKey = `${activeModalProduct.id}-${selectedVariant?.id ?? 'base'}-${sortedOptIds.join(',')}-${trimmedNotes}`;

    addToCart({
      cartKey,
      productId: activeModalProduct.id,
      productSlug: activeModalProduct.slug,
      productName: activeModalProduct.name,
      imageUrl: activeModalProduct.imageUrl,
      variantId: selectedVariant?.id ?? null,
      variantName: selectedVariant?.name ?? null,
      customizationOptionIds: sortedOptIds,
      customizationLabels: resolvedOptionObjects.map((o) => o.name),
      unitPricePaiseHint: unitPricePaise,
      quantity,
      itemNotes: trimmedNotes,
    });

    notify(`Added ${activeModalProduct.name} to your bag.`, 'success');
    closeProductModal();
    setCartDrawerOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={closeProductModal}
    >
      <div
        className="bg-[#FAF9F6] border border-[#E5E0D8] rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E0D8]">
          <div className="flex items-center gap-3 min-w-0">
            <h2
              id="product-modal-title"
              className="font-display text-xl font-semibold text-[#1A1817] truncate"
            >
              {activeModalProduct.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeProductModal}
            aria-label="Close dish customization"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-[#524B44] hover:bg-[#EFECE5] focus-visible:outline-2 focus-visible:outline-[#C2410C]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-5 items-start">
            <div className="sm:col-span-2">
              <DishImage
                src={activeModalProduct.imageUrl}
                alt={activeModalProduct.imageAlt || activeModalProduct.name}
                className="rounded-lg"
                aspectClass="aspect-[4/3]"
              />
            </div>
            <div className="sm:col-span-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B645D]">
                <FoodTypeIndicator type={activeModalProduct.foodType} />
                {activeModalProduct.preparationMinutes && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Approx. {activeModalProduct.preparationMinutes} mins</span>
                  </>
                )}
                {activeModalProduct.isSampleData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sample Dev Item</span>
                  </>
                )}
              </div>
              <p className="text-sm text-[#524B44] leading-relaxed">
                {activeModalProduct.description}
              </p>
              <div className="font-mono tabular-nums text-base font-semibold text-[#1A1817]">
                {formatPaise(unitPricePaise)}
                {activeModalProduct.salePricePaise !== null &&
                  activeModalProduct.salePricePaise < activeModalProduct.basePricePaise && (
                    <span className="ml-2 text-xs font-normal text-[#857D74] line-through">
                      {formatPaise(activeModalProduct.basePricePaise)}
                    </span>
                  )}
              </div>
            </div>
          </div>

          {/* Variants */}
          {activeVariants.length > 0 && (
            <fieldset className="space-y-3 pt-4 border-t border-[#E5E0D8]">
              <legend className="text-sm font-semibold text-[#1A1817]">
                Portion / Size <span className="font-normal text-[#6B645D]">· Required</span>
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeVariants.map((variant) => {
                  const checked = selectedVariantId === variant.id;
                  return (
                    <label
                      key={variant.id}
                      className={`flex items-center justify-between px-4 py-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#C2410C] bg-[#FFF7F3]'
                          : 'border-[#E5E0D8] bg-white hover:border-[#CFC7BC]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-sm font-medium text-[#1A1817]">
                        <input
                          type="radio"
                          name="variant"
                          checked={checked}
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
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* Customization Groups */}
          {activeModalProduct.customizationGroups.map((group) => {
            const activeOpts = group.options.filter((o) => o.isActive);
            if (activeOpts.length === 0) return null;
            return (
              <fieldset key={group.id} className="space-y-3 pt-4 border-t border-[#E5E0D8]">
                <legend className="text-sm font-semibold text-[#1A1817]">
                  {group.name}{' '}
                  <span className="font-normal text-[#6B645D]">
                    · {group.isRequired ? 'Required' : 'Optional'} (
                    {group.maxSelections === 1
                      ? 'Choose 1'
                      : `Up to ${group.maxSelections}`}
                    )
                  </span>
                </legend>
                <div className="space-y-2">
                  {activeOpts.map((opt) => {
                    const checked = selectedOptions.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#C2410C] bg-[#FFF7F3]'
                            : 'border-[#E5E0D8] bg-white hover:border-[#CFC7BC]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 text-sm text-[#1A1817]">
                          <input
                            type={group.maxSelections === 1 ? 'radio' : 'checkbox'}
                            name={`group-${group.id}`}
                            checked={checked}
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
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          {/* Special instructions */}
          <div className="pt-4 border-t border-[#E5E0D8]">
            <label
              htmlFor="item-notes-input"
              className="block text-sm font-medium text-[#1A1817] mb-1.5"
            >
              Kitchen Note <span className="font-normal text-[#6B645D]">(optional)</span>
            </label>
            <input
              id="item-notes-input"
              type="text"
              maxLength={200}
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="E.g. less onion, pack chutney separately"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8D2C8] rounded-lg focus:outline-none focus:border-[#C2410C]"
            />
          </div>

          {validationError && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 rounded-lg">
              {validationError}
            </p>
          )}
        </div>

        {/* Sticky Footer Action */}
        <div className="px-6 py-4 border-t border-[#E5E0D8] bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="inline-flex items-center border border-[#D8D2C8] rounded-lg self-start">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-10 h-10 inline-flex items-center justify-center text-[#1A1817] hover:bg-[#F2EFE9]"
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
              className="w-10 h-10 inline-flex items-center justify-center text-[#1A1817] hover:bg-[#F2EFE9]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!activeModalProduct.isAvailable}
            onClick={handleAddToCart}
            className="flex-1 sm:flex-initial px-6 py-3 min-h-[44px] bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-[#CFC7BC] disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            {activeModalProduct.isAvailable
              ? `Add to Bag · ${formatPaise(totalPricePaise)}`
              : 'Currently Unavailable'}
          </button>
        </div>
      </div>
    </div>
  );
}
