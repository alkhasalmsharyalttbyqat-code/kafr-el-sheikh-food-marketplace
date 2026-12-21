import { statusLabel, type OrderStatus } from '@kfs/shared';

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge badge--${status}`}>{statusLabel(status)}</span>;
}
