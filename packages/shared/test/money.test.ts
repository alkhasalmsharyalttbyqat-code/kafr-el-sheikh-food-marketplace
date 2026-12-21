import { describe, expect, it } from 'vitest';

import {
  MoneyError,
  MAX_MONEY_PIASTRES,
  computeOrderTotals,
  egpToPiastres,
  formatEGP,
  lineTotal,
  piastresToEgp,
  subtotal,
} from '../src/money';

describe('piastres conversion', () => {
  it('converts EGP to integer piastres without float drift', () => {
    expect(egpToPiastres(0.1 + 0.2)).toBe(30);
    expect(egpToPiastres(12.345)).toBe(1235);
    expect(piastresToEgp(15050)).toBe(150.5);
  });

  it('rejects negative, fractional, and oversized amounts', () => {
    expect(() => egpToPiastres(-1)).toThrow(MoneyError);
    expect(() => piastresToEgp(10.5)).toThrow(MoneyError);
    expect(() => piastresToEgp(MAX_MONEY_PIASTRES + 1)).toThrow(MoneyError);
  });
});

describe('line totals', () => {
  it('multiplies unit price plus option deltas by quantity', () => {
    expect(lineTotal({ unitPricePiastres: 4500, quantity: 3, optionsDeltaPiastres: 500 })).toBe(
      15000,
    );
    expect(lineTotal({ unitPricePiastres: 4500, quantity: 1 })).toBe(4500);
  });

  it('rejects a non-positive quantity', () => {
    expect(() => lineTotal({ unitPricePiastres: 100, quantity: 0 })).toThrow(MoneyError);
    expect(() => lineTotal({ unitPricePiastres: 100, quantity: -2 })).toThrow(MoneyError);
  });

  it('sums a cart', () => {
    expect(
      subtotal([
        { unitPricePiastres: 4500, quantity: 2 },
        { unitPricePiastres: 1200, quantity: 1, optionsDeltaPiastres: 300 },
      ]),
    ).toBe(10500);
  });
});

describe('order totals', () => {
  it('applies the database formula total = subtotal + fee - discount', () => {
    const totals = computeOrderTotals({
      subtotalPiastres: 10000,
      deliveryFeePiastres: 1500,
      discountPiastres: 2000,
    });
    expect(totals.totalPiastres).toBe(9500);
  });

  it('treats a missing discount as zero', () => {
    expect(
      computeOrderTotals({ subtotalPiastres: 5000, deliveryFeePiastres: 1000 }).totalPiastres,
    ).toBe(6000);
  });

  it('refuses a discount larger than the subtotal', () => {
    expect(() =>
      computeOrderTotals({
        subtotalPiastres: 1000,
        deliveryFeePiastres: 500,
        discountPiastres: 1500,
      }),
    ).toThrow(MoneyError);
  });
});

describe('formatting', () => {
  it('formats with Latin digits and two decimals', () => {
    expect(formatEGP(15050)).toBe('150.50 ج.م');
    expect(formatEGP(15050, { withCurrency: false })).toBe('150.50');
    expect(formatEGP(123456)).toBe('1,234.56 ج.م');
  });
});
