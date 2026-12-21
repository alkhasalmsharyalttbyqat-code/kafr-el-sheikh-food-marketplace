import { useCallback, useState } from 'react';
import type { AdminService, CouponRow } from '@kfs/admin';
import {
  formatPiastres,
  hasErrors,
  parseEgpToPiastres,
  validateCoupon,
  type CouponField,
} from '@kfs/admin';
import { t } from '@kfs/shared';
import { useAsync } from '../hooks/useAsync';
import { Badge, EmptyState, ErrorNote, Field, Loading, Section, Table } from '../components/ui';

interface Draft {
  readonly id: string | null;
  readonly code: string;
  readonly type: 'percent' | 'fixed';
  readonly value: string;
  readonly minOrder: string;
  readonly maxDiscount: string;
  readonly endsAt: string;
  readonly limitTotal: string;
  readonly limitUser: string;
  readonly isActive: boolean;
}

const EMPTY_DRAFT: Draft = {
  id: null,
  code: '',
  type: 'percent',
  value: '10',
  minOrder: '0',
  maxDiscount: '',
  endsAt: '',
  limitTotal: '',
  limitUser: '',
  isActive: true,
};

function toDraft(coupon: CouponRow): Draft {
  return {
    id: coupon.id,
    code: coupon.code,
    type: coupon.type,
    value: coupon.type === 'percent' ? String(coupon.value) : formatPiastres(coupon.value),
    minOrder: formatPiastres(coupon.minOrderPiastres),
    maxDiscount:
      coupon.maxDiscountPiastres === null ? '' : formatPiastres(coupon.maxDiscountPiastres),
    endsAt: coupon.endsAt === null ? '' : coupon.endsAt.slice(0, 10),
    limitTotal: coupon.usageLimitTotal === null ? '' : String(coupon.usageLimitTotal),
    limitUser: coupon.usageLimitPerUser === null ? '' : String(coupon.usageLimitPerUser),
    isActive: coupon.isActive,
  };
}

function optionalInt(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

export function CouponsScreen({
  service,
  cityId,
  onToast,
}: {
  service: AdminService;
  cityId: string;
  onToast: (message: string, tone: 'success' | 'error') => void;
}) {
  const load = useCallback(() => service.loadCoupons(cityId), [service, cityId]);
  const { state, reload } = useAsync(load);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Partial<Record<CouponField, string>>>({});
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (draft === null) return;

    const value = draft.type === 'percent' ? Number(draft.value) : parseEgpToPiastres(draft.value);
    const minOrder = parseEgpToPiastres(draft.minOrder);
    const maxDiscount =
      draft.maxDiscount.trim() === '' ? null : parseEgpToPiastres(draft.maxDiscount);
    const limitTotal = optionalInt(draft.limitTotal);
    const limitUser = optionalInt(draft.limitUser);

    const nextErrors = validateCoupon({
      code: draft.code,
      type: draft.type,
      value: Number.isFinite(value as number) ? (value as number) : null,
      minOrderPiastres: minOrder,
      maxDiscountPiastres: maxDiscount,
      startsAt: null,
      endsAt: draft.endsAt === '' ? null : `${draft.endsAt}T23:59:59Z`,
      usageLimitTotal: Number.isNaN(limitTotal as number) ? -1 : limitTotal,
      usageLimitPerUser: Number.isNaN(limitUser as number) ? -1 : limitUser,
    });

    setErrors(nextErrors);
    if (hasErrors(nextErrors)) return;
    if (value === null || minOrder === null) return;

    setBusy(true);
    const result = await service.saveCoupon({
      id: draft.id,
      cityId,
      code: draft.code,
      type: draft.type,
      value,
      minOrderPiastres: minOrder,
      maxDiscountPiastres: maxDiscount,
      startsAt: null,
      endsAt: draft.endsAt === '' ? null : `${draft.endsAt}T23:59:59Z`,
      usageLimitTotal: limitTotal,
      usageLimitPerUser: limitUser,
      isActive: draft.isActive,
    });
    setBusy(false);

    onToast(
      result.ok ? t('admin.coupons.saved') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) {
      setDraft(null);
      reload();
    }
  }

  async function toggle(coupon: CouponRow) {
    const result = await service.setCouponActive(coupon.id, !coupon.isActive);
    onToast(
      result.ok ? t('admin.coupons.saved') : result.messageAr,
      result.ok ? 'success' : 'error',
    );
    if (result.ok) reload();
  }

  return (
    <>
      <Section
        title={t('admin.coupons.title')}
        actions={
          <button
            className="button button--primary"
            type="button"
            onClick={() => setDraft(EMPTY_DRAFT)}
          >
            {t('admin.coupons.add')}
          </button>
        }
      >
        {state.kind === 'loading' && <Loading />}
        {state.kind === 'error' && <ErrorNote message={state.message} />}
        {state.kind === 'ready' &&
          (state.data.length === 0 ? (
            <EmptyState message={t('admin.coupons.empty')} />
          ) : (
            <Table
              headers={[
                t('admin.coupons.code'),
                t('admin.coupons.value'),
                t('admin.coupons.minOrder'),
                t('admin.coupons.endsAt'),
                t('admin.orders.status'),
                '',
              ]}
            >
              {state.data.map((coupon) => (
                <tr key={coupon.id}>
                  <td dir="ltr">{coupon.code}</td>
                  <td>
                    {coupon.type === 'percent' ? (
                      <span dir="ltr">{coupon.value}%</span>
                    ) : (
                      <span dir="ltr">{formatPiastres(coupon.value)}</span>
                    )}
                  </td>
                  <td dir="ltr">{formatPiastres(coupon.minOrderPiastres)}</td>
                  <td dir="ltr">{coupon.endsAt === null ? '—' : coupon.endsAt.slice(0, 10)}</td>
                  <td>
                    <Badge tone={coupon.isActive ? 'ok' : 'muted'}>
                      {coupon.isActive ? t('admin.geo.active') : t('admin.geo.inactive')}
                    </Badge>
                  </td>
                  <td className="rowActions">
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => setDraft(toDraft(coupon))}
                    >
                      {t('admin.coupons.edit')}
                    </button>
                    <button
                      className="button button--ghost"
                      type="button"
                      onClick={() => void toggle(coupon)}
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
        <Section title={draft.id === null ? t('admin.coupons.add') : t('admin.coupons.edit')}>
          <form
            className="formGrid"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field label={t('admin.coupons.code')} error={errors.code}>
              <input
                className="field__input"
                name="couponCode"
                dir="ltr"
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.coupons.value')} error={errors.value}>
              <input
                className="field__input"
                name="couponValue"
                dir="ltr"
                inputMode="decimal"
                value={draft.value}
                onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                required
              />
            </Field>

            <Field label={t('admin.coupons.minOrder')} error={errors.minOrder}>
              <input
                className="field__input"
                name="couponMinOrder"
                dir="ltr"
                inputMode="decimal"
                value={draft.minOrder}
                onChange={(event) => setDraft({ ...draft, minOrder: event.target.value })}
              />
            </Field>

            <Field label={t('admin.coupons.maxDiscount')} error={errors.maxDiscount}>
              <input
                className="field__input"
                name="couponMaxDiscount"
                dir="ltr"
                inputMode="decimal"
                value={draft.maxDiscount}
                onChange={(event) => setDraft({ ...draft, maxDiscount: event.target.value })}
              />
            </Field>

            <Field label={t('admin.coupons.endsAt')} error={errors.window}>
              <input
                className="field__input"
                name="couponEndsAt"
                type="date"
                dir="ltr"
                value={draft.endsAt}
                onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })}
              />
            </Field>

            <Field label={t('admin.coupons.limitTotal')} error={errors.limit}>
              <input
                className="field__input"
                name="couponLimitTotal"
                dir="ltr"
                inputMode="numeric"
                value={draft.limitTotal}
                onChange={(event) => setDraft({ ...draft, limitTotal: event.target.value })}
              />
            </Field>

            <Field label={t('admin.coupons.limitUser')} error={errors.limit}>
              <input
                className="field__input"
                name="couponLimitUser"
                dir="ltr"
                inputMode="numeric"
                value={draft.limitUser}
                onChange={(event) => setDraft({ ...draft, limitUser: event.target.value })}
              />
            </Field>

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
