import type { CouponInput, ZoneInput } from './types';

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

const CODE_PATTERN = /^[A-Z0-9_-]{3,24}$/;

/** The console takes EGP; the database only ever sees piastres (ADR-0008). */
export function parseEgpToPiastres(input: string): number | null {
  const normalised = input.trim().replace(/٫/g, '.').replace(/,/g, '');
  if (normalised === '') return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(normalised)) return null;
  const [whole, fraction = ''] = normalised.split('.');
  const piastres = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(piastres) ? piastres : null;
}

export function formatPiastres(value: number): string {
  const sign = value < 0 ? '-' : '';
  const absolute = Math.abs(Math.trunc(value));
  const whole = Math.trunc(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}

export type ZoneField = 'nameAr' | 'fee' | 'minOrder' | 'eta';

export function validateZone(input: {
  readonly nameAr: string;
  readonly feePiastres: number | null;
  readonly minOrderPiastres: number | null;
  readonly etaMinMinutes: number;
  readonly etaMaxMinutes: number;
}): FieldErrors<ZoneField> {
  const errors: FieldErrors<ZoneField> = {};
  const name = input.nameAr.trim();
  if (name.length < 2 || name.length > 120) errors.nameAr = 'admin.zone.error.name';
  if (input.feePiastres === null || input.feePiastres < 0) errors.fee = 'admin.zone.error.fee';
  if (input.minOrderPiastres === null || input.minOrderPiastres < 0) {
    errors.minOrder = 'admin.zone.error.minOrder';
  }
  if (
    !Number.isInteger(input.etaMinMinutes) ||
    !Number.isInteger(input.etaMaxMinutes) ||
    input.etaMinMinutes < 0 ||
    input.etaMaxMinutes < input.etaMinMinutes ||
    input.etaMaxMinutes > 240
  ) {
    errors.eta = 'admin.zone.error.eta';
  }
  return errors;
}

export type CouponField = 'code' | 'value' | 'minOrder' | 'maxDiscount' | 'window' | 'limit';

export function validateCoupon(input: {
  readonly code: string;
  readonly type: 'percent' | 'fixed';
  readonly value: number | null;
  readonly minOrderPiastres: number | null;
  readonly maxDiscountPiastres: number | null;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly usageLimitTotal: number | null;
  readonly usageLimitPerUser: number | null;
}): FieldErrors<CouponField> {
  const errors: FieldErrors<CouponField> = {};
  const code = input.code.trim().toUpperCase();

  if (!CODE_PATTERN.test(code)) errors.code = 'admin.coupon.error.code';
  if (input.value === null || input.value <= 0) {
    errors.value = 'admin.coupon.error.value';
  } else if (input.type === 'percent' && input.value > 100) {
    errors.value = 'admin.coupon.error.percent';
  }
  if (input.minOrderPiastres === null || input.minOrderPiastres < 0) {
    errors.minOrder = 'admin.coupon.error.minOrder';
  }
  if (input.maxDiscountPiastres !== null && input.maxDiscountPiastres <= 0) {
    errors.maxDiscount = 'admin.coupon.error.maxDiscount';
  }
  if (input.startsAt !== null && input.endsAt !== null) {
    const start = Date.parse(input.startsAt);
    const end = Date.parse(input.endsAt);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      errors.window = 'admin.coupon.error.window';
    }
  }
  if (input.usageLimitTotal !== null && input.usageLimitTotal <= 0) {
    errors.limit = 'admin.coupon.error.limit';
  }
  if (input.usageLimitPerUser !== null && input.usageLimitPerUser <= 0) {
    errors.limit = 'admin.coupon.error.limit';
  }
  return errors;
}

export function hasErrors(errors: Readonly<Record<string, string | undefined>>): boolean {
  return Object.values(errors).some((value) => value !== undefined);
}

/** Normalises a draft so the service always sends the shape the RPC expects. */
export function toZonePayload(
  input: ZoneInput,
  feePiastres: number,
  minOrderPiastres: number,
): ZoneInput {
  return {
    ...input,
    nameAr: input.nameAr.trim(),
    feePiastres,
    minOrderPiastres,
  };
}

export function toCouponPayload(
  input: CouponInput,
  value: number,
  minOrderPiastres: number,
): CouponInput {
  return {
    ...input,
    code: input.code.trim().toUpperCase(),
    value,
    minOrderPiastres,
  };
}
