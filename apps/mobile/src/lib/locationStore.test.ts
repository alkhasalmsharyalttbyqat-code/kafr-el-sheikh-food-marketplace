import type { LocationSelection } from '@kfs/catalog';

import { createLocationStore, LOCATION_STORAGE_KEY } from './locationStore';
import type { SessionStorage } from './secureStore';

const SELECTION: LocationSelection = {
  governorateId: '90000000-0000-0000-0000-000000000001',
  governorateNameAr: 'كفر الشيخ',
  cityId: 'b1000000-0000-0000-0000-00000000000a',
  cityNameAr: 'كفر الشيخ',
  zoneId: 'b1100000-0000-0000-0000-000000000001',
  zoneNameAr: 'وسط المدينة',
};

function memoryStorage(initial: Record<string, string> = {}): SessionStorage & {
  readonly values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));

  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

describe('createLocationStore', () => {
  it('round-trips a selection', async () => {
    const storage = memoryStorage();
    const store = createLocationStore(storage);

    await store.write(SELECTION);

    expect(await store.read()).toEqual(SELECTION);
    expect(storage.values.has(LOCATION_STORAGE_KEY)).toBe(true);
  });

  it('returns null when nothing was saved', async () => {
    expect(await createLocationStore(memoryStorage()).read()).toBeNull();
  });

  it('drops a value it cannot parse instead of crashing the launch', async () => {
    const storage = memoryStorage({ [LOCATION_STORAGE_KEY]: '{not json' });

    expect(await createLocationStore(storage).read()).toBeNull();
    expect(storage.values.has(LOCATION_STORAGE_KEY)).toBe(false);
  });

  it('drops a value with the wrong shape', async () => {
    const storage = memoryStorage({
      [LOCATION_STORAGE_KEY]: JSON.stringify({ version: 1, zoneId: 'not-a-uuid' }),
    });

    expect(await createLocationStore(storage).read()).toBeNull();
    expect(storage.values.has(LOCATION_STORAGE_KEY)).toBe(false);
  });

  it('clears the saved selection', async () => {
    const storage = memoryStorage();
    const store = createLocationStore(storage);

    await store.write(SELECTION);
    await store.clear();

    expect(await store.read()).toBeNull();
  });
});
