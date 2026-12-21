import { useCallback, useEffect, useState } from 'react';
import type { AdminResult } from '@kfs/admin';
import { t } from '@kfs/shared';

export type AsyncState<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly data: T };

export function useAsync<T>(load: () => Promise<AdminResult<T>>) {
  const [state, setState] = useState<AsyncState<T>>({ kind: 'loading' });
  const [token, setToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'loading' });
    void load().then((result) => {
      if (cancelled) return;
      setState(
        result.ok
          ? { kind: 'ready', data: result.data }
          : { kind: 'error', message: result.messageAr || t('common.error') },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [load, token]);

  const reload = useCallback(() => setToken((current) => current + 1), []);

  return { state, reload };
}
