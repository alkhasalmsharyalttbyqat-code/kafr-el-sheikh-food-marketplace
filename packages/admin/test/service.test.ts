import { describe, expect, it } from 'vitest';
import { createAdminService, type AdminGateway } from '../src/service';
import type {
  AdminIdentity,
  AuditRow,
  CityRow,
  CityStats,
  CouponInput,
  CouponRow,
  ManagedUser,
  MonitoredOrder,
  RestaurantRow,
  SettingRow,
  UsageSnapshot,
  ZoneInput,
  ZoneRow,
} from '../src/types';

interface Recorder {
  zones: ZoneInput[];
  zoneToggles: [string, boolean][];
  coupons: CouponInput[];
  couponToggles: [string, boolean][];
  cities: [string, boolean][];
  settings: [string, string | null, unknown][];
  approvals: [string, boolean, string | null][];
  orderStatuses: [string, string, string | null][];
  blocks: [string, boolean][];
}

function createFakeGateway(overrides: Partial<AdminGateway> = {}) {
  const calls: Recorder = {
    zones: [],
    zoneToggles: [],
    coupons: [],
    couponToggles: [],
    cities: [],
    settings: [],
    approvals: [],
    orderStatuses: [],
    blocks: [],
  };

  const gateway: AdminGateway = {
    loadIdentity: async (): Promise<AdminIdentity> => ({
      userId: 'u1',
      role: 'admin',
      cityId: 'c1',
    }),
    listCities: async (): Promise<readonly CityRow[]> => [],
    listZones: async (): Promise<readonly ZoneRow[]> => [],
    listRestaurants: async (): Promise<readonly RestaurantRow[]> => [],
    listOrders: async (): Promise<readonly MonitoredOrder[]> => [],
    listCoupons: async (): Promise<readonly CouponRow[]> => [],
    listSettings: async (): Promise<readonly SettingRow[]> => [],
    listAudit: async (): Promise<readonly AuditRow[]> => [],
    listUsers: async (): Promise<readonly ManagedUser[]> => [],
    loadStats: async (): Promise<CityStats> => ({
      days: 7,
      ordersTotal: 0,
      ordersDelivered: 0,
      ordersCancelled: 0,
      ordersActive: 0,
      gmvPiastres: 0,
      avgBasketPiastres: 0,
      activeRestaurants: 0,
      pendingRestaurants: 0,
      activeZones: 0,
      activeCoupons: 0,
    }),
    loadUsage: async (): Promise<readonly UsageSnapshot[]> => [],
    saveZone: async (input) => {
      calls.zones.push(input);
    },
    setZoneActive: async (id, active) => {
      calls.zoneToggles.push([id, active]);
    },
    saveCoupon: async (input) => {
      calls.coupons.push(input);
    },
    setCouponActive: async (id, active) => {
      calls.couponToggles.push([id, active]);
    },
    setCityActive: async (id, active) => {
      calls.cities.push([id, active]);
    },
    setSetting: async (key, cityId, value) => {
      calls.settings.push([key, cityId, value]);
    },
    setRestaurantApproval: async (id, approve, note) => {
      calls.approvals.push([id, approve, note]);
    },
    setOrderStatus: async (id, status, note) => {
      calls.orderStatuses.push([id, status, note]);
    },
    setUserBlocked: async (id, blocked) => {
      calls.blocks.push([id, blocked]);
    },
    ...overrides,
  };

  return { gateway, calls };
}

const zoneInput: ZoneInput = {
  id: null,
  cityId: 'c1',
  nameAr: '  وسط البلد  ',
  feePiastres: 1500,
  minOrderPiastres: 3000,
  etaMinMinutes: 15,
  etaMaxMinutes: 45,
  isActive: true,
};

const couponInput: CouponInput = {
  id: null,
  cityId: 'c1',
  code: ' kfs20 ',
  type: 'percent',
  value: 20,
  minOrderPiastres: 5000,
  maxDiscountPiastres: 3000,
  startsAt: null,
  endsAt: null,
  usageLimitTotal: null,
  usageLimitPerUser: null,
  isActive: true,
};

describe('createAdminService', () => {
  it('trims a zone name before writing', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    const result = await service.saveZone(zoneInput);

    expect(result.ok).toBe(true);
    expect(calls.zones[0]?.nameAr).toBe('وسط البلد');
  });

  it('refuses a zone name shorter than two characters', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    const result = await service.saveZone({ ...zoneInput, nameAr: 'ا' });

    expect(result.ok).toBe(false);
    expect(calls.zones).toHaveLength(0);
  });

  it('upper-cases a coupon code', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    await service.saveCoupon(couponInput);

    expect(calls.coupons[0]?.code).toBe('KFS20');
  });

  it('maps a gateway failure to its Arabic message', async () => {
    const { gateway } = createFakeGateway({
      saveCoupon: async () => {
        throw { code: '23505', message: 'COUPON_CODE_TAKEN' };
      },
    });
    const service = createAdminService({ gateway });

    const result = await service.saveCoupon(couponInput);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('duplicate');
      expect(result.messageAr).toContain('مستخدمة');
    }
  });

  it('passes the approval note through and normalises blanks', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    await service.setRestaurantApproval('r1', true, '   ');
    await service.setRestaurantApproval('r2', false, 'مخالفة');

    expect(calls.approvals).toEqual([
      ['r1', true, null],
      ['r2', false, 'مخالفة'],
    ]);
  });

  it('refuses a note that is too short to explain a decision', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    const result = await service.setRestaurantApproval('r1', false, 'لا');

    expect(result.ok).toBe(false);
    expect(calls.approvals).toHaveLength(0);
  });

  it('clamps the audit limit to the maximum page size', async () => {
    let requested = 0;
    const { gateway } = createFakeGateway({
      listAudit: async (_cityId, query) => {
        requested = query.limit;
        return [];
      },
    });
    const service = createAdminService({ gateway });

    await service.loadAudit('c1', 5000);

    expect(requested).toBe(200);
  });

  it('forwards a feature flag toggle with its scope', async () => {
    const { gateway, calls } = createFakeGateway();
    const service = createAdminService({ gateway });

    await service.setSetting('orders.coupon_enabled', 'c1', false);

    expect(calls.settings).toEqual([['orders.coupon_enabled', 'c1', false]]);
  });

  it('exposes every action as a result, never a throw', async () => {
    const { gateway } = createFakeGateway({
      setCityActive: async () => {
        throw new Error('boom');
      },
    });
    const service = createAdminService({ gateway });

    const result = await service.setCityActive('c1', false);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('unexpected');
  });
});
