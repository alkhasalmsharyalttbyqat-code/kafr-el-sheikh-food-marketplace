import { render, screen, waitFor, within } from '@testing-library/react';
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
    listSettings: async () => [{ key: 'orders.coupon_enabled', cityId: null, value: true }],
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

async function signInAndOpenConsole(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('البريد الإلكتروني'), 'admin@kfs.test');
  await user.type(screen.getByLabelText('كلمة المرور'), 'StrongPass123');
  await user.click(screen.getByRole('button', { name: 'دخول' }));
  await screen.findByRole('heading', { name: 'لوحة إدارة سوق كفر الشيخ' });
}

describe('admin journey', () => {
  it('approves a restaurant, adds a zone, publishes a coupon and flips a flag', async () => {
    const user = userEvent.setup();
    const state = createStatefulGateway();
    render(<App deps={createDeps(state.gateway)} />);

    await signInAndOpenConsole(user);

    // Approve the pending restaurant.
    await user.click(screen.getByRole('button', { name: 'المطاعم' }));
    const pendingRow = (await screen.findByText('مطعم البركة')).closest('tr');
    expect(pendingRow).not.toBeNull();
    await user.click(within(pendingRow as HTMLElement).getByRole('button', { name: 'اعتماد' }));
    await waitFor(() => expect(state.restaurants[0]?.status).toBe('active'));
    expect(await screen.findByText('نشط')).toBeInTheDocument();

    // Add a coverage zone in pounds.
    await user.click(screen.getByRole('button', { name: 'المدن والمناطق' }));
    await user.click(await screen.findByRole('button', { name: 'إضافة منطقة' }));
    await user.type(screen.getByLabelText('اسم المنطقة'), 'سيدي سالم');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(state.zones).toHaveLength(1));
    expect(await screen.findByText('سيدي سالم')).toBeInTheDocument();

    // Publish a public coupon.
    await user.click(screen.getByRole('button', { name: 'الكوبونات' }));
    await user.click(await screen.findByRole('button', { name: 'إضافة كوبون' }));
    await user.type(screen.getByLabelText('الكود'), 'kfs20');
    await user.click(screen.getByRole('button', { name: 'حفظ' }));
    await waitFor(() => expect(state.coupons).toHaveLength(1));
    expect(state.coupons[0]?.code).toBe('KFS20');

    // Flip a feature flag for the city.
    await user.click(screen.getByRole('button', { name: 'الإعدادات' }));
    const flagRow = (await screen.findByText('orders.coupon_enabled')).closest('tr');
    expect(flagRow).not.toBeNull();
    await user.click(within(flagRow as HTMLElement).getByRole('button'));
    await waitFor(() => expect(state.settings.get('orders.coupon_enabled')).toBe(false));

    // Every write is visible in the audit trail.
    await user.click(screen.getByRole('button', { name: 'التدقيق' }));
    expect(await screen.findByText('restaurant.approved')).toBeInTheDocument();
    expect(screen.getByText('zone.saved')).toBeInTheDocument();
    expect(screen.getByText('coupon.saved')).toBeInTheDocument();
    expect(screen.getByText('setting.updated')).toBeInTheDocument();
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
