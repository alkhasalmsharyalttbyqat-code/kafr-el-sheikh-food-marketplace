import {
  findSelection,
  parseLocationRows,
  type LocationDirectory,
  type LocationSelection,
} from '@kfs/catalog';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { CITY_ID, locationRow, locationRows, ZONE_ID, ZONE_ID_2 } from '../test/fixtures';
import { createLocationStore } from '../lib/locationStore';
import type { SessionStorage } from '../lib/secureStore';
import { useCustomerLocation } from './useCustomerLocation';
import type { LocationsFeed } from './useLocations';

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

function directoryOf(rows: unknown): LocationDirectory {
  const parsed = parseLocationRows(rows);
  if (!parsed.ok) throw new Error('fixture did not parse');
  return parsed.data;
}

const DIRECTORY = directoryOf(locationRows());
const SELECTION = findSelection(DIRECTORY, CITY_ID, ZONE_ID) as LocationSelection;

function feedOf(
  directory: LocationDirectory | null,
  status: LocationsFeed['status'] = directory === null ? 'loading' : 'ready',
): LocationsFeed {
  return { status, directory, error: null, reload: jest.fn() };
}

function storedSelection(storage: SessionStorage) {
  const raw = storage.getItem('kfs.customer.location.v1');
  return raw;
}

describe('useCustomerLocation', () => {
  it('starts on the picker when nothing was saved', async () => {
    const store = createLocationStore(memoryStorage());
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));

    await waitFor(() => expect(result.current.status).toBe('needsSelection'));
    expect(result.current.choosing).toBe(true);
    expect(result.current.selection).toBeNull();
  });

  it('restores the saved zone on relaunch without waiting for the directory', async () => {
    const storage = memoryStorage();
    await createLocationStore(storage).write(SELECTION);

    const store = createLocationStore(storage);
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(null)));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.selection).toEqual(SELECTION);
    expect(result.current.choosing).toBe(false);
  });

  it('sends the customer back to the picker when the saved zone is gone', async () => {
    const storage = memoryStorage();
    await createLocationStore(storage).write(SELECTION);

    // The zone was deactivated server side: the directory no longer has it.
    const withoutSavedZone = directoryOf([locationRow({ zone_id: ZONE_ID_2 })]);

    const store = createLocationStore(storage);
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(withoutSavedZone)));

    await waitFor(() => expect(result.current.choosing).toBe(true));
    expect(result.current.selection).toBeNull();
    expect(result.current.stale).toBe(true);
    await waitFor(async () => expect(await storedSelection(storage)).toBeNull());
  });

  it('keeps a valid saved zone when the directory arrives', async () => {
    const storage = memoryStorage();
    await createLocationStore(storage).write(SELECTION);

    const store = createLocationStore(storage);
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.stale).toBe(false);
    expect(result.current.selection?.zoneId).toBe(ZONE_ID);
  });

  it('persists a new choice and closes the picker', async () => {
    const storage = memoryStorage();
    const store = createLocationStore(storage);
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));

    await waitFor(() => expect(result.current.status).toBe('needsSelection'));

    let accepted = false;
    await act(async () => {
      accepted = result.current.choose(CITY_ID, ZONE_ID_2);
    });

    expect(accepted).toBe(true);
    expect(result.current.selection?.zoneId).toBe(ZONE_ID_2);
    expect(result.current.choosing).toBe(false);
    expect(await store.read()).toMatchObject({ zoneId: ZONE_ID_2, zoneNameAr: 'حي الأربعين' });
  });

  it('refuses a zone that is not one of the city zones', async () => {
    const store = createLocationStore(memoryStorage());
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));
    await waitFor(() => expect(result.current.status).toBe('needsSelection'));

    const otherCity = 'b2000000-0000-0000-0000-00000000000b';
    let accepted = true;
    await act(async () => {
      accepted = result.current.choose(otherCity, ZONE_ID);
    });

    expect(accepted).toBe(false);
    expect(result.current.selection).toBeNull();
    expect(await store.read()).toBeNull();
  });

  it('opens and closes the picker around an existing choice', async () => {
    const storage = memoryStorage();
    const store = createLocationStore(storage);
    await store.write(SELECTION);

    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      result.current.openPicker();
    });
    expect(result.current.choosing).toBe(true);

    await act(async () => {
      result.current.closePicker();
    });
    expect(result.current.choosing).toBe(false);
    expect(result.current.selection?.zoneId).toBe(ZONE_ID);
  });

  it('never dismisses the picker before a first choice exists', async () => {
    const store = createLocationStore(memoryStorage());
    const { result } = await renderHook(() => useCustomerLocation(store, feedOf(DIRECTORY)));
    await waitFor(() => expect(result.current.status).toBe('needsSelection'));

    await act(async () => {
      result.current.closePicker();
    });

    expect(result.current.choosing).toBe(true);
  });
});
