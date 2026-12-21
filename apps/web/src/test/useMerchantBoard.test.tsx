import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMerchantBoard } from '../hooks/useMerchantBoard';
import { makeOrder, makeService, makeSubscriptionFactory } from './factories';

function setup(overrides: Parameters<typeof makeService>[0] = {}, resyncDelayMs = 10) {
  const service = makeService(overrides);
  const factory = makeSubscriptionFactory();
  const view = renderHook(() =>
    useMerchantBoard({
      restaurantId: 'f1000000-0000-0000-0000-000000000001',
      service,
      subscribe: factory.subscribe,
      resyncDelayMs,
    }),
  );
  return { ...view, service, factory, subscription: factory.subscriptions[0]! };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('initial load', () => {
  it('reads the board and reports live once subscribed', async () => {
    const order = makeOrder();
    const { result, service, subscription } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [order] })),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(service.loadBoard).toHaveBeenCalledTimes(1);
    expect(result.current.board.orders).toHaveLength(1);

    act(() => subscription.emitStatus('SUBSCRIBED'));
    expect(result.current.connection.state).toBe('live');
  });

  it('surfaces a failed read in Arabic', async () => {
    const { result } = setup({
      loadBoard: vi.fn(async () => ({
        ok: false as const,
        code: 'network' as const,
        messageAr: 'تعذّر الوصول إلى الخادم',
      })),
    });

    await waitFor(() => expect(result.current.error).toBe('تعذّر الوصول إلى الخادم'));
    expect(result.current.board.orders).toHaveLength(0);
  });
});

describe('realtime events', () => {
  it('adds a new order without a reload', async () => {
    const { result, subscription } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    const order = makeOrder({ id: 'new-order', orderNumber: 'KFS-000777' });
    act(() => subscription.emitOrder(order));

    expect(result.current.board.orders.map((entry) => entry.id)).toEqual(['new-order']);
  });

  it('moves an order forward when a newer row arrives', async () => {
    const pending = makeOrder();
    const { result, subscription } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [pending] })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    act(() =>
      subscription.emitOrder(
        makeOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00+00:00' }),
      ),
    );

    expect(result.current.board.orders[0]?.status).toBe('confirmed');
  });

  it('ignores an out of order event', async () => {
    const preparing = makeOrder({
      status: 'preparing',
      updatedAt: '2026-12-23T10:05:00+00:00',
    });
    const { result, subscription } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [preparing] })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    act(() =>
      subscription.emitOrder(
        makeOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00+00:00' }),
      ),
    );

    expect(result.current.board.orders[0]?.status).toBe('preparing');
  });

  it('ignores a duplicated event', async () => {
    const order = makeOrder();
    const { result, subscription, service } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [order] })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    act(() => subscription.emitOrder({ ...order }));
    act(() => subscription.emitOrder({ ...order }));

    expect(result.current.board.orders).toHaveLength(1);
    expect(service.loadBoard).toHaveBeenCalledTimes(1);
  });

  it('re-reads when the event carries no line count', async () => {
    vi.useFakeTimers();
    const order = makeOrder({ itemCount: 0, updatedAt: '2026-12-23T10:02:00+00:00' });
    const { service, subscription } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [] })),
    });
    await act(async () => {
      await Promise.resolve();
    });

    act(() => subscription.emitOrder(order));
    await act(async () => {
      vi.advanceTimersByTime(50);
    });

    expect(service.loadBoard).toHaveBeenCalledTimes(2);
  });
});

describe('connection', () => {
  it('shows reconnecting after a channel error and resyncs on recovery', async () => {
    const { result, subscription, service } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => subscription.emitStatus('SUBSCRIBED'));
    act(() => subscription.emitStatus('CHANNEL_ERROR'));
    expect(result.current.connection.state).toBe('reconnecting');

    await act(async () => {
      subscription.emitStatus('SUBSCRIBED');
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(result.current.connection.state).toBe('live');
    expect(service.loadBoard).toHaveBeenCalledTimes(2);
  });

  it('follows the browser going offline and back', async () => {
    const { result, subscription } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => subscription.emitStatus('SUBSCRIBED'));

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current.connection.state).toBe('offline');

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current.connection.state).toBe('reconnecting');
  });

  it('unsubscribes when the screen goes away', async () => {
    const { unmount, subscription } = setup();
    await waitFor(() => expect(subscription).toBeDefined());
    unmount();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });
});

describe('actions', () => {
  it('merges the row returned by the RPC', async () => {
    const pending = makeOrder();
    const confirmed = makeOrder({
      status: 'confirmed',
      updatedAt: '2026-12-23T10:03:00+00:00',
    });
    const { result } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [pending] })),
      changeStatus: vi.fn(async () => ({ ok: true as const, data: confirmed })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    let outcome: { ok: boolean; message?: string } = { ok: false };
    await act(async () => {
      outcome = await result.current.changeStatus(pending.id, 'confirmed');
    });

    expect(outcome.ok).toBe(true);
    expect(result.current.board.orders[0]?.status).toBe('confirmed');
  });

  it('returns the Arabic refusal and leaves the card untouched', async () => {
    const pending = makeOrder();
    const { result } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [pending] })),
      changeStatus: vi.fn(async () => ({
        ok: false as const,
        code: 'invalid_transition' as const,
        messageAr: 'لا يمكن نقل الطلب إلى هذه الحالة',
      })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    let outcome: { ok: boolean; message?: string } = { ok: true };
    await act(async () => {
      outcome = await result.current.changeStatus(pending.id, 'delivered');
    });

    expect(outcome).toEqual({ ok: false, message: 'لا يمكن نقل الطلب إلى هذه الحالة' });
    expect(result.current.board.orders[0]?.status).toBe('pending');
  });

  it('cancels through the service and updates the card', async () => {
    const pending = makeOrder();
    const cancelled = makeOrder({
      status: 'cancelled',
      updatedAt: '2026-12-23T10:04:00+00:00',
    });
    const { result } = setup({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [pending] })),
      cancel: vi.fn(async () => ({ ok: true as const, data: cancelled })),
    });
    await waitFor(() => expect(result.current.board.orders).toHaveLength(1));

    await act(async () => {
      await result.current.cancel(pending.id, 'نفدت الكمية');
    });

    expect(result.current.board.orders[0]?.status).toBe('cancelled');
  });
});
