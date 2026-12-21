import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OrderDetailsPanel } from '../components/OrderDetailsPanel';
import { makeDetails, makeOrder, makeService } from './factories';

function renderPanel(overrides: Partial<Parameters<typeof OrderDetailsPanel>[0]> = {}) {
  const order = makeOrder();
  const service = makeService({
    loadDetails: vi.fn(async () => ({ ok: true as const, data: makeDetails(order) })),
  });
  const props = {
    order,
    service,
    busy: false,
    onClose: vi.fn(),
    onChangeStatus: vi.fn(async () => ({ ok: true })),
    onCancel: vi.fn(async () => ({ ok: true })),
    ...overrides,
  };
  const view = render(<OrderDetailsPanel {...props} />);
  return { ...view, props, service };
}

describe('OrderDetailsPanel', () => {
  it('shows the lines with their options, the totals, the address and the contact', async () => {
    renderPanel();

    expect(await screen.findByText('كشري وسط')).toBeInTheDocument();
    expect(screen.getByText(/جبنة إضافية/)).toBeInTheDocument();
    expect(screen.getByText('×2')).toBeInTheDocument();
    expect(screen.getByText('85.00 ج.م')).toBeInTheDocument();
    expect(screen.getByText('شارع الجيش، كفر الشيخ')).toBeInTheDocument();
    expect(screen.getByText('عميل أ')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+201000000001' })).toHaveAttribute(
      'href',
      'tel:+201000000001',
    );
  });

  it('shows a clear message when the contact cannot be read', async () => {
    const order = makeOrder();
    const service = makeService({
      loadContact: vi.fn(async () => ({
        ok: false as const,
        code: 'forbidden' as const,
        messageAr: 'ممنوع',
      })),
    });
    render(
      <OrderDetailsPanel
        order={order}
        service={service}
        busy={false}
        onClose={vi.fn()}
        onChangeStatus={vi.fn(async () => ({ ok: true }))}
        onCancel={vi.fn(async () => ({ ok: true }))}
      />,
    );

    expect(await screen.findByText('تعذّر تحميل بيانات التواصل')).toBeInTheDocument();
  });

  it('sends the forward step straight to the RPC', async () => {
    const { props } = renderPanel();

    await userEvent.click(screen.getByRole('button', { name: 'تأكيد الطلب' }));

    expect(props.onChangeStatus).toHaveBeenCalledWith('confirmed');
  });

  it('asks for a reason before cancelling and refuses a short one', async () => {
    const { props } = renderPanel();

    await userEvent.click(screen.getByRole('button', { name: 'إلغاء الطلب' }));

    const confirm = screen.getByRole('button', { name: 'تأكيد الإلغاء' });
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByLabelText('سبب الإلغاء أو الرفض'), 'لا');
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByLabelText('سبب الإلغاء أو الرفض'), ' يوجد');
    expect(confirm).toBeEnabled();

    await userEvent.click(confirm);

    await waitFor(() => expect(props.onCancel).toHaveBeenCalledWith('لا يوجد'));
    expect(props.onChangeStatus).not.toHaveBeenCalled();
  });

  it('routes a rejection through update_order_status with its reason', async () => {
    const { props } = renderPanel();

    await userEvent.click(screen.getByRole('button', { name: 'رفض الطلب' }));
    await userEvent.type(screen.getByLabelText('سبب الإلغاء أو الرفض'), 'نفدت الكمية');
    await userEvent.click(screen.getByRole('button', { name: 'تأكيد الإلغاء' }));

    await waitFor(() =>
      expect(props.onChangeStatus).toHaveBeenCalledWith('rejected', 'نفدت الكمية'),
    );
  });

  it('keeps the panel open and explains a refused action', async () => {
    const { props } = renderPanel({
      onChangeStatus: vi.fn(async () => ({
        ok: false,
        message: 'لا يمكن نقل الطلب إلى هذه الحالة',
      })),
    });

    await userEvent.click(screen.getByRole('button', { name: 'تأكيد الطلب' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('لا يمكن نقل الطلب إلى هذه الحالة');
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('offers no action on a closed order', async () => {
    renderPanel({ order: makeOrder({ status: 'cancelled' }) });
    expect(await screen.findByText('لا توجد إجراءات متاحة في هذه الحالة')).toBeInTheDocument();
  });
});
