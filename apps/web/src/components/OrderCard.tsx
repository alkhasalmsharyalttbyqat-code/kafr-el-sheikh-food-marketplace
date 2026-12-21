import type { MerchantOrder, OrderStatus } from '@kfs/orders';
import { primaryAction } from '@kfs/orders';
import { formatEGP, t } from '@kfs/shared';
import { StatusBadge } from './StatusBadge';

export interface OrderCardProps {
  readonly order: MerchantOrder;
  readonly busy: boolean;
  readonly onOpen: (order: MerchantOrder) => void;
  readonly onPrimary: (order: MerchantOrder, status: OrderStatus) => void;
}

export function OrderCard({ order, busy, onOpen, onPrimary }: OrderCardProps) {
  const primary = primaryAction(order.status);

  return (
    <article className="card" aria-label={`${order.orderNumber}`}>
      <header className="card__head">
        <span className="card__number">{order.orderNumber}</span>
        <StatusBadge status={order.status} />
      </header>

      <p className="card__meta">
        {t('merchant.order.items', { count: order.itemCount })} ·{' '}
        <strong>{formatEGP(order.totalPiastres)}</strong>
      </p>

      <p className="card__address">{order.address.label ?? order.address.text}</p>

      <footer className="card__actions">
        <button type="button" className="btn btn--ghost" onClick={() => onOpen(order)}>
          {t('merchant.order.details')}
        </button>
        {primary !== null && (
          <button
            type="button"
            className="btn btn--primary"
            disabled={busy}
            onClick={() => onPrimary(order, primary.status)}
          >
            {primary.label}
          </button>
        )}
      </footer>
    </article>
  );
}
