import { useCallback } from 'react';
import type { AdminIdentity, AdminService } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, EmptyState, ErrorNote, Loading, Section, Table } from '../components/ui';

export function UsersScreen({
  service,
  identity,
  cityId,
  onToast,
}: {
  service: AdminService;
  identity: AdminIdentity;
  cityId: string;
  onToast: (message: string, tone: 'success' | 'error') => void;
}) {
  const load = useCallback(() => service.loadUsers(cityId), [service, cityId]);
  const { state, reload } = useAsync(load);

  async function toggleBlock(userId: string, isBlocked: boolean) {
    const result = await service.setUserBlocked(userId, isBlocked);
    onToast(
      result.ok ? t('admin.users.updated') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) reload();
  }

  return (
    <Section
      title={t('admin.users.title')}
      actions={
        identity.role === 'super_admin' ? undefined : (
          <span className="hint">{t('admin.users.superOnly')}</span>
        )
      }
    >
      {state.kind === 'loading' && <Loading />}
      {state.kind === 'error' && <ErrorNote message={state.message} />}
      {state.kind === 'ready' &&
        (state.data.length === 0 ? (
          <EmptyState message={t('admin.users.empty')} />
        ) : (
          <Table
            headers={[
              t('admin.users.name'),
              t('admin.users.phone'),
              t('admin.users.roles'),
              t('admin.orders.status'),
              '',
            ]}
          >
            {state.data.map((user) => (
              <tr key={user.id}>
                <td>{user.fullName || '—'}</td>
                <td dir="ltr">{user.phone ?? '—'}</td>
                <td>
                  {user.roles.length === 0 ? (
                    <Badge tone="muted">customer</Badge>
                  ) : (
                    user.roles.map((role) => (
                      <Badge key={role} tone={role === 'super_admin' ? 'warn' : 'ok'}>
                        {role}
                      </Badge>
                    ))
                  )}
                </td>
                <td>
                  {user.isBlocked ? (
                    <Badge tone="warn">{t('admin.users.blocked')}</Badge>
                  ) : (
                    <Badge tone="ok">{t('admin.geo.active')}</Badge>
                  )}
                </td>
                <td className="rowActions">
                  {identity.role === 'super_admin' && (
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => void toggleBlock(user.id, !user.isBlocked)}
                    >
                      {user.isBlocked ? t('admin.users.unblock') : t('admin.users.block')}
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
