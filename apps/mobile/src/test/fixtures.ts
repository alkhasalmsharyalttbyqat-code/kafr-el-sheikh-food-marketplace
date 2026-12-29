import type { CatalogGateway, CityRow } from '@kfs/catalog';

export const CITY_ID = 'b1000000-0000-0000-0000-00000000000a';

export function restaurantRow(overrides: Partial<CityRow> = {}): CityRow {
  return {
    id: 'f1000000-0000-0000-0000-000000000001',
    slug: 'koshary-el-sheikh',
    name_ar: 'كشري الشيخ',
    description_ar: 'كشري وبقوليات',
    logo_url: null,
    cover_url: null,
    min_order_piastres: 5000,
    avg_prep_minutes: 25,
    rating_avg: 4.5,
    rating_count: 12,
    is_accepting_orders: true,
    is_open_now: true,
    has_schedule: true,
    delivery_fee_piastres: 1500,
    zone_min_order_piastres: null,
    eta_minutes: 30,
    next_cursor: null,
    ...overrides,
  };
}

export function fakeGateway(overrides: Partial<CatalogGateway> = {}): CatalogGateway {
  return {
    searchCatalog: async () => [],
    listPublicLocations: async () => locationRows(),
    listCityRestaurants: async () => [],
    getPublicRestaurant: async () => null,
    insertRow: async () => ({ id: restaurantRow().id }),
    updateRow: async () => ({ id: restaurantRow().id }),
    deleteRow: async () => ({ id: restaurantRow().id }),
    replaceRows: async () => [],
    setAccepting: async () => ({ is_accepting_orders: true }),
    approveRestaurant: async () => ({ status: 'active', changed: true }),
    ...overrides,
  };
}

/**
 * A page of `count` distinct restaurants. Like the RPC, only the last row
 * carries a cursor, and only when the caller says another page exists.
 */
export function page(count: number, cursor: string | null = null): CityRow[] {
  return Array.from({ length: count }, (_unused, index) =>
    restaurantRow({
      id: `f1000000-0000-0000-0000-0000000000${String(index + 10)}`,
      slug: `restaurant-${index + 1}`,
      name_ar: `مطعم ${index + 1}`,
      next_cursor: index === count - 1 ? cursor : null,
    }),
  );
}

export const GOVERNORATE_ID = '90000000-0000-0000-0000-000000000001';
export const ZONE_ID = 'b1100000-0000-0000-0000-000000000001';
export const ZONE_ID_2 = 'b1100000-0000-0000-0000-000000000002';

/** Flat rows exactly as list_public_locations returns them. */
export function locationRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    governorate_id: GOVERNORATE_ID,
    governorate_code: 'kafr-el-sheikh',
    governorate_name_ar: 'كفر الشيخ',
    city_id: CITY_ID,
    city_code: 'kafr-el-sheikh',
    city_name_ar: 'كفر الشيخ',
    city_timezone: 'Africa/Cairo',
    city_currency: 'EGP',
    zone_id: ZONE_ID,
    zone_name_ar: 'وسط المدينة',
    delivery_fee_piastres: 1500,
    min_order_piastres: 5000,
    eta_min_minutes: 15,
    eta_max_minutes: 35,
    ...overrides,
  };
}

export function locationRows(): Record<string, unknown>[] {
  return [
    locationRow(),
    locationRow({
      zone_id: ZONE_ID_2,
      zone_name_ar: 'حي الأربعين',
      delivery_fee_piastres: 2000,
      eta_min_minutes: 20,
      eta_max_minutes: 45,
    }),
  ];
}
