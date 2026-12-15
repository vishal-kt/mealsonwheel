import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  computeItemUnitPricePaise,
  evaluateCoupon,
  formatPaise,
  validateCustomizationSelections,
} from './pricing';
import type { Coupon, CustomizationGroup, DeliveryZone } from './types';

test('formatPaise formats integer paise cleanly in INR', () => {
  assert.equal(formatPaise(0), '₹0');
  assert.equal(formatPaise(34900), '₹349');
  assert.equal(formatPaise(34950), '₹349.50');
  assert.equal(formatPaise(125005), '₹1,250.05');
});

test('computeItemUnitPricePaise applies sale price, variant delta, and customization deltas accurately', () => {
  const unit = computeItemUnitPricePaise({
    basePricePaise: 40000,
    salePricePaise: 35000,
    variant: { priceDeltaPaise: 8000 },
    selectedOptions: [{ priceDeltaPaise: 4500 }, { priceDeltaPaise: 2500 }],
  });
  assert.equal(unit, 50000);
});

test('validateCustomizationSelections enforces required minimums and maximum limits', () => {
  const groups: CustomizationGroup[] = [
    {
      id: 1,
      productId: 10,
      name: 'Spice Level',
      minSelections: 1,
      maxSelections: 1,
      isRequired: true,
      sortOrder: 0,
      options: [
        { id: 101, groupId: 1, name: 'Mild', priceDeltaPaise: 0, isActive: true, sortOrder: 0 },
        { id: 102, groupId: 1, name: 'Medium', priceDeltaPaise: 0, isActive: true, sortOrder: 1 },
      ],
    },
    {
      id: 2,
      productId: 10,
      name: 'Extras',
      minSelections: 0,
      maxSelections: 2,
      isRequired: false,
      sortOrder: 1,
      options: [
        { id: 201, groupId: 2, name: 'Extra Cheese', priceDeltaPaise: 4000, isActive: true, sortOrder: 0 },
        { id: 202, groupId: 2, name: 'Herb Aioli', priceDeltaPaise: 3000, isActive: true, sortOrder: 1 },
        { id: 203, groupId: 2, name: 'Pickled Jalapenos', priceDeltaPaise: 2500, isActive: true, sortOrder: 2 },
      ],
    },
  ];

  // Missing required group
  const missingReq = validateCustomizationSelections(groups, [201]);
  assert.equal(missingReq.valid, false);
  assert.match(missingReq.errors[0], /Spice Level/);

  // Exceeding max limit
  const tooMany = validateCustomizationSelections(groups, [101, 201, 202, 203]);
  assert.equal(tooMany.valid, false);
  assert.match(tooMany.errors[0], /at most 2/);

  // Valid selection
  const ok = validateCustomizationSelections(groups, [102, 201, 202]);
  assert.equal(ok.valid, true);
  assert.equal(ok.resolvedOptions.length, 3);
});

test('evaluateCoupon enforces active, date range, limits, minimum spend, and percentage cap', () => {
  const activeCoupon: Coupon = {
    id: 1,
    code: 'WELCOME15',
    description: '15% off up to ₹150',
    discountType: 'percentage',
    discountValue: 15,
    minimumSubtotalPaise: 40000,
    maximumDiscountPaise: 15000,
    startsAt: '2025-01-01T00:00:00Z',
    expiresAt: '2030-01-01T00:00:00Z',
    usageLimit: 100,
    usageCount: 10,
    perCustomerLimit: 1,
    isActive: true,
  };

  // Below minimum
  const belowMin = evaluateCoupon({
    coupon: activeCoupon,
    subtotalPaise: 30000,
    now: new Date('2026-06-01T00:00:00Z'),
  });
  assert.equal(belowMin.valid, false);

  // Valid percentage with cap
  const capped = evaluateCoupon({
    coupon: activeCoupon,
    subtotalPaise: 200000,
    now: new Date('2026-06-01T00:00:00Z'),
  });
  assert.equal(capped.valid, true);
  assert.equal(capped.discountPaise, 15000);

  // Per-customer limit hit
  const repeat = evaluateCoupon({
    coupon: activeCoupon,
    subtotalPaise: 50000,
    now: new Date('2026-06-01T00:00:00Z'),
    customerUsageCount: 1,
  });
  assert.equal(repeat.valid, false);

  // Expired
  const expired = evaluateCoupon({
    coupon: { ...activeCoupon, expiresAt: '2025-12-31T00:00:00Z' },
    subtotalPaise: 50000,
    now: new Date('2026-06-01T00:00:00Z'),
  });
  assert.equal(expired.valid, false);
});

test('calculateOrderTotals computes free delivery, minimum order shortfall, and tax in integer paise', () => {
  const zone: DeliveryZone = {
    id: 1,
    name: 'Central Zone',
    postalCodes: ['560001'],
    deliveryFeePaise: 4900,
    minimumOrderPaise: 25000,
    freeDeliveryThresholdPaise: 70000,
    estimatedMinutes: 35,
    isActive: true,
  };

  const standard = calculateOrderTotals({
    lineTotalsPaise: [30000, 20000],
    discountTotalPaise: 5000,
    fulfilmentType: 'delivery',
    deliveryZone: zone,
    taxRateBps: 500, // 5%
  });
  assert.equal(standard.subtotalPaise, 50000);
  assert.equal(standard.discountTotalPaise, 5000);
  assert.equal(standard.deliveryFeePaise, 4900);
  assert.equal(standard.taxTotalPaise, 2250); // 5% of 45000
  assert.equal(standard.grandTotalPaise, 52150);
  assert.equal(standard.freeDeliveryRemainingPaise, 20000);
  assert.equal(standard.minimumOrderShortfallPaise, 0);

  const freeDelivery = calculateOrderTotals({
    lineTotalsPaise: [80000],
    discountTotalPaise: 0,
    fulfilmentType: 'delivery',
    deliveryZone: zone,
    taxRateBps: 0,
  });
  assert.equal(freeDelivery.deliveryFeePaise, 0);
  assert.equal(freeDelivery.grandTotalPaise, 80000);

  const pickup = calculateOrderTotals({
    lineTotalsPaise: [15000],
    discountTotalPaise: 0,
    fulfilmentType: 'pickup',
    deliveryZone: zone,
    taxRateBps: 500,
  });
  assert.equal(pickup.deliveryFeePaise, 0);
  assert.equal(pickup.minimumOrderShortfallPaise, 0);
  assert.equal(pickup.grandTotalPaise, 15750);
});
