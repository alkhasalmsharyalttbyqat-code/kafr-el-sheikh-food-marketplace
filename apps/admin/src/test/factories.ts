import { createAdminService, type AdminGateway, type AdminService } from '@kfs/admin';

export const CITY_ID = '11111111-1111-1111-1111-111111111111';

export const sampleZone = {
  id: '22222222-2222-2222-2222-222222222222',
  cityId: CITY_ID,
  nameAr: 'وسط المدينة',
  feePiastres: 1500,
  minOrderPiastres: 3000,
  etaMinMinutes: 15,
  etaMaxMinutes: 45,
  isActive: true,
  hasBoundary: false,
} as const;

export const sampleRestaurant = {
  id: '33333333-3333-3333-3333-333333333333',
  cityId: CITY_ID,
  nameAr: 'كشري كفر الشيخ',
  status: 'pending',
  isAcceptingOrders: false,
} as const;

export const sampleCoupon = {
  id: '44444444-4444-4444-4444-444444444444',
  cityId: CITY_ID,
  code: 'KFS20',
  type: 'percent',
  value: 20,
  minOrderPiastres: 5000,
  maxDiscountPiastres: 3000,
  startsAt: '2027-01-01T00:00:00Z',
  endsAt: null,
  usageLimitTotal: null,
  usageLimitPerUser: null,
  isActive: true,
} as const;

export const sampleOrder = {
  id: '55555555-5555-5555-5555-555555555555',
  orderNumber: 'KFS-0001',
  status: 'confirmed',
  cityId: CITY_ID,
  restaurantName: 'كشري كفر الشيخ',
  totalPiastres: 12500,
  placedAt: '2026-12-20T12:00:00Z',
} as const;

export interface GatewaySpy {
  readonly zones: unknown[];
  readonly approvals: unknown[];
  readonly settings: unknown[];
  readonly coupons: unknown[];
  readonly orderStatuses: unknown[];
}

export function createFakeGateway(overrides: Partial<AdminGateway> = {}) {
  const spy: GatewaySpy = {
    zones: [],
    approvals: [],
    settings: [],
    coupons: [],
    orderStatuses: [],
  };

  const gateway: AdminGateway = {
    loadIdentity: async () => ({ userId: 'admin-1', role: 'admin', cityId: CITY_ID }),
    listCities: async () => [{ id: CITY_ID, code: 'KFS', nameAr: 'كفر الشيخ', isActive: true }],
    listZones: async () => [sampleZone],
    listRestaurants: async () => [sampleRestaurant],
    listOrders: async () => [sampleOrder],
    listCoupons: async () => [sampleCoupon],
    listSettings: async () => [{ key: 'orders.coupon_enabled', cityId: null, value: true }],
    listAudit: async () => [
      {
        id: '66666666-6666-6666-6666-666666666666',
        action: 'restaurant.approved',
        entityType: 'restaurant',
        entityId: sampleRestaurant.id,
        cityId: CITY_ID,
        actorName: 'منى',
        createdAt: '2026-12-20T10:00:00Z',
      },
    ],
    listUsers: async () => [
      { id: 'user-1', fullName: 'أحمد', phone: '+201000000000', isBlocked: false, roles: [] },
    ],
    loadStats: async (_cityId, days) => ({
      days,
      ordersTotal: 12,
      ordersDelivered: 9,
      ordersCancelled: 1,
      ordersActive: 2,
      gmvPiastres: 150000,
      avgBasketPiastres: 12500,
      activeRestaurants: 4,
      pendingRestaurants: 2,
      activeZones: 3,
      activeCoupons: 1,
    }),
    loadUsage: async () => [
      { capturedOn: '2026-12-20', metric: 'db_size_mb', value: 120, thresholdPct: 24 },
    ],
    saveZone: async (input) => {
      spy.zones.push(input);
    },
    setZoneActive: async () => undefined,
    saveCoupon: async (input) => {
      spy.coupons.push(input);
    },
    setCouponActive: async () => undefined,
    setCityActive: async () => undefined,
    setSetting: async (key, cityId, value) => {
      spy.settings.push({ key, cityId, value });
    },
    setRestaurantApproval: async (id, approve, note) => {
      spy.approvals.push({ id, approve, note });
    },
    setOrderStatus: async (id, status, note) => {
      spy.orderStatuses.push({ id, status, note });
    },
    setUserBlocked: async () => undefined,
    ...overrides,
  };

  return { gateway, spy };
}

export function createTestService(overrides: Partial<AdminGateway> = {}): {
  service: AdminService;
  spy: GatewaySpy;
} {
  const { gateway, spy } = createFakeGateway(overrides);
  return { service: createAdminService({ gateway }), spy };
}
