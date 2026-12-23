import type { AdminGateway, AuditQuery } from '../service';
import type {
  AdminIdentity,
  AuditRow,
  CityRow,
  CityStats,
  CouponInput,
  CouponRow,
  MonitoredOrder,
  MonitoredOrderStatus,
  PlatformRole,
  RestaurantRow,
  RestaurantStatus,
  SettingRow,
  UsageSnapshot,
  ZoneInput,
  ZoneRow,
} from '../types';

export interface RawError {
  readonly code?: string | null;
  readonly message?: string | null;
}

export interface QueryResult {
  readonly data: unknown;
  readonly error: RawError | null;
}

interface FilterChainLike extends PromiseLike<QueryResult> {
  eq(column: string, value: string): FilterChainLike;
  is(column: string, value: null): FilterChainLike;
  order(column: string, options?: { ascending?: boolean }): FilterChainLike;
  limit(count: number): FilterChainLike;
  maybeSingle(): PromiseLike<QueryResult>;
}

interface FromLike {
  select(columns?: string): FilterChainLike;
}

/** Structural subset of supabase-js, so the package keeps no runtime dependency. */
export interface SupabaseAdminLike {
  from(table: string): FromLike;
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<QueryResult>;
}

export class AdminGatewayError extends Error {
  readonly code: string | null;

  constructor(error: RawError | null) {
    super(error?.message ?? 'admin gateway error');
    this.name = 'AdminGatewayError';
    this.code = error?.code ?? null;
  }
}

function unwrap(result: QueryResult): unknown {
  if (result.error !== null && result.error !== undefined) {
    throw new AdminGatewayError(result.error);
  }
  return result.data;
}

function rows(result: QueryResult): readonly Record<string, unknown>[] {
  const data = unwrap(result);
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function number(value: unknown): number {
  return typeof value === 'number' ? value : Number(value ?? 0);
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : number(value);
}

function boolean(value: unknown): boolean {
  return value === true;
}

function toCity(row: Record<string, unknown>): CityRow {
  return {
    id: text(row['id']),
    code: text(row['code']),
    nameAr: text(row['name_ar']),
    isActive: boolean(row['is_active']),
  };
}

function toZone(row: Record<string, unknown>): ZoneRow {
  return {
    id: text(row['id']),
    cityId: text(row['city_id']),
    nameAr: text(row['name_ar']),
    feePiastres: number(row['delivery_fee_piastres']),
    minOrderPiastres: number(row['min_order_piastres']),
    etaMinMinutes: number(row['eta_min_minutes']),
    etaMaxMinutes: number(row['eta_max_minutes']),
    isActive: boolean(row['is_active']),
    hasBoundary: row['boundary'] !== null && row['boundary'] !== undefined,
  };
}

const RESTAURANT_STATUSES: readonly RestaurantStatus[] = [
  'draft',
  'pending',
  'active',
  'suspended',
  'archived',
];

function toRestaurant(row: Record<string, unknown>): RestaurantRow {
  const status = text(row['status']);
  return {
    id: text(row['id']),
    cityId: text(row['city_id']),
    nameAr: text(row['name_ar']),
    status: RESTAURANT_STATUSES.includes(status as RestaurantStatus)
      ? (status as RestaurantStatus)
      : 'draft',
    isAcceptingOrders: boolean(row['is_accepting_orders']),
  };
}

function toCoupon(row: Record<string, unknown>): CouponRow {
  return {
    id: text(row['id']),
    cityId: text(row['city_id']),
    code: text(row['code']),
    type: text(row['type']) === 'fixed' ? 'fixed' : 'percent',
    value: number(row['value']),
    minOrderPiastres: number(row['min_order_piastres']),
    maxDiscountPiastres: nullableNumber(row['max_discount_piastres']),
    startsAt: text(row['starts_at']),
    endsAt: nullableText(row['ends_at']),
    usageLimitTotal: nullableNumber(row['usage_limit_total']),
    usageLimitPerUser: nullableNumber(row['usage_limit_per_user']),
    isActive: boolean(row['is_active']),
  };
}

const ORDER_STATUSES: readonly MonitoredOrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'rejected',
];

function toOrder(row: Record<string, unknown>): MonitoredOrder {
  const status = text(row['status']);
  const restaurant = row['restaurants'];
  const restaurantName =
    typeof restaurant === 'object' && restaurant !== null
      ? text((restaurant as Record<string, unknown>)['name_ar'])
      : '';
  return {
    id: text(row['id']),
    orderNumber: text(row['order_number']),
    status: ORDER_STATUSES.includes(status as MonitoredOrderStatus)
      ? (status as MonitoredOrderStatus)
      : 'pending',
    cityId: text(row['city_id']),
    restaurantName,
    totalPiastres: number(row['total_piastres']),
    placedAt: text(row['placed_at']),
  };
}

function toAudit(row: Record<string, unknown>): AuditRow {
  const actor = row['profiles'];
  const actorName =
    typeof actor === 'object' && actor !== null
      ? nullableText((actor as Record<string, unknown>)['full_name'])
      : null;
  return {
    id: text(row['id']),
    action: text(row['action']),
    entityType: text(row['entity_type']),
    entityId: nullableText(row['entity_id']),
    cityId: nullableText(row['city_id']),
    actorName,
    createdAt: text(row['created_at']),
  };
}

function toStats(value: unknown): CityStats {
  const row = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    days: number(row['days']),
    ordersTotal: number(row['orders_total']),
    ordersDelivered: number(row['orders_delivered']),
    ordersCancelled: number(row['orders_cancelled']),
    ordersActive: number(row['orders_active']),
    gmvPiastres: number(row['gmv_piastres']),
    avgBasketPiastres: number(row['avg_basket_piastres']),
    activeRestaurants: number(row['active_restaurants']),
    pendingRestaurants: number(row['pending_restaurants']),
    activeZones: number(row['active_zones']),
    activeCoupons: number(row['active_coupons']),
  };
}

function toUsage(value: unknown): readonly UsageSnapshot[] {
  if (!Array.isArray(value)) return [];
  return (value as Record<string, unknown>[]).map((row) => ({
    capturedOn: text(row['captured_on']),
    metric: text(row['metric']),
    value: number(row['value']),
    thresholdPct: nullableNumber(row['threshold_pct']),
  }));
}

function toSettings(result: QueryResult): readonly SettingRow[] {
  return rows(result).map((row) => ({
    key: text(row['key']),
    cityId: nullableText(row['city_id']),
    value: row['value'],
  }));
}

/**
 * The console never reads a row it could not act on: every query is scoped to the
 * admin's city (RLS enforces the same rule server-side), and writes go through RPCs.
 */
export function createSupabaseAdminGateway(
  client: SupabaseAdminLike,
  options: { readonly userId: string },
): AdminGateway {
  const { userId } = options;

  async function identity(): Promise<AdminIdentity> {
    const result = await client
      .from('user_platform_roles')
      .select('role, city_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    const row = unwrap(result) as Record<string, unknown> | null;
    if (row === null) throw new AdminGatewayError({ message: 'FORBIDDEN' });
    const role = text(row['role']);
    if (role !== 'admin' && role !== 'super_admin') {
      throw new AdminGatewayError({ message: 'FORBIDDEN' });
    }
    return { userId, role: role as PlatformRole, cityId: nullableText(row['city_id']) };
  }

  return {
    loadIdentity: identity,

    async listCities() {
      return rows(
        await client.from('cities').select('id, code, name_ar, is_active').order('code'),
      ).map(toCity);
    },

    async listZones(cityId) {
      return rows(
        await client
          .from('coverage_zones')
          .select(
            'id, city_id, name_ar, delivery_fee_piastres, min_order_piastres, eta_min_minutes, eta_max_minutes, is_active, boundary',
          )
          .eq('city_id', cityId)
          .order('name_ar'),
      ).map(toZone);
    },

    async listRestaurants(cityId) {
      return rows(
        await client
          .from('restaurants')
          .select('id, city_id, name_ar, status, is_accepting_orders')
          .eq('city_id', cityId)
          .is('deleted_at', null)
          .order('name_ar'),
      ).map(toRestaurant);
    },

    async listOrders(cityId, limit) {
      return rows(
        await client
          .from('orders')
          .select(
            'id, order_number, status, city_id, total_piastres, placed_at, restaurants(name_ar)',
          )
          .eq('city_id', cityId)
          .order('placed_at', { ascending: false })
          .limit(limit),
      ).map(toOrder);
    },

    async listCoupons(cityId) {
      return rows(
        await client
          .from('coupons')
          .select(
            'id, city_id, code, type, value, min_order_piastres, max_discount_piastres, starts_at, ends_at, usage_limit_total, usage_limit_per_user, is_active',
          )
          .eq('city_id', cityId)
          .order('code'),
      ).map(toCoupon);
    },

    async listSettings(cityId) {
      const platform = toSettings(
        await client.from('settings').select('key, city_id, value').is('city_id', null),
      );
      if (cityId === null) return platform;
      const scoped = toSettings(
        await client.from('settings').select('key, city_id, value').eq('city_id', cityId),
      );
      return [...platform, ...scoped];
    },

    async listAudit(cityId, query: AuditQuery) {
      const base = client
        .from('audit_log')
        .select('id, action, entity_type, entity_id, city_id, created_at, profiles(full_name)');
      const filtered = cityId === null ? base : base.eq('city_id', cityId);
      return rows(await filtered.order('created_at', { ascending: false }).limit(query.limit)).map(
        toAudit,
      );
    },

    async listUsers(cityId) {
      const profiles = rows(
        await client
          .from('profiles')
          .select('id, full_name, phone, is_blocked')
          .order('full_name')
          .limit(100),
      );
      const roles = rows(
        await client.from('user_platform_roles').select('user_id, role, city_id').limit(500),
      );
      return profiles.map((profile) => {
        const id = text(profile['id']);
        const scoped = roles.filter((role) => {
          if (text(role['user_id']) !== id) return false;
          const roleCity = nullableText(role['city_id']);
          return roleCity === null || roleCity === cityId;
        });
        return {
          id,
          fullName: text(profile['full_name']),
          phone: nullableText(profile['phone']),
          isBlocked: boolean(profile['is_blocked']),
          roles: scoped
            .map((role) => text(role['role']))
            .filter((role): role is PlatformRole => role === 'admin' || role === 'super_admin'),
        };
      });
    },

    async loadStats(cityId, days) {
      return toStats(
        unwrap(await client.rpc('admin_city_stats', { p_city: cityId, p_days: days })),
      );
    },

    async loadUsage() {
      return toUsage(unwrap(await client.rpc('admin_usage_snapshots', { p_limit: 30 })));
    },

    async saveZone(input: ZoneInput) {
      unwrap(
        await client.rpc('admin_save_zone', {
          p_zone: input.id,
          p_city: input.cityId,
          p_name_ar: input.nameAr,
          p_fee_piastres: input.feePiastres,
          p_min_order_piastres: input.minOrderPiastres,
          p_eta_min_minutes: input.etaMinMinutes,
          p_eta_max_minutes: input.etaMaxMinutes,
          p_is_active: input.isActive,
          p_boundary_geojson: input.boundaryGeojson ?? null,
        }),
      );
    },

    async setZoneActive(zoneId, isActive) {
      unwrap(await client.rpc('admin_set_zone_active', { p_zone: zoneId, p_active: isActive }));
    },

    async saveCoupon(input: CouponInput) {
      unwrap(
        await client.rpc('admin_save_coupon', {
          p_coupon: input.id,
          p_city: input.cityId,
          p_code: input.code,
          p_type: input.type,
          p_value: input.value,
          p_min_order_piastres: input.minOrderPiastres,
          p_max_discount_piastres: input.maxDiscountPiastres,
          p_starts_at: input.startsAt,
          p_ends_at: input.endsAt,
          p_usage_limit_total: input.usageLimitTotal,
          p_usage_limit_per_user: input.usageLimitPerUser,
          p_is_active: input.isActive,
        }),
      );
    },

    async setCouponActive(couponId, isActive) {
      unwrap(
        await client.rpc('admin_set_coupon_active', { p_coupon: couponId, p_active: isActive }),
      );
    },

    async setCityActive(cityId, isActive) {
      unwrap(await client.rpc('admin_set_city_active', { p_city: cityId, p_active: isActive }));
    },

    async setSetting(key, cityId, value) {
      unwrap(await client.rpc('admin_set_setting', { p_key: key, p_city: cityId, p_value: value }));
    },

    async setRestaurantApproval(restaurantId, approve, note) {
      unwrap(
        await client.rpc('admin_approve_restaurant', {
          p_restaurant: restaurantId,
          p_approve: approve,
          p_note: note,
        }),
      );
    },

    async setOrderStatus(orderId, status, note) {
      unwrap(
        await client.rpc('update_order_status', {
          p_order: orderId,
          p_status: status,
          p_note: note,
        }),
      );
    },

    async setUserBlocked(userIdToBlock, isBlocked) {
      unwrap(
        await client.rpc('admin_set_blocked', { p_user: userIdToBlock, p_blocked: isBlocked }),
      );
    },
  };
}
