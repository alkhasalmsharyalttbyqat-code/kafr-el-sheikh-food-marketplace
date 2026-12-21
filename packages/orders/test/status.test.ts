import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, type OrderStatus } from '@kfs/shared';
import { isOpen, merchantActions, primaryAction } from '../src/status';

const targets = (status: OrderStatus): string[] =>
  merchantActions(status).map((action) => action.status);

describe('merchantActions', () => {
  it('offers confirm, reject and cancel on a new order', () => {
    expect(targets('pending').sort()).toEqual(['cancelled', 'confirmed', 'rejected']);
  });

  it('follows the kitchen path', () => {
    expect(targets('confirmed')).toEqual(['preparing', 'cancelled']);
    expect(targets('preparing')).toEqual(['out_for_delivery', 'cancelled']);
    expect(targets('out_for_delivery')).toEqual(['delivered']);
  });

  it('offers nothing on a closed order', () => {
    expect(targets('delivered')).toEqual([]);
    expect(targets('cancelled')).toEqual([]);
    expect(targets('rejected')).toEqual([]);
  });

  it('never lets a merchant jump over a step', () => {
    const reachingDelivered = ORDER_STATUSES.filter((status) =>
      targets(status).includes('delivered'),
    );
    expect(reachingDelivered).toEqual(['out_for_delivery']);
    expect(targets('pending')).not.toContain('preparing');
    expect(targets('pending')).not.toContain('out_for_delivery');
  });

  it('marks the negative actions and demands a reason for them', () => {
    const actions = merchantActions('pending');
    const reject = actions.find((action) => action.status === 'rejected');
    const confirm = actions.find((action) => action.status === 'confirmed');

    expect(reject?.tone).toBe('danger');
    expect(reject?.requiresReason).toBe(true);
    expect(confirm?.tone).toBe('primary');
    expect(confirm?.requiresReason).toBe(false);
  });

  it('labels every action in Arabic', () => {
    for (const action of merchantActions('pending')) {
      expect(action.label).not.toMatch(/^merchant\./);
      expect(action.label.length).toBeGreaterThan(0);
    }
  });
});

describe('primaryAction', () => {
  it('is the forward step', () => {
    expect(primaryAction('pending')?.status).toBe('confirmed');
    expect(primaryAction('confirmed')?.status).toBe('preparing');
    expect(primaryAction('preparing')?.status).toBe('out_for_delivery');
    expect(primaryAction('out_for_delivery')?.status).toBe('delivered');
  });

  it('is null on a closed order', () => {
    expect(primaryAction('delivered')).toBeNull();
  });
});

describe('isOpen', () => {
  it('separates live orders from finished ones', () => {
    expect(isOpen('pending')).toBe(true);
    expect(isOpen('out_for_delivery')).toBe(true);
    expect(isOpen('delivered')).toBe(false);
    expect(isOpen('cancelled')).toBe(false);
    expect(isOpen('rejected')).toBe(false);
  });
});
