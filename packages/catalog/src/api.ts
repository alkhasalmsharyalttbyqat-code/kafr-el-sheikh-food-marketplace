import {
  catalogFailure,
  catalogSuccess,
  type CatalogErrorCode,
  type CatalogResult,
} from './errors';
import {
  buildCityListInput,
  cityNextCursorOf,
  parseCityRestaurants,
  type CityListInput,
  type CityPage,
} from './cityRestaurants';
import { parseLocationRows, type LocationDirectory } from './locations';
import { parsePublicRestaurant, type PublicRestaurant } from './publicRestaurant';
import {
  buildSearchInput,
  nextCursorOf,
  parseSearchRows,
  type SearchInput,
  type SearchPage,
} from './search';
import {
  deliveryZonesSchema,
  menuCategoryInputSchema,
  menuItemInputSchema,
  openingHoursSchema,
  optionGroupInputSchema,
  slugSchema,
} from './validation';

export interface CatalogGateway {
  searchCatalog(input: SearchInput): Promise<unknown>;
  listPublicLocations(): Promise<unknown>;
  listCityRestaurants(input: CityListInput): Promise<unknown>;
  getPublicRestaurant(slug: string): Promise<unknown>;
  insertRow(table: string, row: Record<string, unknown>): Promise<unknown>;
  updateRow(table: string, id: string, patch: Record<string, unknown>): Promise<unknown>;
  deleteRow(table: string, id: string): Promise<unknown>;
  replaceRows(
    table: string,
    restaurantId: string,
    rows: Record<string, unknown>[],
  ): Promise<unknown>;
  setAccepting(restaurantId: string, accepting: boolean): Promise<unknown>;
  approveRestaurant(restaurantId: string, approve: boolean, note: string | null): Promise<unknown>;
}

const CODE_MAP: Readonly<Record<string, CatalogErrorCode>> = {
  '42501': 'forbidden',
  '23505': 'conflict',
  '23514': 'invalid_input',
  '22023': 'invalid_input',
  '22P02': 'invalid_input',
  '22001': 'invalid_input',
  '23503': 'invalid_input',
  P0002: 'not_found',
  PGRST116: 'not_found',
  over_request_rate_limit: 'rate_limited',
  rate_limited: 'rate_limited',
};

interface ErrorShape {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly status?: unknown;
}

export function mapGatewayError(error: unknown): CatalogErrorCode {
  if (typeof error === 'string') {
    if (/CURSOR_INVALID/i.test(error)) return 'invalid_cursor';
    const mapped = CODE_MAP[error];
    if (mapped) return mapped;
    if (/fetch|network/i.test(error)) return 'network';
    return 'unexpected';
  }

  const shape = error as ErrorShape | null;
  const message = typeof shape?.message === 'string' ? shape.message : '';

  // The database tags several distinct failures with 22023, so the message is
  // the only way to tell a stale cursor from a bad zone.
  if (/CURSOR_INVALID/i.test(message)) return 'invalid_cursor';
  if (/ZONE_INVALID|CITY_REQUIRED/i.test(message)) return 'invalid_input';

  const code = typeof shape?.code === 'string' ? shape.code : null;
  if (code) {
    const mapped = CODE_MAP[code];
    if (mapped) return mapped;
  }

  if (/failed to fetch|networkerror|fetch failed|timeout/i.test(message)) return 'network';

  return 'unexpected';
}

async function call<T>(operation: () => Promise<T>): Promise<CatalogResult<T>> {
  try {
    return catalogSuccess(await operation());
  } catch (error) {
    return catalogFailure(mapGatewayError(error));
  }
}

export function createCatalogService(gateway: CatalogGateway) {
  return {
    async search(raw: {
      query?: unknown;
      cityId?: unknown;
      limit?: unknown;
      cursor?: unknown;
    }): Promise<CatalogResult<SearchPage>> {
      const input = buildSearchInput(raw);
      if (!input.ok) return input;

      const response = await call(() => gateway.searchCatalog(input.data));
      if (!response.ok) return response;

      const rows = parseSearchRows(response.data);
      if (!rows.ok) return rows;

      return catalogSuccess({
        rows: rows.data,
        nextCursor: nextCursorOf(rows.data, input.data.limit),
      });
    },

    async cityPage(raw: {
      cityId?: unknown;
      zoneId?: unknown;
      limit?: unknown;
      cursor?: unknown;
    }): Promise<CatalogResult<CityPage>> {
      const input = buildCityListInput(raw);
      if (!input.ok) return input;

      const response = await call(() => gateway.listCityRestaurants(input.data));
      if (!response.ok) return response;

      const rows = parseCityRestaurants(response.data);
      if (!rows.ok) return rows;

      return catalogSuccess({
        rows: rows.data,
        nextCursor: cityNextCursorOf(rows.data),
      });
    },

    async locations(): Promise<CatalogResult<LocationDirectory>> {
      const response = await call(() => gateway.listPublicLocations());
      if (!response.ok) return response;
      return parseLocationRows(response.data);
    },

    async publicPage(slug: string): Promise<CatalogResult<PublicRestaurant | null>> {
      const parsedSlug = slugSchema.safeParse(slug);
      if (!parsedSlug.success) return catalogFailure('invalid_slug');

      const response = await call(() => gateway.getPublicRestaurant(parsedSlug.data));
      if (!response.ok) return response;

      return parsePublicRestaurant(response.data);
    },

    async createCategory(raw: unknown): Promise<CatalogResult<{ id: string }>> {
      const parsed = menuCategoryInputSchema.safeParse(raw);
      if (!parsed.success) return catalogFailure('invalid_input');

      const response = await call(() => gateway.insertRow('menu_categories', { ...parsed.data }));
      if (!response.ok) return response;

      const id = (response.data as { id?: unknown } | null)?.id;
      if (typeof id !== 'string') return catalogFailure('unexpected');
      return catalogSuccess({ id });
    },

    async createMenuItem(raw: unknown): Promise<CatalogResult<{ id: string }>> {
      const parsed = menuItemInputSchema.safeParse(raw);
      if (!parsed.success) return catalogFailure('invalid_input');

      const response = await call(() => gateway.insertRow('menu_items', { ...parsed.data }));
      if (!response.ok) return response;

      const id = (response.data as { id?: unknown } | null)?.id;
      if (typeof id !== 'string') return catalogFailure('unexpected');
      return catalogSuccess({ id });
    },

    async updateMenuItem(id: string, patch: unknown): Promise<CatalogResult<{ id: string }>> {
      const parsed = menuItemInputSchema.partial().safeParse(patch);
      if (!parsed.success) return catalogFailure('invalid_input');

      const response = await call(() => gateway.updateRow('menu_items', id, { ...parsed.data }));
      if (!response.ok) return response;
      return catalogSuccess({ id });
    },

    async deleteMenuItem(id: string): Promise<CatalogResult<{ id: string }>> {
      const response = await call(() => gateway.deleteRow('menu_items', id));
      if (!response.ok) return response;
      return catalogSuccess({ id });
    },

    async createOptionGroup(raw: unknown): Promise<CatalogResult<{ id: string }>> {
      const parsed = optionGroupInputSchema.safeParse(raw);
      if (!parsed.success) return catalogFailure('invalid_input');

      const response = await call(() => gateway.insertRow('option_groups', { ...parsed.data }));
      if (!response.ok) return response;

      const id = (response.data as { id?: unknown } | null)?.id;
      if (typeof id !== 'string') return catalogFailure('unexpected');
      return catalogSuccess({ id });
    },

    async saveOpeningHours(
      restaurantId: string,
      raw: unknown,
    ): Promise<CatalogResult<{ count: number }>> {
      const parsed = openingHoursSchema.safeParse(raw);
      if (!parsed.success) return catalogFailure('invalid_input');

      const rows = parsed.data.map((hour) => ({
        restaurant_id: restaurantId,
        day_of_week: hour.day_of_week,
        is_closed: hour.is_closed,
        open_time: hour.is_closed ? null : hour.open_time,
        close_time: hour.is_closed ? null : hour.close_time,
      }));

      const response = await call(() =>
        gateway.replaceRows('restaurant_hours', restaurantId, rows),
      );
      if (!response.ok) return response;
      return catalogSuccess({ count: rows.length });
    },

    async saveDeliveryZones(
      restaurantId: string,
      raw: unknown,
    ): Promise<CatalogResult<{ count: number }>> {
      const parsed = deliveryZonesSchema.safeParse(raw);
      if (!parsed.success) return catalogFailure('invalid_input');

      const rows = parsed.data.map((zone) => ({
        restaurant_id: restaurantId,
        zone_id: zone.zone_id,
        delivery_fee_piastres: zone.delivery_fee_piastres,
        min_order_piastres: zone.min_order_piastres,
        eta_minutes: zone.eta_minutes,
      }));

      const response = await call(() =>
        gateway.replaceRows('restaurant_delivery_zones', restaurantId, rows),
      );
      if (!response.ok) return response;
      return catalogSuccess({ count: rows.length });
    },

    async setAccepting(
      restaurantId: string,
      accepting: boolean,
    ): Promise<CatalogResult<{ is_accepting_orders: boolean }>> {
      const response = await call(() => gateway.setAccepting(restaurantId, accepting));
      if (!response.ok) return response;

      const value = (response.data as { is_accepting_orders?: unknown } | null)
        ?.is_accepting_orders;
      if (typeof value !== 'boolean') return catalogFailure('unexpected');
      return catalogSuccess({ is_accepting_orders: value });
    },

    async approveRestaurant(
      restaurantId: string,
      approve: boolean,
      note: string | null,
    ): Promise<CatalogResult<{ status: string; changed: boolean }>> {
      const response = await call(() => gateway.approveRestaurant(restaurantId, approve, note));
      if (!response.ok) return response;

      const payload = response.data as { status?: unknown; changed?: unknown } | null;
      if (typeof payload?.status !== 'string' || typeof payload.changed !== 'boolean') {
        return catalogFailure('unexpected');
      }
      return catalogSuccess({ status: payload.status, changed: payload.changed });
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
