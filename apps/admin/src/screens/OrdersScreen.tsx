import { useCallback, useState } from 'react';
import type { AdminService, MonitoredOrder } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, EmptyState, ErrorNote, Loading, Money, Section, Table } from '../components/ui';

const STATUS_KEY: Readonly<Record<MonitoredOrder['status'], string>> = {
  pending: t('order.status.pending'),
  confirmed: t('order.status.confirmed'),
  preparing: t('order.status.preparing'),
  out_for_delivery: t('order.status.out_for_delivery'),
  delivered: t('order.status.delivered'),
  cancelled: t('order.status.cancelled'),
  rejected: t('order.status.rejected'),
};

const FINAL: readonly MonitoredOrder['status'][] = ['delivered', 'cancelled', 'rejected'];

export function OrdersScreen({
  service,
  cityId,
  onToast,
}: {
  service: AdminService;
  cityId: string;
  onToast: (message: string, tone: 'success' | 'error') => void;
}) {
  const load = useCallback(() => service.loadOrders(cityId, 50), [service, cityId]);
  const { state, reload } = useAsync(load);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function cancel(order: MonitoredOrder) {
    setBusyId(order.id);
    const result = await service.setOrderStatus(order.id, 'cancelled', reason);
    setBusyId(null);
    onToast(
      result.ok ? t('admin.orders.updated') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) {
      setReason('');
      reload();
    }
  }

  return (
    <Section
      title={t('admin.orders.title')}
      actions={
        <input
          className="field__input field__input--inline"
          placeholder={t('admin.orders.reason')}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      }
    >
      {state.kind === 'loading' && <Loading />}
      {state.kind === 'error' && <ErrorNote message={state.message} />}
      {state.kind === 'ready' &&
        (state.data.length === 0 ? (
          <EmptyState message={t('admin.orders.empty')} />
        ) : (
          <Table
            headers={[
              t('admin.orders.number'),
              t('admin.orders.restaurant'),
              t('admin.orders.status'),
              t('admin.orders.total'),
              t('admin.orders.placedAt'),
              '',
            ]}
          >
            {state.data.map((order) => (
              <tr key={order.id}>
                <td dir="ltr">{order.orderNumber}</td>
                <td>{order.restaurantName}</td>
                <td>
                  <Badge tone={FINAL.includes(order.status) ? 'muted' : 'ok'}>
                    {STATUS_KEY[order.status]}
                  </Badge>
                </td>
                <td>
                  <Money piastres={order.totalPiastres} />
                </td>
                <td dir="ltr">{order.placedAt.slice(0, 16).replace('T', ' ')}</td>
                <td className="rowActions">
                  {!FINAL.includes(order.status) && (
                    <button
                      className="button button--ghost"
                      type="button"
                      disabled={busyId === order.id || reason.trim().length < 3}
                      onClick={() => void cancel(order)}
                    >
                      {t('admin.orders.cancel')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ))}
    </Section>
  );
}
