export type UserRole = 'customer' | 'staff' | 'admin';

export type FoodType = 'veg' | 'non_veg' | 'vegan' | 'egg' | 'unspecified';

export type FulfilmentType = 'delivery' | 'pickup';

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'delivered'
  | 'picked_up'
  | 'cancelled'
  | 'rejected';

export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'cod_pending';

export type PaymentMethod = 'razorpay' | 'demo_online' | 'cod';

export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  phone: string;
  role: UserRole;
  createdAt?: string;
}

export interface CustomerAddress {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  area: string;
  city: string;
  state: string;
  postalCode: string;
  landmark: string;
  isDefault: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
  productCount?: number;
}

export interface ProductVariant {
  id: number;
  productId: number;
  name: string;
  priceDeltaPaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface CustomizationOption {
  id: number;
  groupId: number;
  name: string;
  priceDeltaPaise: number;
  isActive: boolean;
  sortOrder: number;
}

export interface CustomizationGroup {
  id: number;
  productId: number;
  name: string;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  sortOrder: number;
  options: CustomizationOption[];
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  name: string;
  slug: string;
  description: string;
  basePricePaise: number;
  salePricePaise: number | null;
  foodType: FoodType;
  isAvailable: boolean;
  isFeatured: boolean;
  isBestseller: boolean;
  preparationMinutes: number | null;
  imageUrl: string;
  imageAlt: string;
  isSampleData: boolean;
  archivedAt: string | null;
  variants: ProductVariant[];
  customizationGroups: CustomizationGroup[];
}

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number; // percentage integer (1-100) or paise for fixed
  minimumSubtotalPaise: number;
  maximumDiscountPaise: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
}

export interface DeliveryZone {
  id: number;
  name: string;
  postalCodes: string[];
  deliveryFeePaise: number;
  minimumOrderPaise: number;
  freeDeliveryThresholdPaise: number | null;
  estimatedMinutes: number;
  isActive: boolean;
}

export interface RestaurantSettings {
  brandName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  email: string;
  addressText: string;
  openingHoursText: string;
  isOpen: boolean;
  allowPreorders: boolean;
  allowGuestCheckout: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  codEnabled: boolean;
  taxRateBps: number;
  currency: string;
  defaultPrepMinutes: number;
  operationalNotice: string;
  aboutCopy: string;
  privacyPolicy: string;
  termsPolicy: string;
  refundPolicy: string;
}

export interface CartItemInput {
  cartKey: string;
  productId: number;
  productSlug: string;
  productName: string;
  imageUrl: string;
  variantId: number | null;
  variantName: string | null;
  customizationOptionIds: number[];
  customizationLabels: string[];
  unitPricePaiseHint: number; // UI display hint only; server always recalculates
  quantity: number;
  itemNotes: string;
}

export interface QuotedCartLine {
  cartKey: string;
  productId: number;
  productName: string;
  variantName: string | null;
  customizations: Array<{ groupName: string; optionName: string; priceDeltaPaise: number }>;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  itemNotes: string;
}

export interface CartQuoteResponse {
  valid: boolean;
  errors: string[];
  lines: QuotedCartLine[];
  subtotalPaise: number;
  discountTotalPaise: number;
  deliveryFeePaise: number;
  taxTotalPaise: number;
  grandTotalPaise: number;
  appliedCoupon: { code: string; description: string; discountPaise: number } | null;
  couponError: string | null;
  matchedZone: DeliveryZone | null;
  minimumOrderShortfallPaise: number;
  freeDeliveryRemainingPaise: number | null;
  currency: string;
}

export interface DeliveryAddressInput {
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  area?: string;
  city: string;
  state?: string;
  postalCode: string;
  landmark?: string;
}

export interface OrderItemRecord {
  id: number;
  productId: number | null;
  productNameSnapshot: string;
  variantSnapshot: { id: number; name: string; priceDeltaPaise: number } | null;
  customizationsSnapshot: Array<{ groupName: string; optionName: string; priceDeltaPaise: number }>;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  itemNotes: string;
}

export interface OrderStatusEventRecord {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  changedByLabel: string;
  note: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  provider: 'razorpay' | 'demo' | 'cod';
  providerOrderId: string;
  providerPaymentId: string | null;
  amountPaise: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  isDemo: boolean;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderReference: string;
  userId: number | null;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  fulfilmentType: FulfilmentType;
  deliveryAddress: DeliveryAddressInput | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  currency: string;
  subtotalPaise: number;
  discountTotalPaise: number;
  deliveryFeePaise: number;
  taxTotalPaise: number;
  grandTotalPaise: number;
  couponCodeSnapshot: string | null;
  customerNotes: string;
  cancellationReason: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemRecord[];
  events: OrderStatusEventRecord[];
  payments: PaymentRecord[];
}
