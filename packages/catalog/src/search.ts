import { z } from 'zod';
import { catalogFailure, catalogSuccess, type CatalogResult } from './errors';

export const MAX_SEARCH_LIMIT = 50;
export const DEFAULT_SEARCH_LIMIT = 20;
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 80;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const CURSOR_PATTERN = new RegExp(`^\\d+(?:\\.\\d+)?,${UUID}$`, 'i');
const UUID_PATTERN = new RegExp(`^${UUID}$`, 'i');

export interface SearchInput {
  readonly query: string;
  readonly cityId: string | null;
  readonly limit: number;
  readonly cursor: string | null;
}

export interface SearchRow {
  readonly kind: 'restaurant' | 'item';
  readonly id: string;
  readonly restaurant_id: string;
  readonly restaurant_slug: string;
  readonly name_ar: string;
  readonly subtitle_ar: string | null;
  readonly image_url: string | null;
  readonly price_piastres: number | null;
  readonly score: number;
  readonly next_cursor: string;
}

export interface SearchPage {
  readonly rows: SearchRow[];
  readonly nextCursor: string | null;
}

export function normalizeQuery(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

export function buildSearchInput(raw: {
  query?: unknown;
  cityId?: unknown;
  limit?: unknown;
  cursor?: unknown;
}): CatalogResult<SearchInput> {
  const query = typeof raw.query === 'string' ? normalizeQuery(raw.query) : '';
  if (query.length < MIN_QUERY_LENGTH) return catalogFailure('invalid_query');

  const limit = raw.limit === undefined || raw.limit === null ? DEFAULT_SEARCH_LIMIT : raw.limit;
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    return catalogFailure('invalid_limit');
  }

  const cityId = raw.cityId ?? null;
  if (cityId !== null && (typeof cityId !== 'string' || !UUID_PATTERN.test(cityId))) {
    return catalogFailure('invalid_input');
  }

  const cursor = raw.cursor ?? null;
  if (cursor !== null && (typeof cursor !== 'string' || !CURSOR_PATTERN.test(cursor))) {
    return catalogFailure('invalid_cursor');
  }

  return catalogSuccess({
    query,
    cityId,
    limit: Math.min(limit, MAX_SEARCH_LIMIT),
    cursor,
  });
}

const rowSchema = z.object({
  kind: z.enum(['restaurant', 'item']),
  id: z.string().uuid(),
  restaurant_id: z.string().uuid(),
  restaurant_slug: z.string().min(1),
  name_ar: z.string().min(1),
  subtitle_ar: z.string().nullable(),
  image_url: z.string().nullable(),
  price_piastres: z
    .union([z.number(), z.string()])
    .nullable()
    .transform((value) => (value === null ? null : Number(value))),
  score: z.union([z.number(), z.string()]).transform(Number),
  next_cursor: z.string().min(1),
});

export function parseSearchRows(payload: unknown): CatalogResult<SearchRow[]> {
  const parsed = z.array(rowSchema).safeParse(payload);
  if (!parsed.success) return catalogFailure('unexpected');
  return catalogSuccess(parsed.data);
}

export function nextCursorOf(rows: readonly SearchRow[], limit: number): string | null {
  if (rows.length < limit) return null;
  const last = rows[rows.length - 1];
  return last ? last.next_cursor : null;
}
