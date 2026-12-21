import { useCallback, useState } from 'react';
import type { AdminService, RestaurantRow } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, EmptyState, ErrorNote, Loading, Section, Table } from '../components/ui';

const STATUS_LABEL: Readonly<Record<RestaurantRow['status'], string>> = {
  draft: t('admin.restaurants.status.draft'),
  pending: t('admin.restaurants.status.pending'),
  active: t('admin.restaurants.status.active'),
  suspended: t('admin.restaurants.status.suspended'),
  archived: t('admin.restaurants.status.archived'),
};

const STATUS_TONE: Readonly<Record<RestaurantRow['status'], 'ok' | 'warn' | 'muted'>> = {
  draft: 'muted',
  pending: 'warn',
  active: 'ok',
  suspended: 'muted',
  archived: 'muted',
};

export function RestaurantsScreen({
  service,
  cityId,
  onToast,
}: {
  service: AdminService;
  cityId: string;
  onToast: (message: string, tone: 'success' | 'error') => void;
}) {
  const load = useCallback(() => service.loadRestaurants(cityId), [service, cityId]);
  const { state, reload } = useAsync(load);
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function decide(restaurant: RestaurantRow, approve: boolean) {
    setBusyId(restaurant.id);
    const result = await service.setRestaurantApproval(restaurant.id, approve, note);
    setBusyId(null);
    onToast(
      result.ok ? t('admin.restaurants.updated') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) {
      setNote('');
      reload();
    }
  }

  return (
    <Section
      title={t('admin.restaurants.title')}
      actions={
        <input
          className="field__input field__input--inline"
          placeholder={t('admin.restaurants.note')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      }
    >
      {state.kind === 'loading' && <Loading />}
      {state.kind === 'error' && <ErrorNote message={state.message} />}
      {state.kind === 'ready' &&
        (state.data.length === 0 ? (
          <EmptyState message={t('admin.restaurants.empty')} />
        ) : (
          <Table
            headers={[
              t('admin.nav.restaurants'),
              t('admin.orders.status'),
              t('admin.geo.active'),
              '',
            ]}
          >
            {state.data.map((restaurant) => (
              <tr key={restaurant.id}>
                <td>{restaurant.nameAr}</td>
                <td>
                  <Badge tone={STATUS_TONE[restaurant.status]}>
                    {STATUS_LABEL[restaurant.status]}
                  </Badge>
                </td>
                <td>
                  {restaurant.isAcceptingOrders
                    ? t('admin.restaurants.accepting')
                    : t('admin.restaurants.closed')}
                </td>
                <td className="rowActions">
                  {restaurant.status !== 'active' && (
                    <button
                      className="button button--primary"
                      type="button"
                      disabled={busyId === restaurant.id}
                      onClick={() => void decide(restaurant, true)}
                    >
                      {t('admin.restaurants.approve')}
                    </button>
                  )}
                  {restaurant.status === 'active' && (
                    <button
                      className="button button--ghost"
                      type="button"
                      disabled={busyId === restaurant.id}
                      onClick={() => void decide(restaurant, false)}
                    >
                      {t('admin.restaurants.suspend')}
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
