import { t } from './i18n/index';
import type { TranslationKey } from './i18n/index';

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'rejected',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ACTORS = ['customer', 'merchant', 'admin', 'system'] as const;
export type Actor = (typeof ACTORS)[number];

type Allowed = Readonly<Partial<Record<OrderStatus, readonly Actor[]>>>;

/**
 * The single source of truth for order transitions. The database function in P5
 * must implement exactly this matrix; the test suite below pins it.
 */
export const TRANSITIONS: Readonly<Record<OrderStatus, Allowed>> = {
  pending: {
    confirmed: ['merchant', 'admin', 'system'],
    rejected: ['merchant', 'admin'],
    cancelled: ['customer', 'merchant', 'admin'],
  },
  confirmed: {
    preparing: ['merchant', 'admin'],
    cancelled: ['customer', 'merchant', 'admin'],
  },
  preparing: {
    out_for_delivery: ['merchant', 'admin'],
    cancelled: ['merchant', 'admin'],
  },
  out_for_delivery: {
    delivered: ['merchant', 'admin', 'system'],
    cancelled: ['admin'],
  },
  delivered: {},
  cancelled: {},
  rejected: {},
};

export const TERMINAL_STATUSES: readonly OrderStatus[] = ['delivered', 'cancelled', 'rejected'];

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isTerminal(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  const allowed = TRANSITIONS[from][to];
  return allowed ? allowed.includes(actor) : false;
}

export function nextStatuses(from: OrderStatus, actor: Actor): readonly OrderStatus[] {
  return (Object.keys(TRANSITIONS[from]) as OrderStatus[]).filter((to) =>
    canTransition(from, to, actor),
  );
}

/** OD-11: a customer may cancel until the order is confirmed, and within 5 minutes. */
export const CUSTOMER_CANCEL_WINDOW_MS = 5 * 60 * 1000;

export function canCustomerCancel(
  status: OrderStatus,
  placedAt: Date,
  now: Date = new Date(),
): boolean {
  if (status !== 'pending' && status !== 'confirmed') return false;
  const elapsed = now.getTime() - placedAt.getTime();
  return elapsed >= 0 && elapsed <= CUSTOMER_CANCEL_WINDOW_MS;
}

const STATUS_LABEL_KEYS: Readonly<Record<OrderStatus, TranslationKey>> = {
  pending: 'order.status.pending',
  confirmed: 'order.status.confirmed',
  preparing: 'order.status.preparing',
  out_for_delivery: 'order.status.out_for_delivery',
  delivered: 'order.status.delivered',
  cancelled: 'order.status.cancelled',
  rejected: 'order.status.rejected',
};

export function statusLabel(status: OrderStatus): string {
  return t(STATUS_LABEL_KEYS[status]);
}
