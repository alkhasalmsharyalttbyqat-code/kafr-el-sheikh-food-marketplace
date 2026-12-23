import { useCallback, useEffect, useState } from 'react';

import type { CityLookup } from '../services/city';

export type CityState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly cityId: string }
  | { readonly status: 'missing' }
  | { readonly status: 'error' };

export interface CityResolution {
  readonly state: CityState;
  readonly retry: () => void;
}

export function useCityId(lookup: CityLookup | null, code: string): CityResolution {
  const [state, setState] = useState<CityState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (lookup === null) return;

    let alive = true;
    setState({ status: 'loading' });

    lookup
      .byCode(code)
      .then((cityId) => {
        if (!alive) return;
        setState(cityId === null ? { status: 'missing' } : { status: 'ready', cityId });
      })
      .catch(() => {
        if (alive) setState({ status: 'error' });
      });

    return () => {
      alive = false;
    };
  }, [lookup, code, attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { state, retry };
}
