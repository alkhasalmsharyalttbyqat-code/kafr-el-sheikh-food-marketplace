import { compareInstants } from './instant';
import type { MerchantOrder } from './types';

export interface BoardState {
  readonly orders: readonly MerchantOrder[];
  /** Orders whose newest event tied with the known row and must be re-read. */
  readonly needsRefetch: readonly string[];
}

export const EMPTY_BOARD: BoardState = { orders: [], needsRefetch: [] };

export type MergeReason = 'inserted' | 'updated' | 'duplicate' | 'stale' | 'ambiguous';

export interface MergeResult {
  readonly state: BoardState;
  readonly reason: MergeReason;
}

export interface SnapshotResult {
  readonly state: BoardState;
  readonly added: number;
  readonly updated: number;
  readonly removed: number;
}

function newestFirst(orders: readonly MerchantOrder[]): MerchantOrder[] {
  return [...orders].sort((left, right) => {
    const byTime = compareInstants(right.placedAt, left.placedAt);
    return byTime !== 0 ? byTime : left.orderNumber.localeCompare(right.orderNumber);
  });
}

function sameContent(left: MerchantOrder, right: MerchantOrder): boolean {
  return left.status === right.status && left.totalPiastres === right.totalPiastres;
}

/**
 * Applies one realtime row to the board.
 *
 * Realtime gives no ordering guarantee: a retried event, or two events that
 * arrive out of order, must not move an order backwards. A row is accepted only
 * when its `updated_at` is strictly newer than the one already on screen. When
 * the timestamps tie but the content differs, the board keeps what it has and
 * asks for a single re-read instead of guessing.
 */
export function mergeOrder(state: BoardState, incoming: MerchantOrder): MergeResult {
  const existing = state.orders.find((order) => order.id === incoming.id);

  if (existing === undefined) {
    return {
      state: { orders: newestFirst([...state.orders, incoming]), needsRefetch: state.needsRefetch },
      reason: 'inserted',
    };
  }

  const comparison = compareInstants(incoming.updatedAt, existing.updatedAt);

  if (comparison < 0) {
    return { state, reason: 'stale' };
  }

  if (comparison === 0) {
    if (sameContent(incoming, existing)) {
      return { state, reason: 'duplicate' };
    }
    const needsRefetch = state.needsRefetch.includes(incoming.id)
      ? state.needsRefetch
      : [...state.needsRefetch, incoming.id];
    return { state: { orders: state.orders, needsRefetch }, reason: 'ambiguous' };
  }

  // A realtime row carries no line count; keep the one already known.
  const next = incoming.itemCount === 0 ? { ...incoming, itemCount: existing.itemCount } : incoming;

  return {
    state: {
      orders: newestFirst(state.orders.map((order) => (order.id === incoming.id ? next : order))),
      needsRefetch: state.needsRefetch.filter((id) => id !== incoming.id),
    },
    reason: 'updated',
  };
}

/**
 * Replaces the board with a server read. Used on first load and after a
 * reconnect, where the server — not the event stream — is the truth.
 */
export function mergeSnapshot(
  state: BoardState,
  snapshot: readonly MerchantOrder[],
): SnapshotResult {
  const previous = new Map(state.orders.map((order) => [order.id, order]));
  const incoming = new Set(snapshot.map((order) => order.id));

  let added = 0;
  let updated = 0;
  for (const order of snapshot) {
    const current = previous.get(order.id);
    if (current === undefined) {
      added += 1;
    } else if (compareInstants(order.updatedAt, current.updatedAt) > 0) {
      updated += 1;
    }
  }

  const removed = state.orders.filter((order) => !incoming.has(order.id)).length;

  return {
    state: { orders: newestFirst(snapshot), needsRefetch: [] },
    added,
    updated,
    removed,
  };
}
