import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BoardScreen } from '../components/BoardScreen';
import { makeOrder, makeService, makeSubscriptionFactory, restaurant } from './factories';

function renderBoard(overrides: Parameters<typeof makeService>[0] = {}) {
  const service = makeService(overrides);
  const factory = makeSubscriptionFactory();
  render(
    <BoardScreen
      restaurant={restaurant}
      service={service}
      subscribe={factory.subscribe}
      onSignOut={vi.fn()}
    />,
  );
  return { service, factory, subscription: factory.subscriptions[0]! };
}

describe('BoardScreen', () => {
  it('shows the restaurant, the connection state and the open orders', async () => {
    renderBoard({
      loadBoard: vi.fn(async () => ({
        ok: true as const,
        data: [makeOrder(), makeOrder({ id: 'b', orderNumber: 'KFS-000002', status: 'preparing' })],
      })),
    });

    expect(screen.getByText('مطعم البركة')).toBeInTheDocument();
    expect(screen.getByText('مالك')).toBeInTheDocument();
    expect(await screen.findByText('KFS-000001')).toBeInTheDocument();
    expect(screen.getByText('KFS-000002')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('جارٍ الاتصال');
  });

  it('confirms an order and reports success', async () => {
    const pending = makeOrder();
    const { service } = renderBoard({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [pending] })),
      changeStatus: vi.fn(async () => ({
        ok: true as const,
        data: makeOrder({ status: 'confirmed', updatedAt: '2026-12-23T10:01:00+00:00' }),
      })),
    });

    await userEvent.click(await screen.findByRole('button', { name: 'تأكيد الطلب' }));

    await waitFor(() =>
      expect(service.changeStatus).toHaveBeenCalledWith({
        orderId: pending.id,
        status: 'confirmed',
        note: undefined,
      }),
    );
    expect(await screen.findByText('تم تحديث حالة الطلب')).toBeInTheDocument();
  });

  it('shows the server refusal as an error toast', async () => {
    renderBoard({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [makeOrder()] })),
      changeStatus: vi.fn(async () => ({
        ok: false as const,
        code: 'unchanged' as const,
        messageAr: 'الطلب في هذه الحالة بالفعل',
      })),
    });

    await userEvent.click(await screen.findByRole('button', { name: 'تأكيد الطلب' }));

    expect(await screen.findByText('الطلب في هذه الحالة بالفعل')).toBeInTheDocument();
  });

  it('opens the details panel for the chosen order', async () => {
    renderBoard({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [makeOrder()] })),
    });

    await userEvent.click(await screen.findByRole('button', { name: 'تفاصيل الطلب' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('كشري وسط')).toBeInTheDocument();
  });

  it('does not announce the orders that were already on the board', async () => {
    renderBoard({
      loadBoard: vi.fn(async () => ({ ok: true as const, data: [makeOrder()] })),
    });

    expect(await screen.findByText('KFS-000001')).toBeInTheDocument();
    expect(screen.queryByText('طلب جديد وصل')).not.toBeInTheDocument();
  });

  it('announces an order that arrives live', async () => {
    const { subscription } = renderBoard();
    await waitFor(() => expect(subscription).toBeDefined());

    act(() =>
      subscription.emitOrder(
        makeOrder({ id: 'live', orderNumber: 'KFS-000900', placedAt: '2026-12-23T11:00:00+00:00' }),
      ),
    );

    expect(await screen.findByText('طلب جديد وصل')).toBeInTheDocument();
    expect(screen.getByText('KFS-000900')).toBeInTheDocument();
  });

  it('marks the connection as live when the channel subscribes', async () => {
    const { subscription } = renderBoard();
    await waitFor(() => expect(subscription).toBeDefined());

    act(() => subscription.emitStatus('SUBSCRIBED'));

    expect(screen.getByRole('status')).toHaveTextContent('متصل');
  });
});
