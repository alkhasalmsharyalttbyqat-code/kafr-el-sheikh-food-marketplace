import { describe, expect, it, vi } from 'vitest';
import { createCatalogService, mapGatewayError, type CatalogGateway } from '../src/api';
import { CATALOG_ERROR_MESSAGES } from '../src/errors';
import { CATEGORY_ID, ITEM_ID, RESTAURANT_ID, ZONE_ID, publicRestaurantPayload } from './fixtures';

const SEARCH_ROW = {
  kind: 'item' as const,
  id: ITEM_ID,
  restaurant_id: RESTAURANT_ID,
  restaurant_slug: 'koshary-el-sheikh',
  name_ar: 'طبق كشري',
  subtitle_ar: null,
  image_url: null,
  price_piastres: 4500,
  score: 1.3941,
  next_cursor: `1.3941,${ITEM_ID}`,
};

function fakeGateway(overrides: Partial<CatalogGateway> = {}): CatalogGateway {
  return {
    searchCatalog: vi.fn(async () => [SEARCH_ROW]),
    listPublicLocations: vi.fn(async () => []),
    listCityRestaurants: vi.fn(async () => []),
    getPublicRestaurant: vi.fn(async () => publicRestaurantPayload()),
    insertRow: vi.fn(async () => ({ id: ITEM_ID })),
    updateRow: vi.fn(async () => ({ id: ITEM_ID })),
    deleteRow: vi.fn(async () => ({ id: ITEM_ID })),
    replaceRows: vi.fn(async () => [{ id: 'x' }]),
    setAccepting: vi.fn(async () => ({ is_accepting_orders: true })),
    approveRestaurant: vi.fn(async () => ({ status: 'active', changed: true })),
    ...overrides,
  };
}

const VALID_ITEM = {
  restaurant_id: RESTAURANT_ID,
  category_id: CATEGORY_ID,
  name_ar: 'طبق كشري',
  price_piastres: 4500,
};

describe('catalog service · search', () => {
  it('returns parsed rows', async () => {
    const service = createCatalogService(fakeGateway());
    const result = await service.search({ query: '  كشري  ' });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.rows).toHaveLength(1);
      expect(result.data.nextCursor).toBeNull();
    }
  });

  it('sends the normalized query to the gateway', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    await service.search({ query: '  كشري   اسكندراني ', limit: 10 });

    expect(gateway.searchCatalog).toHaveBeenCalledWith({
      query: 'كشري اسكندراني',
      cityId: null,
      limit: 10,
      cursor: null,
    });
  });

  it('does not call the gateway for a one-letter query', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.search({ query: 'م' });

    expect(result).toMatchObject({ ok: false, code: 'invalid_query' });
    expect(gateway.searchCatalog).not.toHaveBeenCalled();
  });

  it('maps a permission error to an Arabic message', async () => {
    const service = createCatalogService(
      fakeGateway({
        searchCatalog: vi.fn(async () => {
          throw { code: '42501', message: 'denied' };
        }),
      }),
    );

    const result = await service.search({ query: 'كشري' });
    expect(result).toMatchObject({
      ok: false,
      code: 'forbidden',
      messageAr: CATALOG_ERROR_MESSAGES.forbidden,
    });
  });

  it('maps a dropped connection to the network message', async () => {
    const service = createCatalogService(
      fakeGateway({
        searchCatalog: vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        }),
      }),
    );

    const result = await service.search({ query: 'كشري' });
    expect(result).toMatchObject({ ok: false, code: 'network' });
  });
});

describe('catalog service · public page', () => {
  it('parses the payload', async () => {
    const service = createCatalogService(fakeGateway());
    const result = await service.publicPage('koshary-el-sheikh');

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data?.restaurant.slug).toBe('koshary-el-sheikh');
  });

  it('returns null when the page does not exist', async () => {
    const service = createCatalogService(
      fakeGateway({ getPublicRestaurant: vi.fn(async () => null) }),
    );
    const result = await service.publicPage('unknown-shop');

    expect(result).toEqual({ ok: true, data: null });
  });

  it('rejects an invalid slug before the call', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.publicPage('Koshary Sheikh');

    expect(result).toMatchObject({ ok: false, code: 'invalid_slug' });
    expect(gateway.getPublicRestaurant).not.toHaveBeenCalled();
  });

  it('rejects a payload that breaks the contract', async () => {
    const service = createCatalogService(
      fakeGateway({ getPublicRestaurant: vi.fn(async () => ({ restaurant: {} })) }),
    );
    const result = await service.publicPage('koshary-el-sheikh');

    expect(result).toMatchObject({ ok: false, code: 'unexpected' });
  });
});

describe('catalog service · menu writes', () => {
  it('rejects a negative price before the call', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.createMenuItem({ ...VALID_ITEM, price_piastres: -1 });

    expect(result).toMatchObject({ ok: false, code: 'invalid_input' });
    expect(gateway.insertRow).not.toHaveBeenCalled();
  });

  it('creates a dish and returns its id', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.createMenuItem(VALID_ITEM);

    expect(result).toEqual({ ok: true, data: { id: ITEM_ID } });
    expect(gateway.insertRow).toHaveBeenCalledWith('menu_items', VALID_ITEM);
  });

  it('maps a unique violation to a conflict', async () => {
    const service = createCatalogService(
      fakeGateway({
        insertRow: vi.fn(async () => {
          throw { code: '23505' };
        }),
      }),
    );

    expect(await service.createMenuItem(VALID_ITEM)).toMatchObject({
      ok: false,
      code: 'conflict',
    });
  });

  it('updates a dish with a partial patch', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.updateMenuItem(ITEM_ID, { is_available: false });

    expect(result).toEqual({ ok: true, data: { id: ITEM_ID } });
    expect(gateway.updateRow).toHaveBeenCalledWith('menu_items', ITEM_ID, {
      is_available: false,
    });
  });

  it('deletes a dish', async () => {
    const service = createCatalogService(fakeGateway());
    expect(await service.deleteMenuItem(ITEM_ID)).toEqual({ ok: true, data: { id: ITEM_ID } });
  });
});

describe('catalog service · hours and zones', () => {
  it('saves the weekly schedule', async () => {
    const gateway = fakeGateway();
    const service = createCatalogService(gateway);
    const result = await service.saveOpeningHours(RESTAURANT_ID, [
      { day_of_week: 0, is_closed: false, open_time: '09:00', close_time: '23:00' },
      { day_of_week: 1, is_closed: true },
    ]);

    expect(result).toEqual({ ok: true, data: { count: 2 } });
    expect(gateway.replaceRows).toHaveBeenCalledWith('restaurant_hours', RESTAURANT_ID, [
      {
        restaurant_id: RESTAURANT_ID,
        day_of_week: 0,
        is_closed: false,
        open_time: '09:00',
        close_time: '23:00',
      },
      {
        restaurant_id: RESTAURANT_ID,
        day_of_week: 1,
        is_closed: true,
        open_time: null,
        close_time: null,
      },
    ]);
  });

  it('rejects a duplicated weekday', async () => {
    const service = createCatalogService(fakeGateway());
    const result = await service.saveOpeningHours(RESTAURANT_ID, [
      { day_of_week: 0, is_closed: true },
      { day_of_week: 0, is_closed: true },
    ]);

    expect(result).toMatchObject({ ok: false, code: 'invalid_input' });
  });

  it('saves delivery zones', async () => {
    const service = createCatalogService(fakeGateway());
    const result = await service.saveDeliveryZones(RESTAURANT_ID, [
      {
        zone_id: ZONE_ID,
        delivery_fee_piastres: 1500,
        min_order_piastres: 5000,
        eta_minutes: 40,
      },
    ]);

    expect(result).toEqual({ ok: true, data: { count: 1 } });
  });
});

describe('catalog service · operations', () => {
  it('opens the shop', async () => {
    const service = createCatalogService(fakeGateway());
    expect(await service.setAccepting(RESTAURANT_ID, true)).toEqual({
      ok: true,
      data: { is_accepting_orders: true },
    });
  });

  it('approves a restaurant', async () => {
    const service = createCatalogService(fakeGateway());
    expect(await service.approveRestaurant(RESTAURANT_ID, true, 'ok')).toEqual({
      ok: true,
      data: { status: 'active', changed: true },
    });
  });

  it('rejects a malformed approval response', async () => {
    const service = createCatalogService(
      fakeGateway({ approveRestaurant: vi.fn(async () => ({ status: 1 })) }),
    );

    expect(await service.approveRestaurant(RESTAURANT_ID, true, null)).toMatchObject({
      ok: false,
      code: 'unexpected',
    });
  });
});

describe('mapGatewayError', () => {
  it('maps postgres codes', () => {
    expect(mapGatewayError({ code: '42501' })).toBe('forbidden');
    expect(mapGatewayError({ code: 'PGRST116' })).toBe('not_found');
    expect(mapGatewayError({ code: '23505' })).toBe('conflict');
    expect(mapGatewayError({ code: '22023' })).toBe('invalid_input');
  });

  it('maps rate limiting', () => {
    expect(mapGatewayError({ code: 'over_request_rate_limit' })).toBe('rate_limited');
  });

  it('maps unknown errors', () => {
    expect(mapGatewayError({ code: 'XX000' })).toBe('unexpected');
    expect(mapGatewayError(null)).toBe('unexpected');
  });

  it('maps network failures by message', () => {
    expect(mapGatewayError({ message: 'NetworkError when attempting to fetch' })).toBe('network');
  });
});
