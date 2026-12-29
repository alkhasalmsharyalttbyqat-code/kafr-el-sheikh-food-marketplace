import { useCallback, useEffect, useRef, useState } from 'react';
import {
  catalogFailure,
  type CatalogFailure,
  type CatalogService,
  type LocationDirectory,
} from '@kfs/catalog';

export type LocationsStatus = 'loading' | 'ready' | 'error';

export interface LocationsResult {
  readonly status: LocationsStatus;
  readonly directory: LocationDirectory | null;
  readonly error: CatalogFailure | null;
  /** The directory loaded but has no governorate/city/zone to offer. */
  readonly isEmpty: boolean;
  readonly retry: () => void;
}

interface LocationsState {
  readonly status: LocationsStatus;
  readonly directory: LocationDirectory | null;
  readonly error: CatalogFailure | null;
}

const INITIAL_STATE: LocationsState = {
  status: 'loading',
  directory: null,
  error: null,
};

/**
 * Loads the public location directory through `CatalogService.locations`,
 * which is backed by `CatalogGateway.listPublicLocations` — the phone never
 * queries the geography tables directly.
 *
 * Every request carries the generation it started in, so a slow older response
 * (or a response that lands after unmount) cannot overwrite a newer one.
 */
export function useLocations(service: CatalogService): LocationsResult {
  const [state, setState] = useState<LocationsState>(INITIAL_STATE);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const current = (generation.current += 1);
    const alive = () => generation.current === current;

    setState((previous) =>
      previous.status === 'loading' && previous.error === null
        ? previous
        : { status: 'loading', directory: previous.directory, error: null },
    );

    void service
      .locations()
      .then((result) => {
        if (!alive()) return;
        if (result.ok) {
          setState({ status: 'ready', directory: result.data, error: null });
        } else {
          setState((previous) => ({
            status: 'error',
            directory: previous.directory,
            error: result,
          }));
        }
      })
      .catch(() => {
        if (!alive()) return;
        setState((previous) => ({
          status: 'error',
          directory: previous.directory,
          error: catalogFailure('unexpected'),
        }));
      });

    return () => {
      generation.current += 1;
    };
  }, [service, attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const isEmpty =
    state.status === 'ready' &&
    state.directory !== null &&
    state.directory.governorates.length === 0;

  return { ...state, isEmpty, retry };
}
