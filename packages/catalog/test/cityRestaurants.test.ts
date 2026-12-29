import { describe, expect, it, vi } from 'vitest';
import { createCatalogService, type CatalogGateway } from '../src/api';
import {
  MAX_CITY_LIMIT,
  buildCityListInput,
  cityNextCursorOf,
  parseCityRestaurants,
} from '../src/cityRestaurants';

const CITY_ID = 'b1000000-0000-0000-0000-00000000000a';
const ZONE_ID = 'b1100000-0000-0000-0000-000000000001';
const RESTAURANT_ID = 'f1000000-0000-0000-0000-000000000001';

const ROW = {
  id: RESTAURANT_ID,
  slug: 'koshary-el-sheikh',
  name_ar: 'كشري الشيخ',
  description_ar: null,
  logo_url: null,
  cover_url: null,
  min_order_piastres: 5000,
  avg_prep_minutes: 25,
  rating_avg: '4.50',
  rating_count: 12,
  is_accepting_orders: true,
  is_open_now: true,
  has_schedule: true,
  delivery_fee_piastres: 1500,
  zone_min_order_piastres: null,
  eta_minutes: 30,
  next_cursor: 'd985d8b7d8b9d9851f6130303030303030',
};

describe('buildCityListInput', () => {
  it('defaults to the first page of the default size', () => {
    const result = buildCityListInput({ cityId: CITY_ID });
    expect(result).toMatchObject({
      ok: true,
      data: { cityId: CITY_ID, zoneId: null, limit: 20, cursor: null },
    });
  });

  it('keeps a valid zone and cursor', () => {
    const result = buildCityListInput({
      cityId: CITY_ID,
      zoneId: ZONE_ID,
      limit: 5,
      cursor: 'ab12',
    });
    expect(result).toMatchObject({
      ok: true,
      data: { zoneId: ZONE_ID, limit: 5, cursor: 'ab12' },
    });
  });

  it('clamps the limit to the server maximum', () => {
    const result = buildCityListInput({ cityId: CITY_ID, limit: 500 });
    expect(result.ok && result.data.limit).toBe(MAX_CITY_LIMIT);
  });

  it('rejects a city that is not a uuid', () => {
    expect(buildCityListInput({ cityId: 'kafr' })).toMatchObject({
      ok: false,
      code: 'invalid_input',
    });
    expect(buildCityListInput({})).toMatchObject({ ok: false, code: 'invalid_input' });
  });

  it('rejects a zone that is not a uuid', () => {
    expect(buildCityListInput({ cityId: CITY_ID, zoneId: 'zone-1' })).toMatchObject({
      ok: false,
      code: 'invalid_input',
    });
  });

  it('rejects a limit that is not a positive integer', () => {
    for (const limit of [0, -3, 2.5, 'ten']) {
      expect(buildCityListInput({ cityId: CITY_ID, limit })).toMatchObject({
        ok: false,
        code: 'invalid_limit',
      });
    }
  });

  it('rejects a tampered cursor', () => {
    expect(buildCityListInput({ cityId: CITY_ID, cursor: 'zzzz' })).toMatchObject({
      ok: false,
      code: 'invalid_cursor',
    });
    expect(buildCityListInput({ cityId: CITY_ID, cursor: 'ab' })).toMatchObject({
      ok: false,
      code: 'invalid_cursor',
    });
    expect(buildCityListInput({ cityId: CITY_ID, cursor: 'a'.repeat(401) })).toMatchObject({
      ok: false,
      code: 'invalid_cursor',
    });
  });
});

describe('parseCityRestaurants', () => {
  it('reads numeric columns whether they arrive as numbers or strings', () => {
    const result = parseCityRestaurants([ROW]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data[0]?.rating_avg).toBe(4.5);
      expect(result.data[0]?.rating_count).toBe(12);
      expect(result.data[0]?.eta_minutes).toBe(30);
    }
  });

  it('keeps null zone values', () => {
    const result = parseCityRestaurants([{ ...ROW, delivery_fee_piastres: null }]);
    expect(result.ok && result.data[0]?.delivery_fee_piastres).toBeNull();
  });

  it('rejects a payload that is missing a field', () => {
    const broken: Record<string, unknown> = { ...ROW };
    delete broken.name_ar;
    expect(parseCityRestaurants([broken])).toMatchObject({ ok: false, code: 'unexpected' });
  });

  it('rejects a payload that is not an array', () => {
    expect(parseCityRestaurants({ rows: [] })).toMatchObject({ ok: false, code: 'unexpected' });
  });
});

describe('cityNextCursorOf', () => {
  it('follows the cursor the server put on the last row', () => {
    const rows = parseCityRestaurants([
      { ...ROW, next_cursor: null },
      { ...ROW, id: RESTAURANT_ID, next_cursor: ROW.next_cursor },
    ]);
    expect(rows.ok).toBe(true);
    if (!rows.ok) return;

    const lastRow = rows.data[rows.data.length - 1];
    expect(lastRow).toBeDefined();
    if (lastRow === undefined) return;

    expect(cityNextCursorOf(rows.data)).toBe(ROW.next_cursor);
    expect(cityNextCursorOf([{ ...lastRow, next_cursor: null }])).toBeNull();
    expect(cityNextCursorOf([])).toBeNull();
  });

  it('accepts a NULL cursor on the last page', () => {
    const parsed = parseCityRestaurants([{ ...ROW, next_cursor: null }]);
    expect(parsed.ok).toBe(true);
  });
});

function gateway(overrides: Partial<CatalogGateway> = {}): CatalogGateway {
  return {
    searchCatalog: vi.fn(async () => []),
    listPublicLocations: vi.fn(async () => []),
    listCityRestaurants: vi.fn(async () => [ROW]),
    getPublicRestaurant: vi.fn(async () => null),
    insertRow: vi.fn(async () => ({ id: RESTAURANT_ID })),
    updateRow: vi.fn(async () => ({ id: RESTAURANT_ID })),
    deleteRow: vi.fn(async () => ({ id: RESTAURANT_ID })),
    replaceRows: vi.fn(async () => []),
    setAccepting: vi.fn(async () => ({ is_accepting_orders: true })),
    approveRestaurant: vi.fn(async () => ({ status: 'active', changed: true })),
    ...overrides,
  };
}

describe('catalog service · city page', () => {
  it('passes the validated input to the gateway and returns one page', async () => {
    const fake = gateway();
    const service = createCatalogService(fake);

    const result = await service.cityPage({ cityId: CITY_ID, zoneId: ZONE_ID, limit: 2 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows).toHaveLength(1);
      // The server owns the decision: a cursor on the row means "more".
      expect(result.data.nextCursor).toBe(ROW.next_cursor);
      expect(result.data.rows[0]?.name_ar).toBe('كشري الشيخ');
    }
    expect(fake.listCityRestaurants).toHaveBeenCalledWith({
      cityId: CITY_ID,
      zoneId: ZONE_ID,
      limit: 2,
      cursor: null,
    });
  });

  it('never calls the database with an invalid city', async () => {
    const fake = gateway();
    const service = createCatalogService(fake);

    expect(await service.cityPage({ cityId: 'kafr' })).toMatchObject({
      ok: false,
      code: 'invalid_input',
    });
    expect(fake.listCityRestaurants).not.toHaveBeenCalled();
  });

  it('reports a rejected cursor as an invalid cursor', async () => {
    const fake = gateway({
      listCityRestaurants: vi.fn(async () => {
        throw Object.assign(new Error('CURSOR_INVALID'), { code: '22023' });
      }),
    });
    const service = createCatalogService(fake);

    expect(await service.cityPage({ cityId: CITY_ID, cursor: 'abcd' })).toMatchObject({
      ok: false,
      code: 'invalid_cursor',
    });
  });

  it('reports a lost connection as a network failure', async () => {
    const fake = gateway({
      listCityRestaurants: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });
    const service = createCatalogService(fake);

    expect(await service.cityPage({ cityId: CITY_ID })).toMatchObject({
      ok: false,
      code: 'network',
    });
  });
});
