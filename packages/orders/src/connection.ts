export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

export type ConnectionEvent =
  | { readonly type: 'channel'; readonly status: ChannelStatus }
  | { readonly type: 'browser-offline' }
  | { readonly type: 'browser-online' }
  | { readonly type: 'retry-scheduled' };

export interface ConnectionSnapshot {
  readonly state: ConnectionState;
  /** Consecutive failures, reset by a successful subscribe. */
  readonly attempts: number;
  /** True for the single transition that follows a drop: the board must re-read. */
  readonly resync: boolean;
}

export const INITIAL_CONNECTION: ConnectionSnapshot = {
  state: 'connecting',
  attempts: 0,
  resync: false,
};

export interface BackoffOptions {
  readonly baseMs?: number;
  readonly maxMs?: number;
  readonly random?: () => number;
}

/**
 * Exponential backoff with jitter, capped. Jitter keeps a shop with three
 * tablets from reconnecting in lockstep after the network returns.
 */
export function nextBackoffMs(attempt: number, options: BackoffOptions = {}): number {
  const baseMs = options.baseMs ?? 1_000;
  const maxMs = options.maxMs ?? 30_000;
  const random = options.random ?? Math.random;
  const exponent = Math.max(0, Math.min(attempt, 10));
  const ceiling = Math.min(baseMs * 2 ** exponent, maxMs);
  const half = ceiling / 2;
  return Math.round(half + random() * half);
}

/**
 * The connection indicator, as a pure reducer so every transition can be tested
 * without a socket. `resync` is emitted exactly once when the board comes back
 * from a drop, which is when missed events have to be replaced by a server read.
 */
export function reduceConnection(
  current: ConnectionSnapshot,
  event: ConnectionEvent,
): ConnectionSnapshot {
  switch (event.type) {
    case 'browser-offline':
      return { state: 'offline', attempts: current.attempts, resync: false };

    case 'browser-online':
      return current.state === 'offline'
        ? { state: 'reconnecting', attempts: current.attempts, resync: false }
        : current;

    case 'retry-scheduled':
      return {
        state: current.state === 'offline' ? 'offline' : 'reconnecting',
        attempts: current.attempts + 1,
        resync: false,
      };

    case 'channel': {
      if (event.status === 'SUBSCRIBED') {
        const resync = current.state === 'reconnecting' || current.state === 'offline';
        return { state: 'live', attempts: 0, resync };
      }
      if (current.state === 'offline') {
        return { state: 'offline', attempts: current.attempts + 1, resync: false };
      }
      return { state: 'reconnecting', attempts: current.attempts + 1, resync: false };
    }

    default:
      return current;
  }
}
