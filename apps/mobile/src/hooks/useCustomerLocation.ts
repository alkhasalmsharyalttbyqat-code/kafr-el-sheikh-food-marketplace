import { useCallback, useEffect, useState } from 'react';
import { findSelection, type LocationSelection } from '@kfs/catalog';

import type { LocationStore } from '../lib/locationStore';
import type { LocationsFeed } from './useLocations';

export type CustomerLocationStatus = 'loading' | 'needsSelection' | 'ready';

export interface CustomerLocation {
  readonly status: CustomerLocationStatus;
  /** The confirmed choice. Kept while the picker is open so cancelling works. */
  readonly selection: LocationSelection | null;
  /** True when the picker should cover the feed, either on first run or on change. */
  readonly choosing: boolean;
  /** The saved zone no longer exists in the directory (deactivated or re-parented). */
  readonly stale: boolean;
  readonly directory: LocationsFeed['directory'];
  readonly directoryStatus: LocationsFeed['status'];
  readonly directoryError: LocationsFeed['error'];
  readonly choose: (cityId: string, zoneId: string) => boolean;
  readonly openPicker: () => void;
  readonly closePicker: () => void;
  readonly reloadDirectory: () => void;
}

/**
 * Owns the customer's location: restores it before the network answers, keeps
 * the feed usable when the directory request fails, and drops a saved zone the
 * server no longer serves. `list_city_restaurants` remains the authority; this
 * only stops obviously stale ids from ever reaching it.
 */
export function useCustomerLocation(store: LocationStore, feed: LocationsFeed): CustomerLocation {
  const [selection, setSelection] = useState<LocationSelection | null>(null);
  const [restored, setRestored] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let alive = true;

    void store
      .read()
      .then((saved) => {
        if (!alive) return;
        setSelection(saved);
        setRestored(true);
      })
      .catch(() => {
        if (alive) setRestored(true);
      });

    return () => {
      alive = false;
    };
  }, [store]);

  useEffect(() => {
    if (!restored || selection === null || feed.directory === null) return;
    if (findSelection(feed.directory, selection.cityId, selection.zoneId) !== null) return;

    setSelection(null);
    setStale(true);
    setChoosing(true);
    void store.clear();
  }, [restored, selection, feed.directory, store]);

  const choose = useCallback(
    (cityId: string, zoneId: string) => {
      if (feed.directory === null) return false;

      const resolved = findSelection(feed.directory, cityId, zoneId);
      if (resolved === null) return false;

      setSelection(resolved);
      setChoosing(false);
      setStale(false);
      void store.write(resolved);
      return true;
    },
    [feed.directory, store],
  );

  const openPicker = useCallback(() => {
    setChoosing(true);
  }, []);

  const closePicker = useCallback(() => {
    setChoosing((current) => {
      if (!current) return current;
      // Nothing to go back to on first run: the picker stays.
      return selection === null ? true : false;
    });
  }, [selection]);

  const status: CustomerLocationStatus = !restored
    ? 'loading'
    : selection !== null
      ? 'ready'
      : feed.status === 'loading'
        ? 'loading'
        : 'needsSelection';

  return {
    status,
    selection,
    choosing: choosing || (status === 'needsSelection' && selection === null),
    stale,
    directory: feed.directory,
    directoryStatus: feed.status,
    directoryError: feed.error,
    choose,
    openPicker,
    closePicker,
    reloadDirectory: feed.reload,
  };
}
