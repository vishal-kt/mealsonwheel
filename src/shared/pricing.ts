import type {
  Coupon,
  CustomizationGroup,
  CustomizationOption,
  DeliveryZone,
  FulfilmentType,
  ProductVariant,
} from './types.ts';

/**
 * Formats integer minor units (paise for INR) without floating-point inaccuracy.
 */
export function formatPaise(paise: number, currency = 'INR'): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const fraction = abs % 100;
  const formattedWhole = whole.toLocaleString('en-IN');
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  const fracStr = fraction === 0 ? '' : `.${String(fraction).padStart(2, '0')}`;
  return `${negative ? '-' : ''}${symbol}${formattedWhole}${fracStr}`;
}

export function getEffectiveProductPricePaise(
  basePricePaise: number,
  salePricePaise: number | null | undefined,
): number {
  if (
    typeof salePricePaise === 'number' &&
    Number.isInteger(salePricePaise) &&
    salePricePaise >= 0 &&
    salePricePaise < basePricePaise
  ) {
    return salePricePaise;
  }
  return Math.max(0, Math.round(basePricePaise));
}

export function computeItemUnitPricePaise(params: {
  basePricePaise: number;
  salePricePaise: number | null;
  variant: Pick<ProductVariant, 'priceDeltaPaise'> | null;
  selectedOptions: Array<Pick<CustomizationOption, 'priceDeltaPaise'>>;
}): number {
  const effectiveBase = getEffectiveProductPricePaise(
    params.basePricePaise,
    params.salePricePaise,
  );
  const variantDelta = params.variant ? Math.round(params.variant.priceDeltaPaise) : 0;
  const optionsDelta = params.selectedOptions.reduce(
    (sum, opt) => sum + Math.max(0, Math.round(opt.priceDeltaPaise)),
    0,
  );
  return Math.max(0, effectiveBase + variantDelta + optionsDelta);
}

export interface CustomizationValidationResult {
  valid: boolean;
  errors: string[];
  resolvedOptions: Array<{
    groupId: number;
    groupName: string;
    optionId: number;
    optionName: string;
    priceDeltaPaise: number;
  }>;
}

export function validateCustomizationSelections(
  groups: CustomizationGroup[],
  selectedOptionIds: number[],
): CustomizationValidationResult {
  const uniqueIds = Array.from(new Set(selectedOptionIds));
  const errors: string[] = [];
  const optionLookup = new Map<
    number,
    { group: CustomizationGroup; option: CustomizationOption }
  >();

  for (const group of groups) {
    for (const opt of group.options) {
      if (opt.isActive) {
        optionLookup.set(opt.id, { group, option: opt });
      }
    }
  }

  for (const id of uniqueIds) {
    if (!optionLookup.has(id)) {
      errors.push('One or more selected add-on options are no longer available.');
      break;
    }
  }

  const byGroup = new Map<number, number[]>();
  for (const id of uniqueIds) {
    const found = optionLookup.get(id);
    if (!found) continue;
    const list = byGroup.get(found.group.id) ?? [];
    list.push(id);
    byGroup.set(found.group.id, list);
  }

  const resolvedOptions: CustomizationValidationResult['resolvedOptions'] = [];

  for (const group of groups) {
    const chosenIds = byGroup.get(group.id) ?? [];
    const effectiveMin = group.isRequired
      ? Math.max(1, group.minSelections)
      : group.minSelections;

    if (chosenIds.length < effectiveMin) {
      errors.push(
        `Please select at least ${effectiveMin} option${effectiveMin === 1 ? '' : 's'} for "${group.name}".`,
      );
    }
    if (chosenIds.length > group.maxSelections) {
      errors.push(
        `You can select at most ${group.maxSelections} option${group.maxSelections === 1 ? '' : 's'} for "${group.name}".`,
      );
    }

    for (const id of chosenIds) {
      const found = optionLookup.get(id);
      if (found) {
        resolvedOptions.push({
          groupId: group.id,
          groupName: group.name,
          optionId: found.option.id,
          optionName: found.option.name,
          priceDeltaPaise: found.option.priceDeltaPaise,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    resolvedOptions,
  };
}

export interface CouponEvaluationResult {
  valid: boolean;
  discountPaise: number;
  error: string | null;
}

export function evaluateCoupon(params: {
  coupon: Coupon | null;
  subtotalPaise: number;
  now?: Date;
  customerUsageCount?: number;
}): CouponEvaluationResult {
  const { coupon, subtotalPaise, now = new Date(), customerUsageCount = 0 } = params;
  if (!coupon) {
    return { valid: false, discountPaise: 0, error: 'Coupon code not found.' };
  }
  if (!coupon.isActive) {
    return { valid: false, discountPaise: 0, error: 'This coupon is currently inactive.' };
  }
  if (coupon.startsAt) {
    const starts = new Date(coupon.startsAt);
    if (!Number.isNaN(starts.getTime()) && now < starts) {
      return { valid: false, discountPaise: 0, error: 'This coupon is not active yet.' };
    }
  }
  if (coupon.expiresAt) {
    const expires = new Date(coupon.expiresAt);
    if (!Number.isNaN(expires.getTime()) && now > expires) {
      return { valid: false, discountPaise: 0, error: 'This coupon has expired.' };
    }
  }
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    return {
      valid: false,
      discountPaise: 0,
      error: 'This coupon has reached its usage limit.',
    };
  }
  if (
    coupon.perCustomerLimit !== null &&
    customerUsageCount >= coupon.perCustomerLimit
  ) {
    return {
      valid: false,
      discountPaise: 0,
      error: 'You have already used this coupon the maximum number of times.',
    };
  }
  if (subtotalPaise < coupon.minimumSubtotalPaise) {
    return {
      valid: false,
      discountPaise: 0,
      error: `Minimum order of ${formatPaise(coupon.minimumSubtotalPaise)} required for ${coupon.code}.`,
    };
  }

  let discountPaise = 0;
  if (coupon.discountType === 'percentage') {
    const pct = Math.min(100, Math.max(0, coupon.discountValue));
    discountPaise = Math.round((subtotalPaise * pct) / 100);
    if (coupon.maximumDiscountPaise !== null) {
      discountPaise = Math.min(discountPaise, coupon.maximumDiscountPaise);
    }
  } else {
    discountPaise = Math.max(0, Math.round(coupon.discountValue));
  }

  discountPaise = Math.min(discountPaise, subtotalPaise);
  return { valid: true, discountPaise, error: null };
}

export interface OrderTotalsInput {
  lineTotalsPaise: number[];
  discountTotalPaise: number;
  fulfilmentType: FulfilmentType;
  deliveryZone: DeliveryZone | null;
  taxRateBps: number; // Basis points: 500 = 5.00%
}

export interface OrderTotalsResult {
  subtotalPaise: number;
  discountTotalPaise: number;
  deliveryFeePaise: number;
  taxTotalPaise: number;
  grandTotalPaise: number;
  minimumOrderShortfallPaise: number;
  freeDeliveryRemainingPaise: number | null;
}

/**
 * Pure integer-paise calculation of order totals.
 * Rounding rule: tax is computed on discounted merchandise subtotal using standard half-up integer rounding (Math.round).
 */
export function calculateOrderTotals(input: OrderTotalsInput): OrderTotalsResult {
  const subtotalPaise = input.lineTotalsPaise.reduce(
    (sum, line) => sum + Math.max(0, Math.round(line)),
    0,
  );
  const discountTotalPaise = Math.min(
    subtotalPaise,
    Math.max(0, Math.round(input.discountTotalPaise)),
  );
  const taxableSubtotal = Math.max(0, subtotalPaise - discountTotalPaise);

  let deliveryFeePaise = 0;
  let minimumOrderShortfallPaise = 0;
  let freeDeliveryRemainingPaise: number | null = null;

  if (input.fulfilmentType === 'delivery' && input.deliveryZone) {
    const zone = input.deliveryZone;
    if (subtotalPaise < zone.minimumOrderPaise) {
      minimumOrderShortfallPaise = zone.minimumOrderPaise - subtotalPaise;
    }
    if (
      zone.freeDeliveryThresholdPaise !== null &&
      subtotalPaise >= zone.freeDeliveryThresholdPaise
    ) {
      deliveryFeePaise = 0;
      freeDeliveryRemainingPaise = 0;
    } else {
      deliveryFeePaise = zone.deliveryFeePaise;
      if (zone.freeDeliveryThresholdPaise !== null) {
        freeDeliveryRemainingPaise = Math.max(
          0,
          zone.freeDeliveryThresholdPaise - subtotalPaise,
        );
      }
    }
  }

  const safeTaxBps = Math.max(0, Math.min(3000, Math.round(input.taxRateBps)));
  const taxTotalPaise =
    safeTaxBps > 0 ? Math.round((taxableSubtotal * safeTaxBps) / 10000) : 0;

  const grandTotalPaise = Math.max(
    0,
    taxableSubtotal + deliveryFeePaise + taxTotalPaise,
  );

  return {
    subtotalPaise,
    discountTotalPaise,
    deliveryFeePaise,
    taxTotalPaise,
    grandTotalPaise,
    minimumOrderShortfallPaise,
    freeDeliveryRemainingPaise,
  };
}
