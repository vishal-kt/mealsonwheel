import type { DatabaseSync } from 'node:sqlite';
import {
  calculateOrderTotals,
  computeItemUnitPricePaise,
  evaluateCoupon,
  validateCustomizationSelections,
} from '../shared/pricing.ts';
import type {
  CartQuoteResponse,
  DeliveryZone,
  FulfilmentType,
  Product,
  QuotedCartLine,
} from '../shared/types.ts';
import {
  getSettings,
  hydrateProducts,
  mapCoupon,
  mapDeliveryZone,
} from './db.ts';

export interface ServerQuoteRequestItem {
  cartKey?: string;
  productId: number;
  variantId?: number | null;
  customizationOptionIds?: number[];
  quantity: number;
  itemNotes?: string;
}

export interface ServerQuoteResult {
  quote: CartQuoteResponse;
  resolvedCouponId: number | null;
  resolvedLines: Array<{
    productId: number;
    productName: string;
    variantSnapshot: { id: number; name: string; priceDeltaPaise: number } | null;
    customizationsSnapshot: Array<{
      groupName: string;
      optionName: string;
      priceDeltaPaise: number;
    }>;
    unitPricePaise: number;
    quantity: number;
    lineTotalPaise: number;
    itemNotes: string;
  }>;
}

export function buildServerCartQuote(
  db: DatabaseSync,
  params: {
    items: ServerQuoteRequestItem[];
    fulfilmentType: FulfilmentType;
    postalCode?: string;
    couponCode?: string;
    customerKey?: string;
  },
): ServerQuoteResult {
  const settings = getSettings(db);
  const errors: string[] = [];

  if (!Array.isArray(params.items) || params.items.length === 0) {
    errors.push('Your cart is empty.');
  }

  if (!settings.isOpen && !settings.allowPreorders) {
    errors.push('The kitchen is currently closed and not accepting new orders.');
  }

  if (params.fulfilmentType === 'delivery' && !settings.deliveryEnabled) {
    errors.push('Delivery is currently disabled. Please choose pickup.');
  }
  if (params.fulfilmentType === 'pickup' && !settings.pickupEnabled) {
    errors.push('Pickup is currently disabled. Please choose delivery.');
  }

  const productIds = Array.from(
    new Set(
      (params.items ?? [])
        .map((i) => Number(i.productId))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );

  const productMap = new Map<number, Product>();
  if (productIds.length > 0) {
    const placeholders = productIds.map(() => '?').join(',');
    const rows = db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.id IN (${placeholders})`,
      )
      .all(...productIds) as Array<Record<string, unknown>>;
    for (const prod of hydrateProducts(db, rows)) {
      productMap.set(prod.id, prod);
    }
  }

  const quotedLines: QuotedCartLine[] = [];
  const resolvedLines: ServerQuoteResult['resolvedLines'] = [];

  for (let idx = 0; idx < (params.items ?? []).length; idx++) {
    const item = params.items[idx];
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      errors.push('Item quantity must be between 1 and 50.');
      continue;
    }

    const product = productMap.get(Number(item.productId));
    if (!product || product.archivedAt) {
      errors.push('One of the items in your cart is no longer on the menu.');
      continue;
    }
    if (!product.isAvailable) {
      errors.push(`"${product.name}" is currently unavailable and cannot be ordered.`);
      continue;
    }

    const activeVariants = product.variants.filter((v) => v.isActive);
    let selectedVariant: Product['variants'][number] | null = null;
    if (activeVariants.length > 0) {
      if (item.variantId !== null && item.variantId !== undefined) {
        selectedVariant =
          activeVariants.find((v) => v.id === Number(item.variantId)) ?? null;
        if (!selectedVariant) {
          errors.push(
            `The selected portion/size for "${product.name}" is no longer available.`,
          );
          continue;
        }
      } else {
        selectedVariant = activeVariants[0];
      }
    }

    const optionIds = Array.isArray(item.customizationOptionIds)
      ? item.customizationOptionIds.map(Number).filter(Number.isInteger)
      : [];
    const customCheck = validateCustomizationSelections(
      product.customizationGroups,
      optionIds,
    );
    if (!customCheck.valid) {
      for (const err of customCheck.errors) {
        errors.push(`${product.name}: ${err}`);
      }
      continue;
    }

    const unitPricePaise = computeItemUnitPricePaise({
      basePricePaise: product.basePricePaise,
      salePricePaise: product.salePricePaise,
      variant: selectedVariant,
      selectedOptions: customCheck.resolvedOptions,
    });
    const lineTotalPaise = unitPricePaise * quantity;
    const itemNotes = String(item.itemNotes ?? '').trim().slice(0, 200);

    const customizationsSnapshot = customCheck.resolvedOptions.map((o) => ({
      groupName: o.groupName,
      optionName: o.optionName,
      priceDeltaPaise: o.priceDeltaPaise,
    }));

    quotedLines.push({
      cartKey: item.cartKey || `line-${idx}`,
      productId: product.id,
      productName: product.name,
      variantName: selectedVariant ? selectedVariant.name : null,
      customizations: customizationsSnapshot,
      unitPricePaise,
      quantity,
      lineTotalPaise,
      itemNotes,
    });

    resolvedLines.push({
      productId: product.id,
      productName: product.name,
      variantSnapshot: selectedVariant
        ? {
            id: selectedVariant.id,
            name: selectedVariant.name,
            priceDeltaPaise: selectedVariant.priceDeltaPaise,
          }
        : null,
      customizationsSnapshot,
      unitPricePaise,
      quantity,
      lineTotalPaise,
      itemNotes,
    });
  }

  // Match delivery zone by postal code if delivery
  let matchedZone: DeliveryZone | null = null;
  const normalizedPin = (params.postalCode ?? '').trim();
  if (params.fulfilmentType === 'delivery' && normalizedPin) {
    const zoneRows = db
      .prepare('SELECT * FROM delivery_zones WHERE is_active = 1 ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    for (const row of zoneRows) {
      const z = mapDeliveryZone(row);
      if (z.postalCodes.includes(normalizedPin)) {
        matchedZone = z;
        break;
      }
    }
    if (!matchedZone) {
      errors.push(
        `Sorry, we do not currently deliver to PIN code ${normalizedPin}. Try pickup or another serviceable area.`,
      );
    }
  }

  const rawSubtotal = quotedLines.reduce((acc, l) => acc + l.lineTotalPaise, 0);

  // Coupon validation
  let appliedCoupon: CartQuoteResponse['appliedCoupon'] = null;
  let couponError: string | null = null;
  let resolvedCouponId: number | null = null;
  let discountPaise = 0;

  const trimmedCoupon = (params.couponCode ?? '').trim().toUpperCase();
  if (trimmedCoupon) {
    const couponRow = db
      .prepare('SELECT * FROM coupons WHERE UPPER(code) = ?')
      .get(trimmedCoupon) as Record<string, unknown> | undefined;
    const coupon = couponRow ? mapCoupon(couponRow) : null;

    let customerUsageCount = 0;
    if (coupon && params.customerKey) {
      const usageRow = db
        .prepare(
          'SELECT COUNT(*) as cnt FROM coupon_redemptions WHERE coupon_id = ? AND customer_key = ?',
        )
        .get(coupon.id, params.customerKey) as { cnt: number };
      customerUsageCount = usageRow.cnt;
    }

    const evalRes = evaluateCoupon({
      coupon,
      subtotalPaise: rawSubtotal,
      customerUsageCount,
    });

    if (evalRes.valid && coupon) {
      discountPaise = evalRes.discountPaise;
      resolvedCouponId = coupon.id;
      appliedCoupon = {
        code: coupon.code,
        description: coupon.description,
        discountPaise,
      };
    } else {
      couponError = evalRes.error;
    }
  }

  const totals = calculateOrderTotals({
    lineTotalsPaise: quotedLines.map((l) => l.lineTotalPaise),
    discountTotalPaise: discountPaise,
    fulfilmentType: params.fulfilmentType,
    deliveryZone: matchedZone,
    taxRateBps: settings.taxRateBps,
  });

  if (
    params.fulfilmentType === 'delivery' &&
    matchedZone &&
    totals.minimumOrderShortfallPaise > 0
  ) {
    errors.push(
      `Minimum order for ${matchedZone.name} is ₹${(matchedZone.minimumOrderPaise / 100).toFixed(0)}. Add ₹${(totals.minimumOrderShortfallPaise / 100).toFixed(0)} more to continue.`,
    );
  }

  return {
    quote: {
      valid: errors.length === 0 && quotedLines.length > 0,
      errors,
      lines: quotedLines,
      subtotalPaise: totals.subtotalPaise,
      discountTotalPaise: totals.discountTotalPaise,
      deliveryFeePaise: totals.deliveryFeePaise,
      taxTotalPaise: totals.taxTotalPaise,
      grandTotalPaise: totals.grandTotalPaise,
      appliedCoupon,
      couponError,
      matchedZone,
      minimumOrderShortfallPaise: totals.minimumOrderShortfallPaise,
      freeDeliveryRemainingPaise: totals.freeDeliveryRemainingPaise,
      currency: settings.currency,
    },
    resolvedCouponId,
    resolvedLines,
  };
}
