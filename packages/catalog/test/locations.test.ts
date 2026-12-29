import { describe, expect, it } from 'vitest';
import {
  createCatalogService,
  findCityByCode,
  findSelection,
  parseLocationRows,
  type CatalogGateway,
  type LocationDirectory,
} from '../src';

const GOV_A = '90000000-0000-0000-0000-000000000001';
const GOV_B = '90000000-0000-0000-0000-000000000002';
const CITY_A = 'b1000000-0000-0000-0000-00000000000a';
const CITY_B = 'b2000000-0000-0000-0000-00000000000b';
const ZONE_A1 = 'b1100000-0000-0000-0000-000000000001';
const ZONE_A2 = 'b1100000-0000-0000-0000-000000000002';
const ZONE_B1 = 'b2200000-0000-0000-0000-000000000001';
const GOVERNATE_THAT_DOES_NOT_EXIST = '90000000-0000-0000-0000-0000000000ff';

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    governorate_id: GOV_A,
    governorate_code: 'kafr-el-sheikh',
    governorate_name_ar: 'كفر الشيخ',
    city_id: CITY_A,
    city_code: 'kafr-el-sheikh',
    city_name_ar: 'كفر الشيخ',
    city_timezone: 'Africa/Cairo',
    city_currency: 'EGP',
    zone_id: ZONE_A1,
    zone_name_ar: 'وسط المدينة',
    delivery_fee_piastres: 1500,
    min_order_piastres: 5000,
    eta_min_minutes: 15,
    eta_max_minutes: 35,
    ...overrides,
  };
}

function directoryOf(data: unknown): LocationDirectory {
  const parsed = parseLocationRows(data);
  if (!parsed.ok) throw new Error(`unexpected parse failure: ${parsed.code}`);
  return parsed.data;
}

function gatewayWith(overrides: Partial<CatalogGateway> = {}): CatalogGateway {
  return {
    searchCatalog: async () => [],
    listPublicLocations: async () => [],
    listCityRestaurants: async () => [],
    getPublicRestaurant: async () => null,
    insertRow: async () => ({}),
    updateRow: async () => ({}),
    deleteRow: async () => ({}),
    replaceRows: async () => [],
    setAccepting: async () => ({ is_accepting_orders: true }),
    approveRestaurant: async () => ({ status: 'active', changed: true }),
    ...overrides,
  };
}

describe('parseLocationRows', () => {
  it('groups flat zone rows into governorate → city → zones', () => {
    const directory = directoryOf([
      row(),
      row({ zone_id: ZONE_A2, zone_name_ar: 'حي الأربعين', delivery_fee_piastres: 2000 }),
      row({
        governorate_id: GOV_B,
        governorate_code: 'gharbia',
        governorate_name_ar: 'الغربية',
        city_id: CITY_B,
        city_code: 'tanta',
        city_name_ar: 'طنطا',
        zone_id: ZONE_B1,
        zone_name_ar: 'سيدي عبد الله',
      }),
    ]);

    expect(directory.governorates).toHaveLength(2);
    expect(directory.governorates[0]).toMatchObject({
      id: GOV_A,
      name_ar: 'كفر الشيخ',
      cities: [
        {
          id: CITY_A,
          code: 'kafr-el-sheikh',
          zones: [
            { id: ZONE_A1, delivery_fee_piastres: 1500 },
            { id: ZONE_A2, delivery_fee_piastres: 2000 },
          ],
        },
      ],
    });
    expect(directory.governorates[1]?.cities[0]?.name_ar).toBe('طنطا');
  });

  it('keeps the server order and drops a repeated zone', () => {
    const directory = directoryOf([row(), row(), row({ zone_id: ZONE_A2 })]);

    expect(directory.governorates).toHaveLength(1);
    expect(directory.governorates[0]?.cities[0]?.zones.map((zone) => zone.id)).toEqual([
      ZONE_A1,
      ZONE_A2,
    ]);
  });

  it('accepts piastres sent as strings, as PostgREST sometimes does', () => {
    const directory = directoryOf([row({ delivery_fee_piastres: '1500', eta_min_minutes: '15' })]);

    expect(directory.governorates[0]?.cities[0]?.zones[0]).toMatchObject({
      delivery_fee_piastres: 1500,
      eta_min_minutes: 15,
    });
  });

  it('rejects a row without a zone id instead of inventing one', () => {
    expect(parseLocationRows([row({ zone_id: null })])).toMatchObject({
      ok: false,
      code: 'unexpected',
    });
  });

  it('returns an empty directory for an empty result', () => {
    expect(directoryOf([])).toEqual({ governorates: [] });
  });
});

describe('findSelection', () => {
  const directory = directoryOf([
    row(),
    row({ zone_id: ZONE_A2 }),
    row({
      governorate_id: GOV_B,
      city_id: CITY_B,
      city_code: 'tanta',
      city_name_ar: 'طنطا',
      zone_id: ZONE_B1,
      zone_name_ar: 'سيدي عبد الله',
    }),
  ]);

  it('resolves a zone that belongs to the chosen city', () => {
    expect(findSelection(directory, CITY_A, ZONE_A2)).toEqual({
      governorateId: GOV_A,
      governorateNameAr: 'كفر الشيخ',
      cityId: CITY_A,
      cityNameAr: 'كفر الشيخ',
      zoneId: ZONE_A2,
      zoneNameAr: 'وسط المدينة',
    });
  });

  it('refuses a zone that belongs to another city', () => {
    expect(findSelection(directory, CITY_A, ZONE_B1)).toBeNull();
  });

  it('refuses an unknown city or an unknown zone', () => {
    expect(findSelection(directory, CITY_B, ZONE_A1)).toBeNull();
    expect(findSelection(directory, GOVERNATE_THAT_DOES_NOT_EXIST, ZONE_A1)).toBeNull();
  });

  it('finds the launch city by its build-time code', () => {
    expect(findCityByCode(directory, 'kafr-el-sheikh')?.city.id).toBe(CITY_A);
    expect(findCityByCode(directory, 'nowhere')).toBeNull();
  });
});

describe('CatalogService.locations', () => {
  it('returns the parsed directory', async () => {
    const service = createCatalogService(gatewayWith({ listPublicLocations: async () => [row()] }));

    const result = await service.locations();

    expect(result.ok).toBe(true);
    expect(result.ok && result.data.governorates[0]?.cities[0]?.zones).toHaveLength(1);
  });

  it('maps a network failure without throwing', async () => {
    const service = createCatalogService(
      gatewayWith({
        listPublicLocations: async () => {
          throw new Error('Failed to fetch');
        },
      }),
    );

    expect(await service.locations()).toMatchObject({ ok: false, code: 'network' });
  });
});
