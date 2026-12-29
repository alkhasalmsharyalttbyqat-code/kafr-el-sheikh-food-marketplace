import { useCallback, useEffect, useState } from 'react';
import type { CatalogFailure, CatalogService, LocationDirectory } from '@kfs/catalog';

export interface LocationsFeed {
  readonly status: 'loading' | 'ready' | 'error';
  readonly directory: LocationDirectory | null;
  readonly error: CatalogFailure | null;
  readonly reload: () => void;
}

/**
 * One request for the whole picker. The directory is small (every active zone
 * of every published city) and is fetched once per app launch, retried only
 * when the customer asks.
 */
export function useLocations(service: CatalogService | null): LocationsFeed {
  const [status, setStatus] = useState<LocationsFeed['status']>('loading');
  const [directory, setDirectory] = useState<LocationDirectory | null>(null);
  const [error, setError] = useState<CatalogFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (service === null) return;

    let alive = true;
    setStatus((current) => (current === 'ready' ? current : 'loading'));
    setError(null);

    void service.locations().then((result) => {
      if (!alive) return;
      if (result.ok) {
        setDirectory(result.data);
        setStatus('ready');
      } else {
        setError(result);
        setStatus('error');
      }
    });

    return () => {
      alive = false;
    };
  }, [service, attempt]);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { status, directory, error, reload };
}
