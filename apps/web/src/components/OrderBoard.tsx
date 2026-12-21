import type { MerchantOrder, OrderStatus } from '@kfs/orders';
import { isOpen } from '@kfs/orders';
import { t } from '@kfs/shared';
import { OrderCard } from './OrderCard';

interface BoardGroup {
  readonly key: string;
  readonly title: 'merchant.board.new' | 'merchant.board.active' | 'merchant.board.done';
  readonly statuses: readonly OrderStatus[];
}

const GROUPS: readonly BoardGroup[] = [
  { key: 'new', title: 'merchant.board.new', statuses: ['pending'] },
  {
    key: 'active',
    title: 'merchant.board.active',
    statuses: ['confirmed', 'preparing', 'out_for_delivery'],
  },
  {
    key: 'done',
    title: 'merchant.board.done',
    statuses: ['delivered', 'cancelled', 'rejected'],
  },
];

export interface OrderBoardProps {
  readonly orders: readonly MerchantOrder[];
  readonly busyOrderId: string | null;
  readonly onOpen: (order: MerchantOrder) => void;
  readonly onPrimary: (order: MerchantOrder, status: OrderStatus) => void;
}

export function OrderBoard({ orders, busyOrderId, onOpen, onPrimary }: OrderBoardProps) {
  return (
    <div className="board">
      {GROUPS.map((group) => {
        const items = orders.filter((order) => group.statuses.includes(order.status));
        return (
          <section key={group.key} className="column" aria-label={t(group.title)}>
            <h2 className="column__title">
              {t(group.title)}
              <span className="column__count">{items.length}</span>
            </h2>
            {items.length === 0 ? (
              <p className="column__empty">{t('merchant.board.empty')}</p>
            ) : (
              <ul className="column__list">
                {items.map((order) => (
                  <li key={order.id}>
                    <OrderCard
                      order={order}
                      busy={busyOrderId === order.id}
                      onOpen={onOpen}
                      onPrimary={onPrimary}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function openCount(orders: readonly MerchantOrder[]): number {
  return orders.filter((order) => isOpen(order.status)).length;
}
