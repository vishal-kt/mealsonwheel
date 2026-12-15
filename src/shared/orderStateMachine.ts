import type { FulfilmentType, OrderStatus } from './types.ts';

const DELIVERY_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered'],
  ready_for_pickup: [],
  delivered: [],
  picked_up: [],
  cancelled: [],
  rejected: [],
};

const PICKUP_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['picked_up'],
  out_for_delivery: [],
  delivered: [],
  picked_up: [],
  cancelled: [],
  rejected: [],
};

export function getAllowedNextStatuses(
  currentStatus: OrderStatus,
  fulfilmentType: FulfilmentType,
): OrderStatus[] {
  const table =
    fulfilmentType === 'delivery' ? DELIVERY_TRANSITIONS : PICKUP_TRANSITIONS;
  return table[currentStatus] ?? [];
}

export function canTransitionOrderStatus(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
  fulfilmentType: FulfilmentType,
): boolean {
  if (fromStatus === toStatus) return false;
  return getAllowedNextStatuses(fromStatus, fulfilmentType).includes(toStatus);
}

export function requiresReasonForStatus(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'rejected';
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Order Placed',
  confirmed: 'Confirmed by Kitchen',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready for Pickup',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  picked_up: 'Picked Up',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

export function getProgressSteps(fulfilmentType: FulfilmentType): OrderStatus[] {
  if (fulfilmentType === 'pickup') {
    return ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'picked_up'];
  }
  return ['placed', 'confirmed', 'preparing', 'out_for_delivery', 'delivered'];
}
