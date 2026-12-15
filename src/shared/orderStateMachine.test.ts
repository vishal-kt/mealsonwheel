import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionOrderStatus,
  getAllowedNextStatuses,
  requiresReasonForStatus,
} from './orderStateMachine';

test('delivery order transitions follow strict sequence and reject invalid jumps', () => {
  assert.equal(canTransitionOrderStatus('placed', 'confirmed', 'delivery'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'preparing', 'delivery'), true);
  assert.equal(canTransitionOrderStatus('preparing', 'out_for_delivery', 'delivery'), true);
  assert.equal(canTransitionOrderStatus('out_for_delivery', 'delivered', 'delivery'), true);

  // Invalid jumps or wrong fulfilment transitions
  assert.equal(canTransitionOrderStatus('placed', 'delivered', 'delivery'), false);
  assert.equal(canTransitionOrderStatus('preparing', 'ready_for_pickup', 'delivery'), false);
  assert.equal(canTransitionOrderStatus('delivered', 'cancelled', 'delivery'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'confirmed', 'delivery'), false);
});

test('pickup order transitions follow pickup lifecycle', () => {
  assert.equal(canTransitionOrderStatus('preparing', 'ready_for_pickup', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('ready_for_pickup', 'picked_up', 'pickup'), true);
  assert.equal(canTransitionOrderStatus('preparing', 'out_for_delivery', 'pickup'), false);
  assert.deepEqual(getAllowedNextStatuses('picked_up', 'pickup'), []);
});

test('cancellation and rejection require a reason', () => {
  assert.equal(requiresReasonForStatus('cancelled'), true);
  assert.equal(requiresReasonForStatus('rejected'), true);
  assert.equal(requiresReasonForStatus('confirmed'), false);
});
