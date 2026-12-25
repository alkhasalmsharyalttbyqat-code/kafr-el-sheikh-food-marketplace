import { describe, expect, it } from 'vitest';

import {
  CUSTOMER_ORDER_ERROR_CODES,
  customerOrderMessageAr,
  mapCustomerOrderError,
} from '../src/customer-errors';

describe('mapCustomerOrderError', () => {
  it('maps the codes place_order raises', () => {
    const cases: [string, string][] = [
      ['AUTH_REQUIRED', 'auth_required'],
      ['RESTAURANT_UNAVAILABLE', 'restaurant_unavailable'],
      ['RESTAURANT_CLOSED', 'restaurant_closed'],
      ['ZONE_NOT_SERVED', 'zone_not_served'],
      ['ADDRESS_INVALID', 'address_invalid'],
      ['ADDRESS_ZONE_MISMATCH', 'address_zone_mismatch'],
      ['CITY_MISMATCH', 'city_mismatch'],
      ['MIN_ORDER_NOT_MET', 'min_order_not_met'],
      ['CART_EMPTY', 'cart_empty'],
      ['CART_TOO_LARGE', 'cart_too_large'],
      ['ITEM_INVALID', 'item_invalid'],
      ['ITEM_UNAVAILABLE', 'item_unavailable'],
      ['OPTION_SELECTION_INVALID', 'option_selection_invalid'],
      ['COUPON_INVALID', 'coupon_invalid'],
      ['COUPON_MIN_ORDER', 'coupon_min_order'],
      ['COUPON_EXHAUSTED', 'coupon_exhausted'],
      ['COUPON_USED', 'coupon_used'],
      ['NOTE_TOO_LONG', 'note_too_long'],
      ['RATE_LIMITED', 'rate_limited'],
      ['IDEMPOTENCY_KEY_INVALID', 'idempotency_invalid'],
      ['FULFILLMENT_UNSUPPORTED', 'fulfillment_unsupported'],
      ['SUBTOTAL_INVALID', 'subtotal_invalid'],
    ];

    for (const [message, expected] of cases) {
      expect(mapCustomerOrderError({ code: '23514', message }), message).toBe(expected);
    }
  });

  it('still finds the code when the message carries context', () => {
    expect(mapCustomerOrderError(new Error('RESTAURANT_CLOSED: بعد منتصف الليل'))).toBe(
      'restaurant_closed',
    );
  });

  it('reads an authentication failure from the sqlstate', () => {
    expect(mapCustomerOrderError({ code: '42501', message: 'permission denied' })).toBe(
      'auth_required',
    );
  });

  it('reports a lost connection as a network failure', () => {
    expect(mapCustomerOrderError(new TypeError('Network request failed'))).toBe('network');
    expect(mapCustomerOrderError('fetch failed')).toBe('network');
  });

  it('falls back to unexpected for anything else', () => {
    expect(mapCustomerOrderError({ code: 'XX000', message: 'boom' })).toBe('unexpected');
    expect(mapCustomerOrderError(null)).toBe('unexpected');
    expect(mapCustomerOrderError(undefined)).toBe('unexpected');
  });

  it('never confuses an item problem with a cart problem', () => {
    expect(mapCustomerOrderError({ message: 'ITEM_UNAVAILABLE' })).toBe('item_unavailable');
    expect(mapCustomerOrderError({ message: 'CART_EMPTY' })).toBe('cart_empty');
  });
});

describe('customerOrderMessageAr', () => {
  it('has an Arabic message for every code', () => {
    for (const code of CUSTOMER_ORDER_ERROR_CODES) {
      const message = customerOrderMessageAr(code);
      expect(message, code).not.toBe(`error.customer.${code}`);
      expect(/[\u0600-\u06FF]/.test(message), code).toBe(true);
    }
  });

  it('declares each code once', () => {
    expect(new Set(CUSTOMER_ORDER_ERROR_CODES).size).toBe(CUSTOMER_ORDER_ERROR_CODES.length);
  });
});
