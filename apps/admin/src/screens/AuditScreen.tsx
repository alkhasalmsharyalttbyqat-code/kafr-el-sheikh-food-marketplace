import { useCallback, useState } from 'react';
import type { AdminService } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { EmptyState, ErrorNote, Loading, Section, Table } from '../components/ui';

export function AuditScreen({ service, cityId }: { service: AdminService; cityId: string }) {
  const [limit, setLimit] = useState(50);
  const load = useCallback(() => service.loadAudit(cityId, limit), [service, cityId, limit]);
  const { state } = useAsync(load);

  return (
    <Section
      title={t('admin.audit.title')}
      actions={
        <select
          className="field__input field__input--inline"
          value={String(limit)}
          onChange={(event) => setLimit(Number(event.target.value))}
          aria-label={t('admin.audit.title')}
        >
          <option value="25">25</option>
          <option value="50">50</option>
          <option value="100">100</option>
        </select>
      }
    >
      {state.kind === 'loading' && <Loading />}
      {state.kind === 'error' && <ErrorNote message={state.message} />}
      {state.kind === 'ready' &&
        (state.data.length === 0 ? (
          <EmptyState message={t('admin.audit.empty')} />
        ) : (
          <Table
            headers={[
              t('admin.audit.at'),
              t('admin.audit.action'),
              t('admin.audit.entity'),
              t('admin.audit.actor'),
            ]}
          >
            {state.data.map((entry) => (
              <tr key={entry.id}>
                <td dir="ltr">{entry.createdAt.slice(0, 19).replace('T', ' ')}</td>
                <td dir="ltr">{entry.action}</td>
                <td dir="ltr">
                  {entry.entityType}
                  {entry.entityId === null ? '' : ` · ${entry.entityId.slice(0, 8)}`}
                </td>
                <td>{entry.actorName ?? '—'}</td>
              </tr>
            ))}
          </Table>
        ))}
    </Section>
  );
}
