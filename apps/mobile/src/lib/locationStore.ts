import {
  findSelection,
  type LocationCity,
  type LocationDirectory,
  type LocationSelection,
} from '@kfs/catalog';

/**
 * The customer's location is a single shared choice: the directory is cached
 * with it so `findSelection` can re-check it whenever fresh data arrives, and
 * so the header keeps rendering while a request is offline.
 */
export interface LocationState {
  readonly directory: LocationDirectory | null;
  readonly selection: LocationSelection | null;
}

export const EMPTY_LOCATION_STATE: LocationState = {
  directory: null,
  selection: null,
};

export interface LocationStore {
  getState(): LocationState;
  subscribe(listener: () => void): () => void;
  /** Re-resolves the current choice against a fresh directory, dropping it when its zone is gone. */
  setDirectory(directory: LocationDirectory): void;
  /** Resolves a city/zone pair; an unknown or mismatched pair returns null and keeps the current choice. */
  select(cityId: string, zoneId: string): LocationSelection | null;
  /** Switches governorate, keeping the current zone when it still belongs to it. */
  selectGovernorate(governorateId: string): LocationSelection | null;
  /** Switches city, keeping the current zone when the city still serves it. */
  selectCity(cityId: string): LocationSelection | null;
  /** Switches zone, following it to whichever city serves it. */
  selectZone(zoneId: string): LocationSelection | null;
  /** Drops the choice but keeps the directory usable. */
  clear(): void;
}

/**
 * Names are part of the cached choice, so an equal-but-recreated resolution must
 * keep the previous object: the hook hands this value to React and to the header.
 */
function sameSelection(left: LocationSelection | null, right: LocationSelection | null): boolean {
  if (left === right) return true;
  if (left === null || right === null) return false;
  return (
    left.governorateId === right.governorateId &&
    left.governorateNameAr === right.governorateNameAr &&
    left.cityId === right.cityId &&
    left.cityNameAr === right.cityNameAr &&
    left.zoneId === right.zoneId &&
    left.zoneNameAr === right.zoneNameAr
  );
}

function findCity(directory: LocationDirectory, cityId: string): LocationCity | null {
  for (const governorate of directory.governorates) {
    const city = governorate.cities.find((candidate) => candidate.id === cityId);
    if (city !== undefined) return city;
  }
  return null;
}

export function createLocationStore(initial: LocationState = EMPTY_LOCATION_STATE): LocationStore {
  let state = initial;
  const listeners = new Set<() => void>();

  function commit(next: LocationState): void {
    if (next.directory === state.directory && next.selection === state.selection) return;
    state = next;
    for (const listener of listeners) listener();
  }

  /**
   * Commits a resolved choice only when its values differ. Returns the stored
   * object, which stays referentially stable across equal re-resolutions.
   */
  function applySelection(selection: LocationSelection | null): LocationSelection | null {
    if (!sameSelection(state.selection, selection)) {
      commit({ directory: state.directory, selection });
      return selection;
    }
    return state.selection;
  }

  const store: LocationStore = {
    getState: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setDirectory(directory) {
      const previous = state.selection;
      const resolved =
        previous === null ? null : findSelection(directory, previous.cityId, previous.zoneId);
      const selection = sameSelection(previous, resolved) ? previous : resolved;
      commit({ directory, selection });
    },

    select(cityId, zoneId) {
      if (state.directory === null) return null;
      const selection = findSelection(state.directory, cityId, zoneId);
      if (selection === null) return null;
      return applySelection(selection);
    },

    selectGovernorate(governorateId) {
      const directory = state.directory;
      if (directory === null) return null;

      const current = state.selection;
      if (current !== null && current.governorateId === governorateId) {
        const kept = findSelection(directory, current.cityId, current.zoneId);
        if (kept !== null) return applySelection(kept);
      }

      const governorate = directory.governorates.find(
        (candidate) => candidate.id === governorateId,
      );
      if (governorate === undefined) return null;

      const city = governorate.cities.find((candidate) => candidate.zones.length > 0);
      const zone = city?.zones[0];
      if (city === undefined || zone === undefined) return null;
      return store.select(city.id, zone.id);
    },

    selectCity(cityId) {
      const directory = state.directory;
      if (directory === null) return null;

      const city = findCity(directory, cityId);
      if (city === null || city.zones.length === 0) return null;

      const current = state.selection;
      const preferred =
        current === null ? undefined : city.zones.find((zone) => zone.id === current.zoneId);
      const zone = preferred ?? city.zones[0];
      if (zone === undefined) return null;
      return store.select(cityId, zone.id);
    },

    selectZone(zoneId) {
      const directory = state.directory;
      if (directory === null) return null;

      const current = state.selection;
      if (current !== null) {
        const kept = findSelection(directory, current.cityId, zoneId);
        if (kept !== null) return applySelection(kept);
      }

      for (const governorate of directory.governorates) {
        for (const city of governorate.cities) {
          if (city.zones.some((zone) => zone.id === zoneId)) {
            return store.select(city.id, zoneId);
          }
        }
      }
      return null;
    },

    clear() {
      applySelection(null);
    },
  };

  return store;
}

/** One store for the running app; tests pass their own to stay isolated. */
export const defaultLocationStore = createLocationStore();
