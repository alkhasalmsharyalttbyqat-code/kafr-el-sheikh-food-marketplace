import { z } from 'zod';
import { catalogFailure, catalogSuccess, type CatalogResult } from './errors';

export const DEFAULT_CITY_LIMIT = 20;
export const MAX_CITY_LIMIT = 50;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UUID_PATTERN = new RegExp(`^${UUID}$`, 'i');
const CURSOR_PATTERN = /^[0-9a-f]{4,400}$/i;
const MAX_CURSOR_LENGTH = 400;

export interface CityListInput {
  readonly cityId: string;
  readonly zoneId: string | null;
  readonly limit: number;
  readonly cursor: string | null;
}

/** A public restaurant card. Nothing here is private: no phone, no address. */
export interface CityRestaurant {
  readonly id: string;
  readonly slug: string;
  readonly name_ar: string;
  readonly description_ar: string | null;
  readonly logo_url: string | null;
  readonly cover_url: string | null;
  readonly min_order_piastres: number;
  readonly avg_prep_minutes: number;
  readonly rating_avg: number;
  readonly rating_count: number;
  readonly is_accepting_orders: boolean;
  readonly is_open_now: boolean;
  readonly has_schedule: boolean;
  readonly delivery_fee_piastres: number | null;
  readonly zone_min_order_piastres: number | null;
  readonly eta_minutes: number | null;
}

export interface CityPage {
  readonly rows: readonly CityRow[];
  readonly nextCursor: string | null;
}

export function buildCityListInput(raw: {
  cityId?: unknown;
  zoneId?: unknown;
  limit?: unknown;
  cursor?: unknown;
}): CatalogResult<CityListInput> {
  const cityId = raw.cityId;
  if (typeof cityId !== 'string' || !UUID_PATTERN.test(cityId)) {
    return catalogFailure('invalid_input');
  }

  const zoneId = raw.zoneId ?? null;
  if (zoneId !== null && (typeof zoneId !== 'string' || !UUID_PATTERN.test(zoneId))) {
    return catalogFailure('invalid_input');
  }

  const limit = raw.limit === undefined || raw.limit === null ? DEFAULT_CITY_LIMIT : raw.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    return catalogFailure('invalid_limit');
  }

  const cursor = raw.cursor ?? null;
  if (
    cursor !== null &&
    (typeof cursor !== 'string' ||
      cursor.length > MAX_CURSOR_LENGTH ||
      !CURSOR_PATTERN.test(cursor))
  ) {
    return catalogFailure('invalid_cursor');
  }

  return catalogSuccess({
    cityId,
    zoneId,
    limit: Math.min(limit, MAX_CITY_LIMIT),
    cursor,
  });
}

const countSchema = z.union([z.number(), z.string()]).transform((value) => Number(value));
const nullableCountSchema = z
  .union([z.number(), z.string()])
  .nullable()
  .transform((value) => (value === null ? null : Number(value)));

const rowSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1),
  name_ar: z.string().min(1),
  description_ar: z.string().nullable(),
  logo_url: z.string().nullable(),
  cover_url: z.string().nullable(),
  min_order_piastres: countSchema,
  avg_prep_minutes: countSchema,
  rating_avg: countSchema,
  rating_count: countSchema,
  is_accepting_orders: z.boolean(),
  is_open_now: z.boolean(),
  has_schedule: z.boolean(),
  delivery_fee_piastres: nullableCountSchema,
  zone_min_order_piastres: nullableCountSchema,
  eta_minutes: nullableCountSchema,
  // Set on the last row of a page only when another page exists.
  next_cursor: z.string().min(1).nullable(),
});

export type CityRow = CityRestaurant & { readonly next_cursor: string | null };

export function parseCityRestaurants(payload: unknown): CatalogResult<CityRow[]> {
  const parsed = z.array(rowSchema).safeParse(payload);
  if (!parsed.success) return catalogFailure('unexpected');
  return catalogSuccess(parsed.data);
}

export function cityNextCursorOf(rows: readonly CityRow[]): string | null {
  const last = rows[rows.length - 1];
  return last ? last.next_cursor : null;
}
