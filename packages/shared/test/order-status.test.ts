import { describe, expect, it } from 'vitest';

import {
  CUSTOMER_CANCEL_WINDOW_MS,
  ORDER_STATUSES,
  canCustomerCancel,
  canTransition,
  isOrderStatus,
  isTerminal,
  nextStatuses,
  statusLabel,
} from '../src/order-status';

describe('order state machine', () => {
  it('allows the happy path for a merchant', () => {
    expect(canTransition('pending', 'confirmed', 'merchant')).toBe(true);
    expect(canTransition('confirmed', 'preparing', 'merchant')).toBe(true);
    expect(canTransition('preparing', 'out_for_delivery', 'merchant')).toBe(true);
    expect(canTransition('out_for_delivery', 'delivered', 'merchant')).toBe(true);
  });

  it('blocks skipping and backwards moves', () => {
    expect(canTransition('pending', 'preparing', 'merchant')).toBe(false);
    expect(canTransition('delivered', 'cancelled', 'admin')).toBe(false);
    expect(canTransition('cancelled', 'confirmed', 'admin')).toBe(false);
  });

  it('does not let a customer move an order forward', () => {
    expect(canTransition('pending', 'confirmed', 'customer')).toBe(false);
    expect(canTransition('preparing', 'out_for_delivery', 'customer')).toBe(false);
  });

  it('lets only an admin cancel after dispatch', () => {
    expect(canTransition('out_for_delivery', 'cancelled', 'merchant')).toBe(false);
    expect(canTransition('out_for_delivery', 'cancelled', 'admin')).toBe(true);
  });

  it('marks terminal states', () => {
    expect(isTerminal('delivered')).toBe(true);
    expect(isTerminal('cancelled')).toBe(true);
    expect(isTerminal('rejected')).toBe(true);
    expect(isTerminal('preparing')).toBe(false);
  });

  it('lists next statuses per actor', () => {
    expect(nextStatuses('pending', 'merchant')).toEqual(['confirmed', 'rejected', 'cancelled']);
    expect(nextStatuses('pending', 'customer')).toEqual(['cancelled']);
    expect(nextStatuses('delivered', 'admin')).toEqual([]);
  });

  it('recognises valid status strings only', () => {
    expect(isOrderStatus('preparing')).toBe(true);
    expect(isOrderStatus('shipped')).toBe(false);
  });

  it('labels every status in Arabic', () => {
    for (const status of ORDER_STATUSES) {
      const label = statusLabel(status);
      expect(label.length).toBeGreaterThan(3);
      expect(label).not.toContain('order.status.');
    }
  });
});

describe('customer cancellation window (OD-11)', () => {
  const placedAt = new Date('2026-12-20T10:00:00Z');

  it('allows cancelling inside the window while pending or confirmed', () => {
    const inside = new Date(placedAt.getTime() + CUSTOMER_CANCEL_WINDOW_MS - 1000);
    expect(canCustomerCancel('pending', placedAt, inside)).toBe(true);
    expect(canCustomerCancel('confirmed', placedAt, inside)).toBe(true);
  });

  it('blocks cancelling after the window or after preparation started', () => {
    const outside = new Date(placedAt.getTime() + CUSTOMER_CANCEL_WINDOW_MS + 1000);
    expect(canCustomerCancel('pending', placedAt, outside)).toBe(false);
    expect(canCustomerCancel('preparing', placedAt, placedAt)).toBe(false);
    expect(canCustomerCancel('delivered', placedAt, placedAt)).toBe(false);
  });
});
