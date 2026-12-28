import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createAdminService, type AdminGateway } from '@kfs/admin';
import { App, type AdminAppDeps } from '../App';
import { CITY_ID } from './factories';

/**
 * A stateful stand-in for PostgREST: writes are visible to the next read, which is
 * what the console relies on after every mutation.
 */
function createStatefulGateway() {
  const zones: {
    id: string;
    cityId: string;
    nameAr: string;
    feePiastres: number;
    minOrderPiastres: number;
    etaMinMinutes: number;
    etaMaxMinutes: number;
    isActive: boolean;
    hasBoundary: boolean;
  }[] = [];

  const restaurants: {
    id: string;
    cityId: string;
    nameAr: string;
    status: 'pending' | 'active' | 'suspended';
    isAcceptingOrders: boolean;
  }[] = [
    {
      id: 'r-1',
      cityId: CITY_ID,
      nameAr: 'مطعم البركة',
      status: 'pending',
      isAcceptingOrders: false,
    },
  ];

  const coupons: {
    id: string;
    cityId: string;
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minOrderPiastres: number;
    maxDiscountPiastres: number | null;
    startsAt: string;
    endsAt: string | null;
    usageLimitTotal: number | null;
    usageLimitPerUser: number | null;
    isActive: boolean;
  }[] = [];

  const settings = new Map<string, unknown>();
  const audit: string[] = [];

  const gateway: AdminGateway = {
    loadIdentity: async () => ({ userId: 'admin-1', role: 'admin', cityId: CITY_ID }),
    listCities: async () => [{ id: CITY_ID, code: 'KFS', nameAr: 'كفر الشيخ', isActive: true }],
    listZones: async () => zones,
    listRestaurants: async () => restaurants,
    listOrders: async () => [],
    listCoupons: async () => coupons,
    listSettings: async () => [
      {
        key: 'orders.coupon_enabled',
        cityId: null,
        value: settings.has('orders.coupon_enabled') ? settings.get('orders.coupon_enabled') : true,
      },
    ],
    listAudit: async () =>
      audit.map((action, index) => ({
        id: `audit-${index}`,
        action,
        entityType: 'admin',
        entityId: null,
        cityId: CITY_ID,
        actorName: 'منى',
        createdAt: `2026-12-20T10:0${index}:00Z`,
      })),
    listUsers: async () => [],
    loadStats: async (_cityId, days) => ({
      days,
      ordersTotal: 0,
      ordersDelivered: 0,
      ordersCancelled: 0,
      ordersActive: 0,
      gmvPiastres: 0,
      avgBasketPiastres: 0,
      activeRestaurants: restaurants.filter((restaurant) => restaurant.status === 'active').length,
      pendingRestaurants: restaurants.filter((restaurant) => restaurant.status === 'pending')
        .length,
      activeZones: zones.filter((zone) => zone.isActive).length,
      activeCoupons: coupons.length,
    }),
    loadUsage: async () => [],

    saveZone: async (input) => {
      zones.push({
        id: input.id ?? `zone-${zones.length + 1}`,
        cityId: input.cityId,
        nameAr: input.nameAr,
        feePiastres: input.feePiastres,
        minOrderPiastres: input.minOrderPiastres,
        etaMinMinutes: input.etaMinMinutes,
        etaMaxMinutes: input.etaMaxMinutes,
        isActive: input.isActive,
        hasBoundary: input.boundaryGeojson !== undefined,
      });
      audit.push('zone.saved');
    },
    setZoneActive: async (zoneId, isActive) => {
      const zone = zones.find((candidate) => candidate.id === zoneId);
      if (zone !== undefined) zone.isActive = isActive;
    },
    saveCoupon: async (input) => {
      coupons.push({
        id: input.id ?? `coupon-${coupons.length + 1}`,
        cityId: input.cityId,
        code: input.code,
        type: input.type,
        value: input.value,
        minOrderPiastres: input.minOrderPiastres,
        maxDiscountPiastres: input.maxDiscountPiastres,
        startsAt: input.startsAt ?? '2026-12-20T00:00:00Z',
        endsAt: input.endsAt,
        usageLimitTotal: input.usageLimitTotal,
        usageLimitPerUser: input.usageLimitPerUser,
        isActive: input.isActive,
      });
      audit.push('coupon.saved');
    },
    setCouponActive: async (couponId, isActive) => {
      const coupon = coupons.find((candidate) => candidate.id === couponId);
      if (coupon !== undefined) coupon.isActive = isActive;
    },
    setCityActive: async () => undefined,
    setSetting: async (key, _cityId, value) => {
      settings.set(key, value);
      audit.push('setting.updated');
    },
    setRestaurantApproval: async (restaurantId, approve) => {
      const restaurant = restaurants.find((candidate) => candidate.id === restaurantId);
      if (restaurant !== undefined) {
        restaurant.status = approve ? 'active' : 'suspended';
        restaurant.isAcceptingOrders = approve;
      }
      audit.push(approve ? 'restaurant.approved' : 'restaurant.suspended');
    },
    setOrderStatus: async () => undefined,
    setUserBlocked: async () => undefined,
  };

  return { gateway, zones, restaurants, coupons, settings, audit };
}

function createDeps(gateway: AdminGateway): AdminAppDeps {
  const service = createAdminService({ gateway });
  let signedIn = false;
  return {
    signIn: vi.fn().mockImplementation(async () => {
      signedIn = true;
      return { ok: true };
    }),
    currentSession: vi
      .fn()
      .mockImplementation(async () => (signedIn ? { userId: 'admin-1' } : null)),
    signOut: vi.fn().mockResolvedValue(undefined),
    mfaStatus: vi.fn().mockResolvedValue({
      ok: true,
      data: {
        currentLevel: 'aal2',
        nextLevel: 'aal2',
        verifiedFactors: 1,
        verifiedFactorId: 'factor-1',
      },
    }),
    enrollTotp: vi.fn().mockResolvedValue({ ok: false }),
    submitTotp: vi.fn().mockResolvedValue({ ok: true }),
    createService: vi.fn().mockReturnValue(service),
  };
}

type User = ReturnType<typeof userEvent.setup>;

/**
 * Opens the real shell (App -> AdminService -> gateway) instead of mounting a
 * screen directly. Long inputs are seeded with `fireEvent.change`; the
 * per-keystroke login behaviour has its own test in App.test.tsx and the coupon
 * test below still types with `user.type`.
 */
async function openConsole(state: ReturnType<typeof createStatefulGateway>): Promise<User> {
  const user = userEvent.setup();
  render(<App deps={createDeps(state.gateway)} />);

  fireEvent.change(await screen.findByLabelText('البريد الإلكتروني'), {
    target: { value: 'admin@kfs.test' },
  });
  fireEvent.change(screen.getByLabelText('كلمة المرور'), {
    target: { value: 'StrongPass123' },
  });
  await user.click(screen.getByRole('button', { name: 'دخول' }));
  await screen.findByRole('heading', { name: 'لوحة إدارة سوق كفر الشيخ' });

  return user;
}

async function openAuditTrail(user: User) {
  await user.click(screen.getByRole('button', { name: 'التدقيق' }));
  await screen.findByRole('table');
}

describe('admin journey', () => {
  it('approves a pending restaurant and records it in the audit trail', async () => {
    const state = createStatefulGateway();
    const user = await openConsole(state);

    await user.click(screen.getByRole('button', { name: 'المطاعم' }));
    const pendingRow = (await screen.findByText('مطعم البركة')).closest('tr');
    expect(pendingRow).not.toBeNull();
    await user.click(within(pendingRow as HTMLElement).getByRole('button', { name: 'اعتماد' }));

    expect(await screen.findByText('نشط')).toBeInTheDocument();
    expect(state.restaurants[0]).toMatchObject({ status: 'active', isAcceptingOrders: true });

    await openAuditTrail(user);
    expect(await screen.findByText('restaurant.approved')).toBeInTheDocument();
  });

  it('adds a coverage zone in pounds and records it in the audit trail', async () => {
    const state = createStatefulGateway();
    const user = await openConsole(state);

    await user.click(screen.getByRole('button', { name: 'المدن والمناطق' }));
    await user.click(await screen.findByRole('button', { name: 'إضافة منطقة' }));
    fireEvent.change(screen.getByLabelText('اسم المنطقة'), { target: { value: 'سيدي سالم' } });
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText('سيدي سالم')).toBeInTheDocument();
    expect(state.zones).toHaveLength(1);

    await openAuditTrail(user);
    expect(await screen.findByText('zone.saved')).toBeInTheDocument();
  });

  it('publishes a coupon typed by the admin and records it in the audit trail', async () => {
    const state = createStatefulGateway();
    const user = await openConsole(state);

    await user.click(screen.getByRole('button', { name: 'الكوبونات' }));
    await user.click(await screen.findByRole('button', { name: 'إضافة كوبون' }));

    const code = screen.getByLabelText('الكود');
    await user.type(code, 'kfs20');
    expect(code).toHaveValue('kfs20');

    fireEvent.change(screen.getByLabelText('القيمة'), { target: { value: '20' } });
    await user.click(screen.getByRole('button', { name: 'حفظ' }));

    expect(await screen.findByText('KFS20')).toBeInTheDocument();
    expect(state.coupons[0]).toMatchObject({ code: 'KFS20', type: 'percent' });

    await openAuditTrail(user);
    expect(await screen.findByText('coupon.saved')).toBeInTheDocument();
  });

  it('flips a feature flag and records it in the audit trail', async () => {
    const state = createStatefulGateway();
    const user = await openConsole(state);

    await user.click(screen.getByRole('button', { name: 'الإعدادات' }));
    const flagRow = (await screen.findByText('orders.coupon_enabled')).closest('tr');
    expect(flagRow).not.toBeNull();
    const toggle = within(flagRow as HTMLElement).getByRole('button');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await user.click(toggle);
    await waitFor(() => expect(state.settings.get('orders.coupon_enabled')).toBe(false));
    const updatedRow = screen.getByText('orders.coupon_enabled').closest('tr') as HTMLElement;
    expect(within(updatedRow).getByRole('button')).toHaveAttribute('aria-pressed', 'false');

    await openAuditTrail(user);
    expect(await screen.findByText('setting.updated')).toBeInTheDocument();
  });

  it('keeps the console closed for a non-admin account', async () => {
    const state = createStatefulGateway();
    const gateway: AdminGateway = {
      ...state.gateway,
      loadIdentity: async () => {
        throw { code: '42501', message: 'FORBIDDEN' };
      },
    };
    const deps = {
      ...createDeps(gateway),
      currentSession: vi.fn().mockResolvedValue({ userId: 'customer-1' }),
    };
    render(<App deps={deps} />);

    expect((await screen.findByRole('alert')).textContent).toContain('صلاحيتك');
    expect(screen.queryByRole('button', { name: 'الإعدادات' })).not.toBeInTheDocument();
  });
});
