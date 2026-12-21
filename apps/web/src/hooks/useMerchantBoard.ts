import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMPTY_BOARD,
  INITIAL_CONNECTION,
  mergeOrder,
  mergeSnapshot,
  nextBackoffMs,
  reduceConnection,
  type BoardState,
  type ChannelStatus,
  type ConnectionEvent,
  type ConnectionSnapshot,
  type MerchantOrder,
  type MerchantOrdersService,
  type OrderStatus,
} from '@kfs/orders';

export interface BoardSubscriptionLike {
  unsubscribe(): void;
}

export interface BoardDeps {
  readonly restaurantId: string;
  readonly service: MerchantOrdersService;
  readonly subscribe: (handlers: {
    onOrder: (order: MerchantOrder) => void;
    onStatus: (status: ChannelStatus) => void;
  }) => BoardSubscriptionLike;
  /** Debounce before a re-read, so a burst of events costs one query. */
  readonly resyncDelayMs?: number;
}

export interface ActionResult {
  readonly ok: boolean;
  readonly message?: string;
}

export interface BoardController {
  readonly board: BoardState;
  readonly connection: ConnectionSnapshot;
  readonly loading: boolean;
  readonly error: string | null;
  readonly busyOrderId: string | null;
  reload: () => Promise<void>;
  changeStatus: (orderId: string, status: OrderStatus, note?: string) => Promise<ActionResult>;
  cancel: (orderId: string, reason: string) => Promise<ActionResult>;
}

const DEFAULT_RESYNC_DELAY_MS = 300;

export function useMerchantBoard(deps: BoardDeps): BoardController {
  const { restaurantId, service, subscribe } = deps;
  const resyncDelayMs = deps.resyncDelayMs ?? DEFAULT_RESYNC_DELAY_MS;

  const [board, setBoard] = useState<BoardState>(EMPTY_BOARD);
  const [connection, setConnection] = useState<ConnectionSnapshot>(INITIAL_CONNECTION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const boardRef = useRef<BoardState>(EMPTY_BOARD);
  const connectionRef = useRef<ConnectionSnapshot>(INITIAL_CONNECTION);
  const subscriptionRef = useRef<BoardSubscriptionLike | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resyncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const applyBoard = useCallback((next: BoardState) => {
    boardRef.current = next;
    setBoard(next);
  }, []);

  const reload = useCallback(async () => {
    const result = await service.loadBoard(restaurantId);
    if (!alive.current) return;
    if (result.ok) {
      applyBoard(mergeSnapshot(boardRef.current, result.data).state);
      setError(null);
    } else {
      setError(result.messageAr);
    }
    setLoading(false);
  }, [applyBoard, restaurantId, service]);

  const scheduleResync = useCallback(() => {
    if (resyncTimer.current !== null) return;
    resyncTimer.current = setTimeout(() => {
      resyncTimer.current = null;
      void reload();
    }, resyncDelayMs);
  }, [reload, resyncDelayMs]);

  const clearReconnect = useCallback(() => {
    if (reconnectTimer.current !== null) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
  }, []);

  const connectRef = useRef<() => void>(() => undefined);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimer.current !== null) return;
    const delay = nextBackoffMs(connectionRef.current.attempts);
    reconnectTimer.current = setTimeout(() => {
      reconnectTimer.current = null;
      const next = reduceConnection(connectionRef.current, { type: 'retry-scheduled' });
      connectionRef.current = next;
      setConnection(next);
      connectRef.current();
    }, delay);
  }, []);

  const connect = useCallback(() => {
    subscriptionRef.current?.unsubscribe();
    subscriptionRef.current = subscribe({
      onOrder: (incoming) => {
        if (!alive.current) return;
        const result = mergeOrder(boardRef.current, incoming);
        if (result.reason === 'inserted' || result.reason === 'updated') {
          applyBoard(result.state);
        }
        // A realtime row carries no line count, and a tie needs the server's word.
        if (incoming.itemCount === 0 || result.reason === 'ambiguous') scheduleResync();
      },
      onStatus: (status) => {
        if (!alive.current) return;
        const next = reduceConnection(connectionRef.current, { type: 'channel', status });
        connectionRef.current = next;
        setConnection(next);

        if (status === 'SUBSCRIBED') {
          clearReconnect();
          if (next.resync) scheduleResync();
        } else {
          scheduleReconnect();
        }
      },
    });
  }, [applyBoard, clearReconnect, scheduleReconnect, scheduleResync, subscribe]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    alive.current = true;
    setLoading(true);
    void reload();
    connect();

    const applyConnectionEvent = (event: ConnectionEvent) => {
      const next = reduceConnection(connectionRef.current, event);
      connectionRef.current = next;
      setConnection(next);
      return next;
    };

    const goOffline = () => applyConnectionEvent({ type: 'browser-offline' });
    const goOnline = () => {
      const next = applyConnectionEvent({ type: 'browser-online' });
      if (next.state === 'reconnecting') connect();
    };

    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);

    return () => {
      alive.current = false;
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      subscriptionRef.current?.unsubscribe();
      subscriptionRef.current = null;
      clearReconnect();
      if (resyncTimer.current !== null) {
        clearTimeout(resyncTimer.current);
        resyncTimer.current = null;
      }
    };
  }, [clearReconnect, connect, reload]);

  const runAction = useCallback(
    async (
      orderId: string,
      action: () => Promise<{ ok: boolean; messageAr?: string; data?: MerchantOrder | null }>,
    ): Promise<ActionResult> => {
      setBusyOrderId(orderId);
      try {
        const result = await action();
        if (!alive.current) return { ok: false };
        if (!result.ok) {
          return { ok: false, message: result.messageAr };
        }
        if (result.data) {
          applyBoard(mergeOrder(boardRef.current, result.data).state);
        } else {
          // The write went through but the row could not be re-read.
          scheduleResync();
        }
        return { ok: true };
      } finally {
        if (alive.current) setBusyOrderId(null);
      }
    },
    [applyBoard, scheduleResync],
  );

  const changeStatus = useCallback(
    (orderId: string, status: OrderStatus, note?: string) =>
      runAction(orderId, async () => {
        const result = await service.changeStatus({ orderId, status, note });
        return result.ok ? { ok: true, data: result.data } : result;
      }),
    [runAction, service],
  );

  const cancel = useCallback(
    (orderId: string, reason: string) =>
      runAction(orderId, async () => {
        const result = await service.cancel({ orderId, reason });
        return result.ok ? { ok: true, data: result.data } : result;
      }),
    [runAction, service],
  );

  return { board, connection, loading, error, busyOrderId, reload, changeStatus, cancel };
}
