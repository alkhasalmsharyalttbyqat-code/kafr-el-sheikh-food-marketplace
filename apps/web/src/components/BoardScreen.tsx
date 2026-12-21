import { useEffect, useRef, useState } from 'react';
import type {
  ChannelStatus,
  MerchantOrder,
  MerchantOrdersService,
  OrderStatus,
  RestaurantSummary,
} from '@kfs/orders';
import { t } from '@kfs/shared';
import { useMerchantBoard, type BoardSubscriptionLike } from '../hooks/useMerchantBoard';
import { useToasts } from '../hooks/useToasts';
import { ConnectionBanner } from './ConnectionBanner';
import { OrderBoard } from './OrderBoard';
import { OrderDetailsPanel } from './OrderDetailsPanel';
import { Toasts } from './Toasts';

export interface BoardScreenProps {
  readonly restaurant: RestaurantSummary;
  readonly service: MerchantOrdersService;
  readonly subscribe: (handlers: {
    onOrder: (order: MerchantOrder) => void;
    onStatus: (status: ChannelStatus) => void;
  }) => BoardSubscriptionLike;
  readonly onSignOut: () => void;
}

export function BoardScreen({ restaurant, service, subscribe, onSignOut }: BoardScreenProps) {
  const controller = useMerchantBoard({ restaurantId: restaurant.id, service, subscribe });
  const toasts = useToasts();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected =
    selectedId === null
      ? null
      : (controller.board.orders.find((order) => order.id === selectedId) ?? null);

  const pendingCount = controller.board.orders.filter((order) => order.status === 'pending').length;
  const previousPending = useRef<number | null>(null);

  useEffect(() => {
    if (controller.loading) return;
    const previous = previousPending.current;
    previousPending.current = pendingCount;
    if (previous !== null && pendingCount > previous) {
      toasts.push(t('merchant.board.newOrder'));
    }
  }, [controller.loading, pendingCount, toasts]);

  async function changeStatus(orderId: string, status: OrderStatus, note?: string) {
    const result = await controller.changeStatus(orderId, status, note);
    toasts.push(
      result.ok ? t('merchant.toast.updated') : (result.message ?? t('merchant.error.action')),
      result.ok ? 'success' : 'error',
    );
    return result;
  }

  async function cancelOrder(orderId: string, reason: string) {
    const result = await controller.cancel(orderId, reason);
    toasts.push(
      result.ok ? t('merchant.toast.cancelled') : (result.message ?? t('merchant.error.action')),
      result.ok ? 'success' : 'error',
    );
    return result;
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__identity">
          <h1 className="topbar__name">{restaurant.name}</h1>
          <span className="topbar__role">{t(`merchant.role.${restaurant.role}`)}</span>
        </div>

        <ConnectionBanner snapshot={controller.connection} />

        <div className="topbar__actions">
          <button type="button" className="btn btn--ghost" onClick={() => void controller.reload()}>
            {t('merchant.board.refresh')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={onSignOut}>
            {t('merchant.logout')}
          </button>
        </div>
      </header>

      {controller.error !== null && (
        <p className="alert alert--error" role="alert">
          {controller.error}
        </p>
      )}

      {controller.loading ? (
        <p className="board__loading">{t('merchant.board.loading')}</p>
      ) : (
        <OrderBoard
          orders={controller.board.orders}
          busyOrderId={controller.busyOrderId}
          onOpen={(order) => setSelectedId(order.id)}
          onPrimary={(order, status) => void changeStatus(order.id, status)}
        />
      )}

      {selected !== null && (
        <OrderDetailsPanel
          order={selected}
          service={service}
          busy={controller.busyOrderId === selected.id}
          onClose={() => setSelectedId(null)}
          onChangeStatus={(status, note) => changeStatus(selected.id, status, note)}
          onCancel={(reason) => cancelOrder(selected.id, reason)}
        />
      )}

      <Toasts items={toasts.items} onDismiss={toasts.dismiss} />
    </div>
  );
}
