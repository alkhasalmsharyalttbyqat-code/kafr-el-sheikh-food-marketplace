import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, mergeOrder, mergeSnapshot, type BoardState } from '../src/merge';
import { buildOrder } from './helpers';

const board = (...orders: ReturnType<typeof buildOrder>[]): BoardState => ({
  orders,
  needsRefetch: [],
});

describe('mergeOrder', () => {
  it('inserts an unknown order and keeps the newest first', () => {
    const older = buildOrder({
      id: 'a',
      orderNumber: 'KFS-000001',
      placedAt: '2026-12-23T09:00:00Z',
    });
    const newer = buildOrder({
      id: 'b',
      orderNumber: 'KFS-000002',
      placedAt: '2026-12-23T10:00:00Z',
    });

    const result = mergeOrder(board(older), newer);

    expect(result.reason).toBe('inserted');
    expect(result.state.orders.map((order) => order.id)).toEqual(['b', 'a']);
  });

  it('applies a newer row', () => {
    const current = buildOrder({ status: 'pending' });
    const incoming = buildOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:00:05Z' });

    const result = mergeOrder(board(current), incoming);

    expect(result.reason).toBe('updated');
    expect(result.state.orders[0]?.status).toBe('confirmed');
  });

  it('ignores an out of order event instead of moving the order backwards', () => {
    const current = buildOrder({ status: 'preparing', updatedAt: '2026-12-23T10:05:00Z' });
    const late = buildOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00Z' });

    const result = mergeOrder(board(current), late);

    expect(result.reason).toBe('stale');
    expect(result.state.orders[0]?.status).toBe('preparing');
  });

  it('drops a duplicated event', () => {
    const current = buildOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00Z' });

    const result = mergeOrder(board(current), { ...current });

    expect(result.reason).toBe('duplicate');
    expect(result.state.orders[0]).toBe(current);
  });

  it('asks for a re-read when two different rows share the same instant', () => {
    const current = buildOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00Z' });
    const rival = buildOrder({ status: 'cancelled', updatedAt: '2026-12-23T10:01:00Z' });

    const result = mergeOrder(board(current), rival);

    expect(result.reason).toBe('ambiguous');
    expect(result.state.orders[0]?.status).toBe('confirmed');
    expect(result.state.needsRefetch).toEqual([current.id]);
  });

  it('clears the re-read flag once a newer row arrives', () => {
    const state: BoardState = { orders: [buildOrder()], needsRefetch: [buildOrder().id] };
    const incoming = buildOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:09:00Z' });

    const result = mergeOrder(state, incoming);

    expect(result.state.needsRefetch).toEqual([]);
  });

  it('keeps the known line count when realtime omits it', () => {
    const current = buildOrder({ itemCount: 3 });
    const incoming = buildOrder({
      status: 'confirmed',
      itemCount: 0,
      updatedAt: '2026-12-23T10:02:00Z',
    });

    const result = mergeOrder(board(current), incoming);

    expect(result.state.orders[0]?.itemCount).toBe(3);
  });
});

describe('mergeSnapshot', () => {
  it('counts what changed and drops what the server no longer returns', () => {
    const kept = buildOrder({ id: 'a' });
    const updated = buildOrder({ id: 'b', status: 'pending' });
    const gone = buildOrder({ id: 'c' });
    const state = board(kept, updated, gone);

    const result = mergeSnapshot(state, [
      { ...kept },
      { ...updated, status: 'confirmed', updatedAt: '2026-12-23T11:00:00Z' },
      buildOrder({ id: 'd', orderNumber: 'KFS-000009' }),
    ]);

    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.removed).toBe(1);
    expect(result.state.orders.map((order) => order.id).sort()).toEqual(['a', 'b', 'd']);
    expect(result.state.needsRefetch).toEqual([]);
  });

  it('is idempotent for an unchanged snapshot', () => {
    const state = board(buildOrder());
    const result = mergeSnapshot(state, state.orders);
    expect(result.added + result.updated + result.removed).toBe(0);
  });

  it('starts from an empty board', () => {
    const result = mergeSnapshot(EMPTY_BOARD, [buildOrder()]);
    expect(result.added).toBe(1);
    expect(result.state.orders).toHaveLength(1);
  });
});
