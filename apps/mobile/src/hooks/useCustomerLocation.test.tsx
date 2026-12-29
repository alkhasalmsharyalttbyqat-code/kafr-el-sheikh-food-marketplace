import { createCatalogService, type CatalogGateway } from '@kfs/catalog';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { createLocationStore } from '../lib/locationStore';
import {
  CITY_ID,
  GOVERNORATE_ID,
  ZONE_ID,
  ZONE_ID_2,
  fakeGateway,
  locationRow,
  locationRows,
} from '../test/fixtures';
import { useCustomerLocation } from './useCustomerLocation';

const GOV_B = '90000000-0000-0000-0000-000000000002';
const CITY_B = 'b2000000-0000-0000-0000-00000000000b';
const ZONE_B1 = 'b2200000-0000-0000-0000-000000000001';

function twoGovernorates(): Record<string, unknown>[] {
  return [
    ...locationRows(),
    locationRow({
      governorate_id: GOV_B,
      governorate_code: 'gharbia',
      governorate_name_ar: 'الغربية',
      city_id: CITY_B,
      city_code: 'tanta',
      city_name_ar: 'طنطا',
      zone_id: ZONE_B1,
      zone_name_ar: 'سيدي عبد الله',
    }),
  ];
}

function setup(gateway: Partial<CatalogGateway>) {
  const service = createCatalogService(fakeGateway(gateway));
  const store = createLocationStore();
  return renderHook(() => useCustomerLocation(service, { store }));
}

describe('useCustomerLocation', () => {
  it('loads the directory and reports an empty selection', async () => {
    const listPublicLocations = jest.fn(async () => locationRows());
    const { result } = await setup({ listPublicLocations });

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current.directory?.governorates).toHaveLength(1);
    expect(result.current.isEmpty).toBe(false);
    expect(result.current.selection).toBeNull();
    expect(result.current.error).toBeNull();
    expect(listPublicLocations).toHaveBeenCalledTimes(1);
  });

  it('treats a directory with no zones as ready but empty', async () => {
    const { result } = await setup({ listPublicLocations: async () => [] });

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current.isEmpty).toBe(true);
    expect(result.current.directory?.governorates).toEqual([]);
    expect(result.current.selection).toBeNull();
  });

  it('resolves a selection against the loaded directory', async () => {
    const { result } = await setup({ listPublicLocations: async () => locationRows() });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.select(CITY_ID, ZONE_ID_2);
    });

    expect(result.current.selection).toMatchObject({
      governorateId: GOVERNORATE_ID,
      cityId: CITY_ID,
      zoneId: ZONE_ID_2,
      zoneNameAr: 'حي الأربعين',
    });
  });

  it('returns null for an unknown zone and keeps the current choice', async () => {
    const { result } = await setup({ listPublicLocations: async () => locationRows() });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.select(CITY_ID, ZONE_ID);
    });
    let resolved = null as ReturnType<typeof result.current.select>;

    await act(async () => {
      resolved = result.current.select(CITY_ID, 'b1100000-0000-0000-0000-0000000000ff');
    });

    expect(resolved).toBeNull();
    expect(result.current.selection?.zoneId).toBe(ZONE_ID);
  });

  it('drops a saved choice when a refreshed directory no longer serves its zone', async () => {
    let rows = locationRows();
    const { result } = await setup({ listPublicLocations: async () => rows });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.select(CITY_ID, ZONE_ID_2);
    });
    expect(result.current.selection?.zoneId).toBe(ZONE_ID_2);

    rows = [locationRow()];
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(result.current.selection).toBeNull());
  });

  it('changes governorate, city and zone along the real relationships', async () => {
    const { result } = await setup({ listPublicLocations: async () => twoGovernorates() });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.select(CITY_ID, ZONE_ID);
    });

    await act(async () => {
      result.current.selectGovernorate(GOV_B);
    });
    expect(result.current.selection).toMatchObject({
      governorateId: GOV_B,
      cityId: CITY_B,
      zoneId: ZONE_B1,
    });

    await act(async () => {
      result.current.selectCity(CITY_ID);
    });
    expect(result.current.selection).toMatchObject({
      governorateId: GOVERNORATE_ID,
      cityId: CITY_ID,
      zoneId: ZONE_ID,
    });

    await act(async () => {
      result.current.selectZone(ZONE_ID_2);
    });
    expect(result.current.selection?.zoneId).toBe(ZONE_ID_2);

    await act(async () => {
      result.current.clear();
    });
    expect(result.current.selection).toBeNull();
  });

  it('surfaces a fetch failure and recovers on retry', async () => {
    let fail = true;
    const listPublicLocations = jest.fn(async () => {
      if (fail) throw new Error('Failed to fetch');
      return locationRows();
    });
    const { result } = await setup({ listPublicLocations });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error?.code).toBe('network');
    expect(result.current.selection).toBeNull();

    fail = false;
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.error).toBeNull();
    expect(result.current.directory?.governorates).toHaveLength(1);
  });

  it('keeps the last valid choice when a refresh fails', async () => {
    let fail = false;
    const { result } = await setup({
      listPublicLocations: async () => {
        if (fail) throw new Error('Failed to fetch');
        return locationRows();
      },
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.select(CITY_ID, ZONE_ID);
    });
    expect(result.current.selection?.zoneId).toBe(ZONE_ID);

    fail = true;
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.selection?.zoneId).toBe(ZONE_ID);
    expect(result.current.directory?.governorates).toHaveLength(1);
  });

  it('ignores a slow older response after a newer one landed', async () => {
    const deferred: { resolve: ((rows: Record<string, unknown>[]) => void) | null } = {
      resolve: null,
    };
    let calls = 0;
    const listPublicLocations = jest.fn((): Promise<Record<string, unknown>[]> => {
      calls += 1;
      if (calls === 1) {
        return new Promise((resolve) => {
          deferred.resolve = resolve;
        });
      }
      return Promise.resolve([locationRow({ zone_name_ar: 'الجديد' })]);
    });
    const { result } = await setup({ listPublicLocations });

    await waitFor(() => expect(listPublicLocations).toHaveBeenCalledTimes(1));
    await act(async () => {
      result.current.retry();
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.directory?.governorates[0]?.cities[0]?.zones[0]?.name_ar).toBe('الجديد');

    await act(async () => {
      deferred.resolve?.([locationRow({ zone_name_ar: 'القديم' })]);
    });

    expect(result.current.directory?.governorates[0]?.cities[0]?.zones[0]?.name_ar).toBe('الجديد');
  });

  it('does not refetch or churn the choice on re-render', async () => {
    const listPublicLocations = jest.fn(async () => locationRows());
    const service = createCatalogService(fakeGateway({ listPublicLocations }));
    const store = createLocationStore();
    const listener = jest.fn();
    store.subscribe(listener);

    const hook = await renderHook(() => useCustomerLocation(service, { store }));
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));

    await act(async () => {
      hook.result.current.select(CITY_ID, ZONE_ID);
    });
    const selection = hook.result.current.selection;
    const notifications = listener.mock.calls.length;

    await hook.rerender(undefined);
    await hook.rerender(undefined);

    expect(hook.result.current.selection).toBe(selection);
    expect(listPublicLocations).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(notifications);
  });
});
