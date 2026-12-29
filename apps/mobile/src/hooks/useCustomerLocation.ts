import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type {
  CatalogFailure,
  CatalogService,
  LocationDirectory,
  LocationSelection,
} from '@kfs/catalog';

import { defaultLocationStore, type LocationStore } from '../lib/locationStore';
import { useLocations, type LocationsStatus } from './useLocations';

export interface CustomerLocation {
  readonly status: LocationsStatus;
  readonly directory: LocationDirectory | null;
  readonly selection: LocationSelection | null;
  readonly error: CatalogFailure | null;
  readonly isEmpty: boolean;
  readonly retry: () => void;
  readonly select: (cityId: string, zoneId: string) => LocationSelection | null;
  readonly selectGovernorate: (governorateId: string) => LocationSelection | null;
  readonly selectCity: (cityId: string) => LocationSelection | null;
  readonly selectZone: (zoneId: string) => LocationSelection | null;
  readonly clear: () => void;
}

export interface CustomerLocationOptions {
  /** Injected by tests; the app shares `defaultLocationStore` between screens. */
  readonly store?: LocationStore;
}

/**
 * Binds the shared location store to the directory loaded by `useLocations`.
 *
 * A successful refresh is pushed into the store, where `findSelection`
 * re-checks the saved zone and drops it when it was deactivated or moved. A
 * failed refresh leaves the last valid choice untouched, so the header still
 * has a name to render.
 */
export function useCustomerLocation(
  service: CatalogService,
  options: CustomerLocationOptions = {},
): CustomerLocation {
  const store = options.store ?? defaultLocationStore;
  const locations = useLocations(service);
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  const { status, error, isEmpty, retry } = locations;
  const fetchedDirectory = locations.directory;
  const directory = fetchedDirectory ?? state.directory;

  useEffect(() => {
    if (status === 'ready' && fetchedDirectory !== null) {
      store.setDirectory(fetchedDirectory);
    }
  }, [store, status, fetchedDirectory]);

  // The store may not have seen the latest directory yet on the render where it
  // first arrives; sync it once before resolving a tap.
  const syncDirectory = useCallback(() => {
    if (directory !== null && store.getState().directory !== directory) {
      store.setDirectory(directory);
    }
  }, [store, directory]);

  const select = useCallback(
    (cityId: string, zoneId: string) => {
      syncDirectory();
      return store.select(cityId, zoneId);
    },
    [store, syncDirectory],
  );

  const selectGovernorate = useCallback(
    (governorateId: string) => {
      syncDirectory();
      return store.selectGovernorate(governorateId);
    },
    [store, syncDirectory],
  );

  const selectCity = useCallback(
    (cityId: string) => {
      syncDirectory();
      return store.selectCity(cityId);
    },
    [store, syncDirectory],
  );

  const selectZone = useCallback(
    (zoneId: string) => {
      syncDirectory();
      return store.selectZone(zoneId);
    },
    [store, syncDirectory],
  );

  const clear = useCallback(() => {
    store.clear();
  }, [store]);

  return useMemo(
    () => ({
      status,
      directory,
      selection: state.selection,
      error,
      isEmpty,
      retry,
      select,
      selectGovernorate,
      selectCity,
      selectZone,
      clear,
    }),
    [
      status,
      directory,
      state.selection,
      error,
      isEmpty,
      retry,
      select,
      selectGovernorate,
      selectCity,
      selectZone,
      clear,
    ],
  );
}
