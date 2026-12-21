/** Domain types for the admin console (P7). Money is always piastres (ADR-0008). */

export type PlatformRole = 'admin' | 'super_admin';

export interface AdminIdentity {
  readonly userId: string;
  readonly role: PlatformRole;
  /** Null for a super admin: the whole platform is in scope. */
  readonly cityId: string | null;
}

export interface CityRow {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly isActive: boolean;
}

export interface ZoneRow {
  readonly id: string;
  readonly cityId: string;
  readonly nameAr: string;
  readonly feePiastres: number;
  readonly minOrderPiastres: number;
  readonly etaMinMinutes: number;
  readonly etaMaxMinutes: number;
  readonly isActive: boolean;
  readonly hasBoundary: boolean;
}

export type RestaurantStatus = 'draft' | 'pending' | 'active' | 'suspended' | 'archived';

export interface RestaurantRow {
  readonly id: string;
  readonly cityId: string;
  readonly nameAr: string;
  readonly status: RestaurantStatus;
  readonly isAcceptingOrders: boolean;
}

export type CouponType = 'percent' | 'fixed';

export interface CouponRow {
  readonly id: string;
  readonly cityId: string;
  readonly code: string;
  readonly type: CouponType;
  readonly value: number;
  readonly minOrderPiastres: number;
  readonly maxDiscountPiastres: number | null;
  readonly startsAt: string;
  readonly endsAt: string | null;
  readonly usageLimitTotal: number | null;
  readonly usageLimitPerUser: number | null;
  readonly isActive: boolean;
}

export interface SettingRow {
  readonly key: string;
  readonly cityId: string | null;
  readonly value: unknown;
}

export interface AuditRow {
  readonly id: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly cityId: string | null;
  readonly actorName: string | null;
  readonly createdAt: string;
}

export type MonitoredOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export interface MonitoredOrder {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: MonitoredOrderStatus;
  readonly cityId: string;
  readonly restaurantName: string;
  readonly totalPiastres: number;
  readonly placedAt: string;
}

export interface CityStats {
  readonly days: number;
  readonly ordersTotal: number;
  readonly ordersDelivered: number;
  readonly ordersCancelled: number;
  readonly ordersActive: number;
  readonly gmvPiastres: number;
  readonly avgBasketPiastres: number;
  readonly activeRestaurants: number;
  readonly pendingRestaurants: number;
  readonly activeZones: number;
  readonly activeCoupons: number;
}

export interface UsageSnapshot {
  readonly capturedOn: string;
  readonly metric: string;
  readonly value: number;
  readonly thresholdPct: number | null;
}

export interface ManagedUser {
  readonly id: string;
  readonly fullName: string;
  readonly phone: string | null;
  readonly isBlocked: boolean;
  readonly roles: readonly PlatformRole[];
}

export interface ZoneInput {
  readonly id: string | null;
  readonly cityId: string;
  readonly nameAr: string;
  readonly feePiastres: number;
  readonly minOrderPiastres: number;
  readonly etaMinMinutes: number;
  readonly etaMaxMinutes: number;
  readonly isActive: boolean;
  readonly boundaryGeojson?: unknown;
}

export interface CouponInput {
  readonly id: string | null;
  readonly cityId: string;
  readonly code: string;
  readonly type: CouponType;
  readonly value: number;
  readonly minOrderPiastres: number;
  readonly maxDiscountPiastres: number | null;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly usageLimitTotal: number | null;
  readonly usageLimitPerUser: number | null;
  readonly isActive: boolean;
}

/** Feature flags the console may switch. The database allow-list is the contract. */
export interface FeatureFlagDefinition {
  readonly key: string;
  readonly kind: 'boolean' | 'number';
  readonly defaultValue: boolean | number;
}

export const FEATURE_FLAGS: readonly FeatureFlagDefinition[] = [
  { key: 'orders.coupon_enabled', kind: 'boolean', defaultValue: true },
  { key: 'orders.push_enabled', kind: 'boolean', defaultValue: false },
  { key: 'catalog.search_enabled', kind: 'boolean', defaultValue: true },
  { key: 'ui.customer_home_v2', kind: 'boolean', defaultValue: false },
  { key: 'ui.show_promotions', kind: 'boolean', defaultValue: true },
  { key: 'orders.rate_limit_per_minute', kind: 'number', defaultValue: 5 },
  { key: 'orders.max_active_per_customer', kind: 'number', defaultValue: 5 },
];
