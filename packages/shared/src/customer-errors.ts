import { t, type TranslationKey } from './i18n/index';

/**
 * One place for "what did the server mean by that message". The database raises
 * these as the whole error text (see place_order and cancel_order), so the map
 * keys on the message; the SQLSTATE alone cannot tell a stale cursor from a
 * missing restaurant because several failures share 23514/22023.
 */
export const CUSTOMER_ORDER_ERROR_CODES = [
  'auth_required',
  'restaurant_unavailable',
  'restaurant_closed',
  'zone_not_served',
  'address_invalid',
  'address_zone_mismatch',
  'city_mismatch',
  'min_order_not_met',
  'cart_empty',
  'cart_too_large',
  'item_invalid',
  'item_unavailable',
  'option_selection_invalid',
  'coupon_invalid',
  'coupon_min_order',
  'coupon_exhausted',
  'coupon_used',
  'note_too_long',
  'rate_limited',
  'idempotency_invalid',
  'fulfillment_unsupported',
  'subtotal_invalid',
  'network',
  'unexpected',
] as const;

export type CustomerOrderErrorCode = (typeof CUSTOMER_ORDER_ERROR_CODES)[number];

const MESSAGE_MAP: Readonly<Record<string, CustomerOrderErrorCode>> = {
  AUTH_REQUIRED: 'auth_required',
  RESTAURANT_UNAVAILABLE: 'restaurant_unavailable',
  RESTAURANT_CLOSED: 'restaurant_closed',
  ZONE_NOT_SERVED: 'zone_not_served',
  ADDRESS_INVALID: 'address_invalid',
  ADDRESS_ZONE_MISMATCH: 'address_zone_mismatch',
  CITY_MISMATCH: 'city_mismatch',
  MIN_ORDER_NOT_MET: 'min_order_not_met',
  CART_EMPTY: 'cart_empty',
  CART_TOO_LARGE: 'cart_too_large',
  ITEM_INVALID: 'item_invalid',
  ITEM_UNAVAILABLE: 'item_unavailable',
  OPTION_SELECTION_INVALID: 'option_selection_invalid',
  COUPON_INVALID: 'coupon_invalid',
  COUPON_MIN_ORDER: 'coupon_min_order',
  COUPON_EXHAUSTED: 'coupon_exhausted',
  COUPON_USED: 'coupon_used',
  NOTE_TOO_LONG: 'note_too_long',
  RATE_LIMITED: 'rate_limited',
  IDEMPOTENCY_KEY_INVALID: 'idempotency_invalid',
  FULFILLMENT_UNSUPPORTED: 'fulfillment_unsupported',
  SUBTOTAL_INVALID: 'subtotal_invalid',
};

const MARKERS = Object.keys(MESSAGE_MAP).sort((a, b) => b.length - a.length);

const NETWORK_PATTERN =
  /failed to fetch|networkerror|network request failed|fetch failed|timeout|offline/i;

interface ErrorShape {
  readonly code?: unknown;
  readonly message?: unknown;
}

function readError(error: unknown): { code: string | null; message: string } {
  if (typeof error === 'string') return { code: null, message: error };
  const shape = error as ErrorShape | null;
  return {
    code: typeof shape?.code === 'string' ? shape.code : null,
    message: typeof shape?.message === 'string' ? shape.message : '',
  };
}

export function mapCustomerOrderError(error: unknown): CustomerOrderErrorCode {
  const { code, message } = readError(error);
  const normalized = message.trim().toUpperCase();

  const exact = MESSAGE_MAP[normalized];
  if (exact) return exact;

  for (const marker of MARKERS) {
    if (normalized.includes(marker)) return MESSAGE_MAP[marker] ?? 'unexpected';
  }

  if (code === '42501') return 'auth_required';
  if (code === 'PGRST301' || code === 'PGRST302') return 'auth_required';
  if (NETWORK_PATTERN.test(message)) return 'network';

  return 'unexpected';
}

export function customerOrderMessageAr(code: CustomerOrderErrorCode): string {
  return t(`error.customer.${code}` as TranslationKey);
}
