import { isTerminal, nextStatuses, t, type OrderStatus } from '@kfs/shared';

export type ActionTone = 'primary' | 'danger';

export interface MerchantAction {
  readonly status: OrderStatus;
  readonly label: string;
  readonly tone: ActionTone;
  /** The RPC refuses cancelled/rejected without a reason of three characters. */
  readonly requiresReason: boolean;
}

const ACTION_LABEL_KEYS = {
  confirmed: 'merchant.action.confirmed',
  rejected: 'merchant.action.rejected',
  cancelled: 'merchant.action.cancelled',
  preparing: 'merchant.action.preparing',
  out_for_delivery: 'merchant.action.out_for_delivery',
  delivered: 'merchant.action.delivered',
} as const;

const DANGER_TARGETS: readonly OrderStatus[] = ['cancelled', 'rejected'];
const REASON_TARGETS: readonly OrderStatus[] = ['cancelled', 'rejected'];

/**
 * The buttons a merchant may press on an order. Derived from the shared matrix,
 * which mirrors `app.order_transition_allowed`; the database re-checks anyway,
 * so a stale screen cannot move an order somewhere illegal.
 */
export function merchantActions(status: OrderStatus): readonly MerchantAction[] {
  return nextStatuses(status, 'merchant').map((target) => ({
    status: target,
    label: t(ACTION_LABEL_KEYS[target as keyof typeof ACTION_LABEL_KEYS]),
    tone: DANGER_TARGETS.includes(target) ? 'danger' : 'primary',
    requiresReason: REASON_TARGETS.includes(target),
  }));
}

export function primaryAction(status: OrderStatus): MerchantAction | null {
  return merchantActions(status).find((action) => action.tone === 'primary') ?? null;
}

export function isOpen(status: OrderStatus): boolean {
  return !isTerminal(status);
}
