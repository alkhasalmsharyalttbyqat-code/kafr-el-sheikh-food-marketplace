import { useCallback, useMemo, useState } from 'react';
import type { AdminIdentity, AdminService, ZoneRow } from '@kfs/admin';
import {
  formatPiastres,
  hasErrors,
  parseEgpToPiastres,
  validateZone,
  type ZoneField,
} from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, EmptyState, ErrorNote, Field, Loading, Section, Table } from '../components/ui';

interface Draft {
  readonly id: string | null;
  readonly nameAr: string;
  readonly fee: string;
  readonly minOrder: string;
  readonly etaMin: string;
  readonly etaMax: string;
  readonly isActive: boolean;
  readonly boundary: string;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  nameAr: '',
  fee: '15',
  minOrder: '0',
  etaMin: '15',
  etaMax: '45',
  isActive: true,
  boundary: '',
};

function toDraft(zone: ZoneRow): Draft {
  return {
    id: zone.id,
    nameAr: zone.nameAr,
    fee: formatPiastres(zone.feePiastres),
    minOrder: formatPiastres(zone.minOrderPiastres),
    etaMin: String(zone.etaMinMinutes),
    etaMax: String(zone.etaMaxMinutes),
    isActive: zone.isActive,
    boundary: '',
  };
}

export function GeographyScreen({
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
  const loadZones = useCallback(() => service.loadZones(cityId), [service, cityId]);
  const loadCities = useCallback(() => service.loadCities(), [service]);

  const zones = useAsync(loadZones);
  const cities = useAsync(loadCities);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ZoneField | 'boundary', string>>>({});
  const [busy, setBusy] = useState(false);

  const currentCity = useMemo(
    () =>
      cities.state.kind === 'ready'
        ? cities.state.data.find((city) => city.id === cityId)
        : undefined,
    [cities.state, cityId],
  );

  async function submit() {
    if (draft === null) return;

    const feePiastres = parseEgpToPiastres(draft.fee);
    const minOrderPiastres = parseEgpToPiastres(draft.minOrder);
    const nextErrors: Partial<Record<ZoneField | 'boundary', string>> = validateZone({
      nameAr: draft.nameAr,
      feePiastres,
      minOrderPiastres,
      etaMinMinutes: Number(draft.etaMin),
      etaMaxMinutes: Number(draft.etaMax),
    });

    let boundaryGeojson: unknown = undefined;
    if (draft.boundary.trim() !== '') {
      try {
        boundaryGeojson = JSON.parse(draft.boundary);
      } catch {
        nextErrors.boundary = 'admin.zone.error.boundary';
      }
    }

    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;
    if (feePiastres === null || minOrderPiastres === null) return;

    setBusy(true);
    const result = await service.saveZone({
      id: draft.id,
      cityId,
      nameAr: draft.nameAr,
      feePiastres,
      minOrderPiastres,
      etaMinMinutes: Number(draft.etaMin),
      etaMaxMinutes: Number(draft.etaMax),
      isActive: draft.isActive,
      ...(boundaryGeojson === undefined ? {} : { boundaryGeojson }),
    });
    setBusy(false);

    if (!result.ok) {
      onToast(result.messageAr, 'error');
      return;
    }
    onToast(t('admin.geo.saved'), 'success');
    setDraft(null);
    zones.reload();
  }

  async function toggleCity() {
    if (currentCity === undefined) return;
    const result = await service.setCityActive(cityId, !currentCity.isActive);
    onToast(
      result.ok ? t('admin.geo.cityUpdated') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) cities.reload();
  }

  async function toggleZone(zone: ZoneRow) {
    const result = await service.setZoneActive(zone.id, !zone.isActive);
    onToast(result.ok ? t('admin.geo.saved') : result.messageAr, result.ok ? 'success' : 'error');
    if (result.ok) zones.reload();
  }

  return (
    <>
      <Section
        title={t('admin.geo.cities')}
        actions={
          identity.role === 'super_admin' ? (
            <button className="button button--ghost" type="button" onClick={toggleCity}>
              {currentCity?.isActive === false
                ? t('admin.geo.activate')
                : t('admin.geo.deactivate')}
            </button>
          ) : undefined
        }
      >
        {cities.state.kind === 'loading' && <Loading />}
        {cities.state.kind === 'error' && <ErrorNote message={cities.state.message} />}
        {cities.state.kind === 'ready' && (
          <Table headers={[t('admin.geo.cities'), t('admin.orders.status')]}>
            {cities.state.data.map((city) => (
              <tr key={city.id}>
                <td>{city.nameAr}</td>
                <td>
                  <Badge tone={city.isActive ? 'ok' : 'muted'}>
                    {city.isActive ? t('admin.geo.cityActive') : t('admin.geo.cityClosed')}
                  </Badge>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Section>

      <Section
        title={t('admin.geo.zones')}
        actions={
          <button
            className="button button--primary"
            type="button"
            onClick={() => setDraft(EMPTY_DRAFT)}
          >
            {t('admin.geo.addZone')}
          </button>
        }
      >
        {zones.state.kind === 'loading' && <Loading />}
        {zones.state.kind === 'error' && <ErrorNote message={zones.state.message} />}
        {zones.state.kind === 'ready' &&
          (zones.state.data.length === 0 ? (
            <EmptyState message={t('admin.geo.empty')} />
          ) : (
            <Table
              headers={[
                t('admin.geo.zoneName'),
                t('admin.geo.fee'),
                t('admin.geo.minOrder'),
                t('admin.geo.etaMin'),
                t('admin.orders.status'),
                '',
              ]}
            >
              {zones.state.data.map((zone) => (
                <tr key={zone.id}>
                  <td>
                    {zone.nameAr}
                    {zone.hasBoundary && <Badge tone="muted">GeoJSON</Badge>}
                  </td>
                  <td dir="ltr">{formatPiastres(zone.feePiastres)}</td>
                  <td dir="ltr">{formatPiastres(zone.minOrderPiastres)}</td>
                  <td dir="ltr">
                    {zone.etaMinMinutes}–{zone.etaMaxMinutes}
                  </td>
                  <td>
                    <Badge tone={zone.isActive ? 'ok' : 'muted'}>
                      {zone.isActive ? t('admin.geo.active') : t('admin.geo.inactive')}
                    </Badge>
                  </td>
                  <td className="rowActions">
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => setDraft(toDraft(zone))}
                    >
                      {t('admin.geo.editZone')}
                    </button>
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => void toggleZone(zone)}
                    >
                      {t('admin.geo.toggle')}
                    </button>
                  </td>
                </tr>
              ))}
            </Table>
          ))}
      </Section>

      {draft !== null && (
        <Section title={draft.id === null ? t('admin.geo.addZone') : t('admin.geo.editZone')}>
          <form
            className="formGrid"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field label={t('admin.geo.zoneName')} error={errors.nameAr}>
              <input
                className="field__input"
                name="zoneName"
                value={draft.nameAr}
                onChange={(event) => setDraft({ ...draft, nameAr: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.geo.fee')} error={errors.fee}>
              <input
                className="field__input"
                name="zoneFee"
                dir="ltr"
                inputMode="decimal"
                value={draft.fee}
                onChange={(event) => setDraft({ ...draft, fee: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.geo.minOrder')} error={errors.minOrder}>
              <input
                className="field__input"
                name="zoneMinOrder"
                dir="ltr"
                inputMode="decimal"
                value={draft.minOrder}
                onChange={(event) => setDraft({ ...draft, minOrder: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.geo.etaMin')} error={errors.eta}>
              <input
                className="field__input"
                name="zoneEtaMin"
                dir="ltr"
                inputMode="numeric"
                value={draft.etaMin}
                onChange={(event) => setDraft({ ...draft, etaMin: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.geo.etaMax')} error={errors.eta}>
              <input
                className="field__input"
                name="zoneEtaMax"
                dir="ltr"
                inputMode="numeric"
                value={draft.etaMax}
                onChange={(event) => setDraft({ ...draft, etaMax: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.geo.boundary')} error={errors.boundary}>
              <textarea
                className="field__input field__input--area"
                name="zoneBoundary"
                dir="ltr"
                rows={4}
                placeholder='{"type":"Polygon","coordinates":[[[30.93,31.11],[30.95,31.11],[30.95,31.13],[30.93,31.11]]]}'
                value={draft.boundary}
                onChange={(event) => setDraft({ ...draft, boundary: event.target.value })}
              />
            </Field>

            <p className="hint">{t('admin.geo.boundaryHint')}</p>

            <div className="formActions">
              <button className="button button--primary" type="submit" disabled={busy}>
                {t('common.save')}
              </button>
              <button className="button button--ghost" type="button" onClick={() => setDraft(null)}>
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </Section>
      )}
    </>
  );
}
