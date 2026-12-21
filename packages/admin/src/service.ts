import { errorMessageAr, mapGatewayError, type AdminErrorCode } from './errors';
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
} from './types';

export interface AdminSuccess<T> {
  readonly ok: true;
  readonly data: T;
}

export interface AdminFailure {
  readonly ok: false;
  readonly code: AdminErrorCode;
  readonly messageAr: string;
}

export type AdminResult<T> = AdminSuccess<T> | AdminFailure;

export interface AuditQuery {
  readonly limit: number;
}

/** Everything the console needs from the backend, in one seam. */
export interface AdminGateway {
  loadIdentity(): Promise<AdminIdentity>;
  listCities(): Promise<readonly CityRow[]>;
  listZones(cityId: string): Promise<readonly ZoneRow[]>;
  listRestaurants(cityId: string): Promise<readonly RestaurantRow[]>;
  listOrders(cityId: string, limit: number): Promise<readonly MonitoredOrder[]>;
  listCoupons(cityId: string): Promise<readonly CouponRow[]>;
  listSettings(cityId: string | null): Promise<readonly SettingRow[]>;
  listAudit(cityId: string | null, query: AuditQuery): Promise<readonly AuditRow[]>;
  listUsers(cityId: string): Promise<readonly ManagedUser[]>;
  loadStats(cityId: string, days: number): Promise<CityStats>;
  loadUsage(): Promise<readonly UsageSnapshot[]>;

  saveZone(input: ZoneInput): Promise<void>;
  setZoneActive(zoneId: string, isActive: boolean): Promise<void>;
  saveCoupon(input: CouponInput): Promise<void>;
  setCouponActive(couponId: string, isActive: boolean): Promise<void>;
  setCityActive(cityId: string, isActive: boolean): Promise<void>;
  setSetting(key: string, cityId: string | null, value: unknown): Promise<void>;
  setRestaurantApproval(restaurantId: string, approve: boolean, note: string | null): Promise<void>;
  setOrderStatus(orderId: string, status: string, note: string | null): Promise<void>;
  setUserBlocked(userId: string, isBlocked: boolean): Promise<void>;
}

export interface AdminService {
  loadIdentity(): Promise<AdminResult<AdminIdentity>>;
  loadCities(): Promise<AdminResult<readonly CityRow[]>>;
  loadZones(cityId: string): Promise<AdminResult<readonly ZoneRow[]>>;
  loadRestaurants(cityId: string): Promise<AdminResult<readonly RestaurantRow[]>>;
  loadOrders(cityId: string, limit?: number): Promise<AdminResult<readonly MonitoredOrder[]>>;
  loadCoupons(cityId: string): Promise<AdminResult<readonly CouponRow[]>>;
  loadSettings(cityId: string | null): Promise<AdminResult<readonly SettingRow[]>>;
  loadAudit(cityId: string | null, limit?: number): Promise<AdminResult<readonly AuditRow[]>>;
  loadUsers(cityId: string): Promise<AdminResult<readonly ManagedUser[]>>;
  loadStats(cityId: string, days?: number): Promise<AdminResult<CityStats>>;
  loadUsage(): Promise<AdminResult<readonly UsageSnapshot[]>>;

  saveZone(input: ZoneInput): Promise<AdminResult<null>>;
  setZoneActive(zoneId: string, isActive: boolean): Promise<AdminResult<null>>;
  saveCoupon(input: CouponInput): Promise<AdminResult<null>>;
  setCouponActive(couponId: string, isActive: boolean): Promise<AdminResult<null>>;
  setCityActive(cityId: string, isActive: boolean): Promise<AdminResult<null>>;
  setSetting(key: string, cityId: string | null, value: unknown): Promise<AdminResult<null>>;
  setRestaurantApproval(
    restaurantId: string,
    approve: boolean,
    note?: string | null,
  ): Promise<AdminResult<null>>;
  setOrderStatus(orderId: string, status: string, note?: string | null): Promise<AdminResult<null>>;
  setUserBlocked(userId: string, isBlocked: boolean): Promise<AdminResult<null>>;
}

export const MIN_REASON_LENGTH = 3;
export const MAX_AUDIT_LIMIT = 200;

export function failure(code: AdminErrorCode): AdminFailure {
  return { ok: false, code, messageAr: errorMessageAr(code) };
}

export function createAdminService(options: { readonly gateway: AdminGateway }): AdminService {
  const { gateway } = options;

  async function guard<T>(work: () => Promise<T>): Promise<AdminResult<T>> {
    try {
      return { ok: true, data: await work() };
    } catch (error) {
      return failure(mapGatewayError(error as { code?: string; message?: string }));
    }
  }

  async function action(work: () => Promise<void>): Promise<AdminResult<null>> {
    return guard(async () => {
      await work();
      return null;
    });
  }

  return {
    loadIdentity: () => guard(() => gateway.loadIdentity()),
    loadCities: () => guard(() => gateway.listCities()),
    loadZones: (cityId) => guard(() => gateway.listZones(cityId)),
    loadRestaurants: (cityId) => guard(() => gateway.listRestaurants(cityId)),
    loadOrders: (cityId, limit = 50) => guard(() => gateway.listOrders(cityId, limit)),
    loadCoupons: (cityId) => guard(() => gateway.listCoupons(cityId)),
    loadSettings: (cityId) => guard(() => gateway.listSettings(cityId)),
    loadAudit: (cityId, limit = 50) =>
      guard(() => gateway.listAudit(cityId, { limit: Math.min(limit, MAX_AUDIT_LIMIT) })),
    loadUsers: (cityId) => guard(() => gateway.listUsers(cityId)),
    loadStats: (cityId, days = 7) => guard(() => gateway.loadStats(cityId, days)),
    loadUsage: () => guard(() => gateway.loadUsage()),

    saveZone: (input) =>
      action(async () => {
        if (input.nameAr.trim().length < 2) throw { message: 'ZONE_NAME_INVALID' };
        await gateway.saveZone({ ...input, nameAr: input.nameAr.trim() });
      }),

    setZoneActive: (zoneId, isActive) => action(() => gateway.setZoneActive(zoneId, isActive)),

    saveCoupon: (input) =>
      action(async () => {
        await gateway.saveCoupon({ ...input, code: input.code.trim().toUpperCase() });
      }),

    setCouponActive: (couponId, isActive) =>
      action(() => gateway.setCouponActive(couponId, isActive)),

    setCityActive: (cityId, isActive) => action(() => gateway.setCityActive(cityId, isActive)),

    setSetting: (key, cityId, value) => action(() => gateway.setSetting(key, cityId, value)),

    setRestaurantApproval: (restaurantId, approve, note = null) =>
      action(async () => {
        const trimmed = note?.trim() ?? '';
        if (trimmed !== '' && trimmed.length < MIN_REASON_LENGTH) {
          throw { message: 'NOTE_INVALID' };
        }
        await gateway.setRestaurantApproval(restaurantId, approve, trimmed === '' ? null : trimmed);
      }),

    setOrderStatus: (orderId, status, note = null) =>
      action(() => gateway.setOrderStatus(orderId, status, note?.trim() ?? null)),

    setUserBlocked: (userId, isBlocked) => action(() => gateway.setUserBlocked(userId, isBlocked)),
  };
}
