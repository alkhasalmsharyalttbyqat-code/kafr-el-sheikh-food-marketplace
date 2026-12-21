import { useCallback } from 'react';
import type { AdminService } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { EmptyState, ErrorNote, Loading, Money, Section, Stat, Table } from '../components/ui';

export function OverviewScreen({ service, cityId }: { service: AdminService; cityId: string }) {
  const loadStats = useCallback(() => service.loadStats(cityId, 7), [service, cityId]);
  const loadUsage = useCallback(() => service.loadUsage(), [service]);

  const stats = useAsync(loadStats);
  const usage = useAsync(loadUsage);

  return (
    <>
      <Section title={t('admin.overview.title')}>
        {stats.state.kind === 'loading' && <Loading />}
        {stats.state.kind === 'error' && <ErrorNote message={stats.state.message} />}
        {stats.state.kind === 'ready' && (
          <div className="stats">
            <Stat
              label={t('admin.overview.orders')}
              value={stats.state.data.ordersTotal}
              hint={t('admin.overview.period', { days: stats.state.data.days })}
            />
            <Stat label={t('admin.overview.delivered')} value={stats.state.data.ordersDelivered} />
            <Stat label={t('admin.overview.cancelled')} value={stats.state.data.ordersCancelled} />
            <Stat label={t('admin.overview.active')} value={stats.state.data.ordersActive} />
            <Stat
              label={t('admin.overview.gmv')}
              value={<Money piastres={stats.state.data.gmvPiastres} />}
            />
            <Stat
              label={t('admin.overview.basket')}
              value={<Money piastres={stats.state.data.avgBasketPiastres} />}
            />
            <Stat
              label={t('admin.overview.restaurants')}
              value={stats.state.data.activeRestaurants}
            />
            <Stat label={t('admin.overview.pending')} value={stats.state.data.pendingRestaurants} />
            <Stat label={t('admin.overview.zones')} value={stats.state.data.activeZones} />
            <Stat label={t('admin.overview.coupons')} value={stats.state.data.activeCoupons} />
          </div>
        )}
      </Section>

      <Section title={t('admin.overview.usage')}>
        {usage.state.kind === 'loading' && <Loading />}
        {usage.state.kind === 'error' && <ErrorNote message={usage.state.message} />}
        {usage.state.kind === 'ready' &&
          (usage.state.data.length === 0 ? (
            <EmptyState message={t('admin.overview.usageEmpty')} />
          ) : (
            <Table
              headers={[
                t('admin.audit.at'),
                t('admin.overview.metric'),
                t('admin.overview.threshold'),
              ]}
            >
              {usage.state.data.map((snapshot) => (
                <tr key={`${snapshot.capturedOn}-${snapshot.metric}`}>
                  <td dir="ltr">{snapshot.capturedOn}</td>
                  <td>{snapshot.metric}</td>
                  <td>{snapshot.thresholdPct === null ? '—' : `${snapshot.thresholdPct}%`}</td>
                </tr>
              ))}
            </Table>
          ))}
      </Section>
    </>
  );
}
