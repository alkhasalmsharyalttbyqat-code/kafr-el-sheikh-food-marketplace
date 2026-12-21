import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderCard } from '../components/OrderCard';
import { makeOrder } from './factories';

describe('OrderCard', () => {
  it('shows the number, the line count, the total and the address', () => {
    render(<OrderCard order={makeOrder()} busy={false} onOpen={vi.fn()} onPrimary={vi.fn()} />);

    expect(screen.getByText('KFS-000001')).toBeInTheDocument();
    expect(screen.getByText(/2 صنف/)).toBeInTheDocument();
    expect(screen.getByText('115.00 ج.م')).toBeInTheDocument();
    expect(screen.getByText('المنزل')).toBeInTheDocument();
    expect(screen.getByText('بانتظار تأكيد المطعم')).toBeInTheDocument();
  });

  it('offers only the forward step on a new order', () => {
    render(<OrderCard order={makeOrder()} busy={false} onOpen={vi.fn()} onPrimary={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'تأكيد الطلب' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'تم التسليم' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'بدء التحضير' })).not.toBeInTheDocument();
  });

  it('offers nothing to advance a delivered order', () => {
    render(
      <OrderCard
        order={makeOrder({ status: 'delivered' })}
        busy={false}
        onOpen={vi.fn()}
        onPrimary={vi.fn()}
      />,
    );

    expect(screen.getByText('تم التسليم')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'تأكيد الطلب' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'تم التسليم' })).not.toBeInTheDocument();
  });

  it('disables the action while the previous one is in flight', () => {
    render(<OrderCard order={makeOrder()} busy onOpen={vi.fn()} onPrimary={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'تأكيد الطلب' })).toBeDisabled();
  });

  it('reports the pressed status and the opened order', async () => {
    const onPrimary = vi.fn();
    const onOpen = vi.fn();
    const order = makeOrder({ status: 'preparing' });
    render(<OrderCard order={order} busy={false} onOpen={onOpen} onPrimary={onPrimary} />);

    await userEvent.click(screen.getByRole('button', { name: 'تسليم للسائق' }));
    expect(onPrimary).toHaveBeenCalledWith(order, 'out_for_delivery');

    await userEvent.click(screen.getByRole('button', { name: 'تفاصيل الطلب' }));
    expect(onOpen).toHaveBeenCalledWith(order);
  });
});
