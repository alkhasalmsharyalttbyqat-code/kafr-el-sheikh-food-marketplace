import { useCallback, useMemo, useState } from 'react';
import type { AdminIdentity, AdminService, SettingRow } from '@kfs/admin';
import { FEATURE_FLAGS } from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, ErrorNote, Loading, Section, Table } from '../components/ui';

function findValue(rows: readonly SettingRow[], key: string, cityId: string | null): unknown {
  if (cityId !== null) {
    const scoped = rows.find((row) => row.key === key && row.cityId === cityId);
    if (scoped !== undefined) return scoped.value;
  }
  const platform = rows.find((row) => row.key === key && row.cityId === null);
  return platform?.value;
}

export function SettingsScreen({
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
  const [scope, setScope] = useState<'city' | 'platform'>(
    identity.role === 'super_admin' ? 'platform' : 'city',
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const targetCity = scope === 'platform' ? null : cityId;
  const load = useCallback(() => service.loadSettings(targetCity), [service, targetCity]);
  const { state, reload } = useAsync(load);

  const values = useMemo(() => (state.kind === 'ready' ? state.data : []), [state]);

  async function write(key: string, value: unknown) {
    setBusyKey(key);
    const result = await service.setSetting(key, targetCity, value);
    setBusyKey(null);
    onToast(
      result.ok ? t('admin.settings.saved') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) reload();
  }

  return (
    <Section
      title={t('admin.settings.title')}
      actions={
        identity.role === 'super_admin' ? (
          <select
            className="field__input field__input--inline"
            value={scope}
            onChange={(event) => setScope(event.target.value === 'platform' ? 'platform' : 'city')}
            aria-label={t('admin.settings.title')}
          >
            <option value="platform">{t('admin.settings.scope.platform')}</option>
            <option value="city">{t('admin.settings.scope.city')}</option>
          </select>
        ) : undefined
      }
    >
      <p className="hint">{t('admin.settings.paidGuard')}</p>

      {state.kind === 'loading' && <Loading />}
      {state.kind === 'error' && <ErrorNote message={state.message} />}
      {state.kind === 'ready' && (
        <Table headers={[t('admin.settings.key'), t('admin.settings.value'), '']}>
          {FEATURE_FLAGS.map((flag) => {
            const current = findValue(values, flag.key, targetCity);
            const enabled = typeof current === 'boolean' ? current : Boolean(flag.defaultValue);
            const numeric = typeof current === 'number' ? current : Number(flag.defaultValue);

            return (
              <tr key={flag.key}>
                <td dir="ltr">{flag.key}</td>
                <td>
                  {flag.kind === 'boolean' ? (
                    <button
                      className="button button--ghost"
                      type="button"
                      disabled={busyKey === flag.key}
                      aria-pressed={enabled}
                      onClick={() => void write(flag.key, !enabled)}
                    >
                      <Badge tone={enabled ? 'ok' : 'muted'}>
                        {enabled ? t('admin.geo.active') : t('admin.geo.inactive')}
                      </Badge>
                    </button>
                  ) : (
                    <input
                      className="field__input field__input--inline"
                      dir="ltr"
                      inputMode="numeric"
                      defaultValue={String(numeric)}
                      aria-label={flag.key}
                      onBlur={(event) => {
                        const next = Number(event.target.value);
                        if (Number.isInteger(next) && next !== numeric) void write(flag.key, next);
                      }}
                    />
                  )}
                </td>
                <td className="rowActions">
                  {current === undefined && (
                    <Badge tone="muted">{t('admin.settings.scope.platform')}</Badge>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      )}
    </Section>
  );
}
