import { createCatalogService, type CatalogGateway } from '@kfs/catalog';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { CITY_ID, fakeGateway, page, restaurantRow } from '../test/fixtures';
import { HOME_PAGE_SIZE, useHomeFeed } from './useHomeFeed';

function setup(
  gateway: Partial<CatalogGateway>,
  cityId: string | null = CITY_ID,
  zoneId: string | null = null,
) {
  const service = createCatalogService(fakeGateway(gateway));
  return renderHook(() => useHomeFeed(service, cityId, zoneId));
}

describe('useHomeFeed', () => {
  it('loads the first page and keeps the next cursor', async () => {
    const listCityRestaurants = jest.fn(async () => page(HOME_PAGE_SIZE, 'bb22'));
    const { result } = await setup({ listCityRestaurants });

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current.rows).toHaveLength(HOME_PAGE_SIZE);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.error).toBeNull();
    expect(listCityRestaurants).toHaveBeenCalledWith({
      cityId: CITY_ID,
      zoneId: null,
      limit: HOME_PAGE_SIZE,
      cursor: null,
    });
  });

  it('stops paging when the page is short', async () => {
    const gateway = fakeGateway({ listCityRestaurants: async () => page(3) });
    const { result } = await setup(gateway);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.hasMore).toBe(false);
  });

  it('surfaces a failure and clears it on refresh', async () => {
    let fail = true;
    const gateway = fakeGateway({
      listCityRestaurants: async () => {
        if (fail) throw new Error('Failed to fetch');
        return page(2);
      },
    });
    const { result } = await setup(gateway);

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error?.code).toBe('network');
    expect(result.current.rows).toHaveLength(0);

    fail = false;
    await act(async () => {
      result.current.refresh();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.error).toBeNull();
    expect(result.current.rows).toHaveLength(2);
  });

  it('appends the next page instead of replacing the list', async () => {
    const gateway = fakeGateway({
      listCityRestaurants: async (input) =>
        input.cursor === null ? page(HOME_PAGE_SIZE, 'bb22') : page(2),
    });
    const { result } = await setup(gateway);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.rows).toHaveLength(HOME_PAGE_SIZE + 2));
    expect(result.current.hasMore).toBe(false);
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.rows[0]?.slug).toBe('restaurant-1');
    expect(result.current.rows[HOME_PAGE_SIZE]?.slug).toBe('restaurant-1');
  });

  it('keeps the rows when the next page fails and retries the same page', async () => {
    const listCityRestaurants = jest.fn(async (input: { cursor: string | null }) => {
      if (input.cursor === null) return page(HOME_PAGE_SIZE, 'bb22');
      throw new Error('Failed to fetch');
    });
    const { result } = await setup({ listCityRestaurants });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    await act(async () => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.moreError?.code).toBe('network'));
    expect(result.current.error).toBeNull();
    expect(result.current.status).toBe('ready');
    expect(result.current.rows).toHaveLength(HOME_PAGE_SIZE);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.loadingMore).toBe(false);
    expect(listCityRestaurants).toHaveBeenLastCalledWith(
      expect.objectContaining({ cursor: 'bb22' }),
    );
  });

  it('flags a refresh only when rows are already on screen', async () => {
    let release: (() => void) | null = null;
    const listCityRestaurants = jest.fn(async () => {
      if (release !== null) await new Promise<void>((resolve) => (release = resolve));
      return page(2);
    });
    const { result } = await setup({ listCityRestaurants });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.refreshing).toBe(false);

    release = () => undefined;
    await act(async () => {
      result.current.refresh();
    });

    expect(result.current.refreshing).toBe(true);
    expect(result.current.rows).toHaveLength(2);
  });

  it('does nothing while there is no city', async () => {
    const listCityRestaurants = jest.fn(async () => page(2));
    const { result } = await setup({ listCityRestaurants }, null);

    expect(result.current.status).toBe('loading');
    expect(listCityRestaurants).not.toHaveBeenCalled();
  });

  it('passes the zone through to the query', async () => {
    const zoneId = 'b1100000-0000-0000-0000-000000000001';
    const listCityRestaurants = jest.fn(async () => page(2));
    const { result } = await setup({ listCityRestaurants }, CITY_ID, zoneId);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(listCityRestaurants).toHaveBeenCalledWith(expect.objectContaining({ zoneId }));
  });

  it('discards the first page of the previous zone when the zone changes', async () => {
    const gate: { release: (() => void) | null } = { release: null };
    const listCityRestaurants = jest.fn(async (input: { zoneId: string | null }) => {
      if (input.zoneId === 'b1100000-0000-0000-0000-000000000001') {
        await new Promise<void>((resolve) => {
          gate.release = resolve;
        });
        return [restaurantRow({ slug: 'old-zone-shop', name_ar: 'مطعم المنطقة القديمة' })];
      }
      return [restaurantRow({ slug: 'new-zone-shop', name_ar: 'مطعم المنطقة الجديدة' })];
    });

    const service = createCatalogService(fakeGateway({ listCityRestaurants }));
    const { result, rerender } = await renderHook(
      ({ zoneId }: { zoneId: string }) => useHomeFeed(service, CITY_ID, zoneId),
      { initialProps: { zoneId: 'b1100000-0000-0000-0000-000000000001' } },
    );
    expect(result.current.rows).toHaveLength(0);

    rerender({ zoneId: 'b1100000-0000-0000-0000-000000000002' });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.rows[0]?.slug).toBe('new-zone-shop');

    gate.release?.();
    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.rows.map((row) => row.slug)).not.toContain('old-zone-shop');
    expect(listCityRestaurants).toHaveBeenLastCalledWith(
      expect.objectContaining({ zoneId: 'b1100000-0000-0000-0000-000000000002' }),
    );
  });
});
