import { describe, expect, it } from 'vitest';
import {
  buildSearchInput,
  MAX_SEARCH_LIMIT,
  nextCursorOf,
  normalizeQuery,
  parseSearchRows,
} from '../src/search';

const ROW = {
  kind: 'item' as const,
  id: 'ab000000-0000-0000-0000-000000000001',
  restaurant_id: 'f1000000-0000-0000-0000-000000000001',
  restaurant_slug: 'rls-restaurant-a',
  name_ar: 'طبق أ',
  subtitle_ar: null,
  image_url: null,
  price_piastres: 4500,
  score: 1.3941,
  next_cursor: '1.3941,ab000000-0000-0000-0000-000000000001',
};

describe('normalizeQuery', () => {
  it('collapses whitespace and trims', () => {
    expect(normalizeQuery('  كشري   اسكندراني  ')).toBe('كشري اسكندراني');
  });

  it('caps the query length', () => {
    expect(normalizeQuery('ا'.repeat(200)).length).toBe(80);
  });
});

describe('buildSearchInput', () => {
  it('accepts a two-character Arabic query with defaults', () => {
    const result = buildSearchInput({ query: 'طبق' });
    expect(result).toEqual({
      ok: true,
      data: { query: 'طبق', cityId: null, limit: 20, cursor: null },
    });
  });

  it('rejects a one-character query', () => {
    expect(buildSearchInput({ query: 'م' })).toMatchObject({
      ok: false,
      code: 'invalid_query',
    });
  });

  it('rejects an empty query', () => {
    expect(buildSearchInput({ query: '   ' })).toMatchObject({
      ok: false,
      code: 'invalid_query',
    });
  });

  it('clamps the page size to the server maximum', () => {
    const result = buildSearchInput({ query: 'طبق', limit: 500 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.limit).toBe(MAX_SEARCH_LIMIT);
  });

  it('rejects a zero page size', () => {
    expect(buildSearchInput({ query: 'طبق', limit: 0 })).toMatchObject({
      ok: false,
      code: 'invalid_limit',
    });
  });

  it('rejects a malformed city id', () => {
    expect(buildSearchInput({ query: 'طبق', cityId: 'cairo' })).toMatchObject({
      ok: false,
      code: 'invalid_input',
    });
  });

  it('rejects a malformed cursor', () => {
    expect(buildSearchInput({ query: 'طبق', cursor: 'next-page' })).toMatchObject({
      ok: false,
      code: 'invalid_cursor',
    });
  });

  it('accepts a server cursor', () => {
    const result = buildSearchInput({ query: 'طبق', cursor: ROW.next_cursor });
    expect(result.ok).toBe(true);
  });
});

describe('parseSearchRows', () => {
  it('accepts a valid payload', () => {
    const result = parseSearchRows([ROW]);
    expect(result.ok).toBe(true);
  });

  it('coerces numeric strings coming from Postgres', () => {
    const result = parseSearchRows([{ ...ROW, score: '1.3941', price_piastres: '4500' }]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data[0]?.score).toBe(1.3941);
      expect(result.data[0]?.price_piastres).toBe(4500);
    }
  });

  it('rejects an unknown row kind', () => {
    expect(parseSearchRows([{ ...ROW, kind: 'coupon' }])).toMatchObject({
      ok: false,
      code: 'unexpected',
    });
  });

  it('rejects a payload that is not an array', () => {
    expect(parseSearchRows({ rows: [] })).toMatchObject({ ok: false });
  });
});

describe('nextCursorOf', () => {
  it('returns a cursor when the page is full', () => {
    expect(nextCursorOf([ROW], 1)).toBe(ROW.next_cursor);
  });

  it('returns null on the last page', () => {
    expect(nextCursorOf([ROW], 5)).toBeNull();
  });

  it('returns null for an empty page', () => {
    expect(nextCursorOf([], 20)).toBeNull();
  });
});
