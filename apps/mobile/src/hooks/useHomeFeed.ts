import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogFailure, CatalogService, CityRow } from '@kfs/catalog';

export const HOME_PAGE_SIZE = 12;

export interface HomeFeed {
  readonly rows: readonly CityRow[];
  readonly status: 'loading' | 'ready' | 'error';
  /** Failure of the first page: there is nothing to show. */
  readonly error: CatalogFailure | null;
  /** Failure of a later page: the rows already on screen stay valid. */
  readonly moreError: CatalogFailure | null;
  readonly loadingMore: boolean;
  /** A reload of the first page is running while rows are on screen. */
  readonly refreshing: boolean;
  readonly hasMore: boolean;
  readonly refresh: () => void;
  readonly loadMore: () => void;
}

/**
 * Every request carries the generation it started in. A refresh (or unmount)
 * bumps the generation, so a slow first page can never overwrite newer rows.
 */
export function useHomeFeed(
  service: CatalogService,
  cityId: string | null,
  zoneId: string | null = null,
): HomeFeed {
  const [rows, setRows] = useState<readonly CityRow[]>([]);
  const [status, setStatus] = useState<HomeFeed['status']>('loading');
  const [error, setError] = useState<CatalogFailure | null>(null);
  const [moreError, setMoreError] = useState<CatalogFailure | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const current = (generation.current += 1);
    const alive = () => generation.current === current;

    setStatus('loading');
    setError(null);
    setMoreError(null);
    setLoadingMore(false);

    if (cityId === null) {
      setRows([]);
      setNextCursor(null);
    } else {
      void service.cityPage({ cityId, zoneId, limit: HOME_PAGE_SIZE }).then((result) => {
        if (!alive()) return;
        if (result.ok) {
          setRows(result.data.rows);
          setNextCursor(result.data.nextCursor);
          setStatus('ready');
        } else {
          setError(result);
          setStatus('error');
        }
      });
    }

    return () => {
      generation.current += 1;
    };
  }, [service, cityId, zoneId, attempt]);

  const refresh = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (cityId === null || nextCursor === null || loadingMore) return;

    const current = generation.current;
    setLoadingMore(true);
    setMoreError(null);

    void service
      .cityPage({ cityId, zoneId, limit: HOME_PAGE_SIZE, cursor: nextCursor })
      .then((result) => {
        if (generation.current !== current) return;
        setLoadingMore(false);

        if (!result.ok) {
          setMoreError(result);
          return;
        }
        setRows((previous) => [...previous, ...result.data.rows]);
        setNextCursor(result.data.nextCursor);
      });
  }, [cityId, zoneId, nextCursor, loadingMore, service]);

  return {
    rows,
    status,
    error,
    moreError,
    loadingMore,
    refreshing: status === 'loading' && rows.length > 0,
    hasMore: nextCursor !== null,
    refresh,
    loadMore,
  };
}
