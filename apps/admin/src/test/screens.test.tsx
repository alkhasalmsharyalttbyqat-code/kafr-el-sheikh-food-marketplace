import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { AdminIdentity } from '@kfs/admin';
import { GeographyScreen } from '../screens/GeographyScreen';
import { RestaurantsScreen } from '../screens/RestaurantsScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { CouponsScreen } from '../screens/CouponsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { AuditScreen } from '../screens/AuditScreen';
import { CITY_ID, createTestService } from './factories';

const identity: AdminIdentity = { userId: 'admin-1', role: 'admin', cityId: CITY_ID };
const noop = () => undefined;

describe('GeographyScreen', () => {
  it('lists zones with their fee and ETA window', async () => {
    const { service } = createTestService();
    render(
      <GeographyScreen service={service} identity={identity} cityId={CITY_ID} onToast={noop} />,
    );

    expect(await screen.findByText('وسط المدينة')).toBeInTheDocument();
    expect(screen.getByText('15.00')).toBeInTheDocument();
    expect(screen.getByText('15–45')).toBeInTheDocument();
  });

  it('converts pounds to piastres before saving a new zone', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(
      <GeographyScreen service={service} identity={identity} cityId={CITY_ID} onToast={noop} />,
    );

    await user.click(await screen.findByRole('button', { name: 'إضافة منطقة' }));
    await user.type(screen.getByLabelText('اسم المنطقة'), 'سيدي سالم');
    await user.clear(screen.getByLabelText('رسوم التوصيل (ج.م)'));
    await user.type(screen.getByLabelText('رسوم التوصيل (ج.م)'), '12.75');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    await waitFor(() => expect(spy.zones).toHaveLength(1));
    expect(spy.zones[0]).toMatchObject({
      nameAr: 'سيدي سالم',
      feePiastres: 1275,
      cityId: CITY_ID,
      id: null,
    });
  });

  it('rejects an inverted ETA window before calling the backend', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(
      <GeographyScreen service={service} identity={identity} cityId={CITY_ID} onToast={noop} />,
    );

    await user.click(await screen.findByRole('button', { name: 'إضافة منطقة' }));
    await user.type(screen.getByLabelText('اسم المنطقة'), 'دسوق');
    await user.clear(screen.getByLabelText('أقل مدة (دقيقة)'));
    await user.type(screen.getByLabelText('أقل مدة (دقيقة)'), '90');
    await user.clear(screen.getByLabelText('أقصى مدة (دقيقة)'));
    await user.type(screen.getByLabelText('أقصى مدة (دقيقة)'), '30');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    expect((await screen.findAllByText(/مدد التوصيل غير متسقة/)).length).toBeGreaterThan(0);
    expect(spy.zones).toHaveLength(0);
  });
});

describe('RestaurantsScreen', () => {
  it('approves a pending restaurant', async () => {
    const user = userEvent.setup();
    const onToast = vi.fn();
    const { service, spy } = createTestService();
    render(<RestaurantsScreen service={service} cityId={CITY_ID} onToast={onToast} />);

    await user.click(await screen.findByRole('button', { name: 'اعتماد' }));

    await waitFor(() => expect(spy.approvals).toHaveLength(1));
    expect(spy.approvals[0]).toMatchObject({ approve: true });
    expect(onToast).toHaveBeenCalledWith('تم تحديث حالة المطعم', 'success');
  });
});

describe('OrdersScreen', () => {
  it('requires a reason before cancelling an order', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(<OrdersScreen service={service} cityId={CITY_ID} onToast={noop} />);

    const cancel = await screen.findByRole('button', { name: 'إلغاء الطلب' });
    expect(cancel).toBeDisabled();

    await user.type(screen.getByPlaceholderText('سبب الإلغاء'), 'المطعم مغلق');
    await user.click(screen.getByRole('button', { name: 'إلغاء الطلب' }));

    await waitFor(() => expect(spy.orderStatuses).toHaveLength(1));
    expect(spy.orderStatuses[0]).toMatchObject({ status: 'cancelled', note: 'المطعم مغلق' });
  });
});

describe('CouponsScreen', () => {
  it('upper-cases the code and keeps the discount in piastres', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(<CouponsScreen service={service} cityId={CITY_ID} onToast={noop} />);

    await user.click(await screen.findByRole('button', { name: 'إضافة كوبون' }));
    await user.type(screen.getByLabelText('الكود'), 'ramadan15');
    await user.clear(screen.getByLabelText('القيمة'));
    await user.type(screen.getByLabelText('القيمة'), '15');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    await waitFor(() => expect(spy.coupons).toHaveLength(1));
    expect(spy.coupons[0]).toMatchObject({ code: 'RAMADAN15', value: 15, type: 'percent' });
  });

  it('rejects a percent above one hundred', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(<CouponsScreen service={service} cityId={CITY_ID} onToast={noop} />);

    await user.click(await screen.findByRole('button', { name: 'إضافة كوبون' }));
    await user.type(screen.getByLabelText('الكود'), 'TOOBIG');
    await user.clear(screen.getByLabelText('القيمة'));
    await user.type(screen.getByLabelText('القيمة'), '150');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText(/النسبة المئوية لا تتجاوز/)).toBeInTheDocument();
    expect(spy.coupons).toHaveLength(0);
  });
});

describe('SettingsScreen', () => {
  it('writes a feature flag with the city scope', async () => {
    const user = userEvent.setup();
    const { service, spy } = createTestService();
    render(
      <SettingsScreen service={service} identity={identity} cityId={CITY_ID} onToast={noop} />,
    );

    const row = (await screen.findByText('orders.coupon_enabled')).closest('tr');
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole('button'));

    await waitFor(() => expect(spy.settings).toHaveLength(1));
    expect(spy.settings[0]).toEqual({
      key: 'orders.coupon_enabled',
      cityId: CITY_ID,
      value: false,
    });
  });

  it('tells the admin that paid providers stay off', async () => {
    const { service } = createTestService();
    render(
      <SettingsScreen service={service} identity={identity} cityId={CITY_ID} onToast={noop} />,
    );

    expect(await screen.findByText(/لا يمكن تفعيل أي مزود مدفوع/)).toBeInTheDocument();
  });
});

describe('AuditScreen', () => {
  it('renders the recorded action with its actor', async () => {
    const { service } = createTestService();
    render(<AuditScreen service={service} cityId={CITY_ID} />);

    expect(await screen.findByText('restaurant.approved')).toBeInTheDocument();
    expect(screen.getByText('منى')).toBeInTheDocument();
  });
});
