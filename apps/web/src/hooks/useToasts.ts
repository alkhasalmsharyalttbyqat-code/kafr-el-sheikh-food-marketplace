import { useCallback, useMemo, useRef, useState } from 'react';
import type { ToastItem } from '../components/Toasts';

const LIFETIME_MS = 6_000;

export function useToasts() {
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = nextId.current++;
      setItems((current) => [...current, { id, message, tone }]);
      setTimeout(() => dismiss(id), LIFETIME_MS);
    },
    [dismiss],
  );

  return useMemo(() => ({ items, push, dismiss }), [items, push, dismiss]);
}
