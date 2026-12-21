import { describe, expect, it } from 'vitest';
import { errorMessageAr, mapGatewayError } from '../src/errors';
import { nextMfaStep } from '../src/mfa';
import {
  formatPiastres,
  hasErrors,
  parseEgpToPiastres,
  validateCoupon,
  validateZone,
} from '../src/validation';

describe('parseEgpToPiastres', () => {
  it('converts whole pounds', () => {
    expect(parseEgpToPiastres('15')).toBe(1500);
  });

  it('accepts two decimals and Arabic separator', () => {
    expect(parseEgpToPiastres('12.5')).toBe(1250);
    expect(parseEgpToPiastres('12٫50')).toBe(1250);
  });

  it('rejects more than two decimals, letters and negatives', () => {
    expect(parseEgpToPiastres('1.234')).toBeNull();
    expect(parseEgpToPiastres('abc')).toBeNull();
    expect(parseEgpToPiastres('-5')).toBeNull();
    expect(parseEgpToPiastres('')).toBeNull();
  });

  it('round-trips through the formatter', () => {
    expect(formatPiastres(1250)).toBe('12.50');
    expect(formatPiastres(5)).toBe('0.05');
    expect(formatPiastres(100000)).toBe('1000.00');
  });
});

describe('validateZone', () => {
  const valid = {
    nameAr: 'وسط المدينة',
    feePiastres: 1500,
    minOrderPiastres: 3000,
    etaMinMinutes: 15,
    etaMaxMinutes: 45,
  };

  it('accepts a well-formed zone', () => {
    expect(hasErrors(validateZone(valid))).toBe(false);
  });

  it('rejects a short name and a negative fee', () => {
    const errors = validateZone({ ...valid, nameAr: 'ا', feePiastres: -1 });
    expect(errors.nameAr).toBeDefined();
    expect(errors.fee).toBeDefined();
  });

  it('rejects an inverted ETA window', () => {
    expect(validateZone({ ...valid, etaMinMinutes: 60, etaMaxMinutes: 30 }).eta).toBeDefined();
  });

  it('rejects an ETA above four hours', () => {
    expect(validateZone({ ...valid, etaMaxMinutes: 300 }).eta).toBeDefined();
  });
});

describe('validateCoupon', () => {
  const valid = {
    code: 'kfs20',
    type: 'percent' as const,
    value: 20,
    minOrderPiastres: 5000,
    maxDiscountPiastres: 3000,
    startsAt: null,
    endsAt: null,
    usageLimitTotal: null,
    usageLimitPerUser: null,
  };

  it('accepts a lowercase code because it is upper-cased first', () => {
    expect(hasErrors(validateCoupon(valid))).toBe(false);
  });

  it('rejects a percent above 100', () => {
    expect(validateCoupon({ ...valid, value: 120 }).value).toBeDefined();
  });

  it('rejects a zero value', () => {
    expect(validateCoupon({ ...valid, value: 0 }).value).toBeDefined();
  });

  it('rejects a code with spaces', () => {
    expect(validateCoupon({ ...valid, code: 'KFS 20' }).code).toBeDefined();
  });

  it('rejects an end date before the start date', () => {
    const errors = validateCoupon({
      ...valid,
      startsAt: '2027-01-10T00:00:00Z',
      endsAt: '2027-01-01T00:00:00Z',
    });
    expect(errors.window).toBeDefined();
  });

  it('rejects a non-positive usage limit', () => {
    expect(validateCoupon({ ...valid, usageLimitPerUser: 0 }).limit).toBeDefined();
  });
});

describe('nextMfaStep', () => {
  it('blocks a signed-in customer', () => {
    expect(
      nextMfaStep({
        currentLevel: 'aal1',
        nextLevel: 'aal1',
        verifiedFactors: 0,
        canOpenConsole: false,
      }),
    ).toBe('blocked');
  });

  it('forces enrollment when no factor exists', () => {
    expect(
      nextMfaStep({
        currentLevel: 'aal1',
        nextLevel: 'aal1',
        verifiedFactors: 0,
        canOpenConsole: true,
      }),
    ).toBe('enroll');
  });

  it('asks for the code when a factor exists but the token is aal1', () => {
    expect(
      nextMfaStep({
        currentLevel: 'aal1',
        nextLevel: 'aal2',
        verifiedFactors: 1,
        canOpenConsole: true,
      }),
    ).toBe('challenge');
  });

  it('opens the console on an aal2 token', () => {
    expect(
      nextMfaStep({
        currentLevel: 'aal2',
        nextLevel: 'aal2',
        verifiedFactors: 1,
        canOpenConsole: true,
      }),
    ).toBe('ready');
  });
});

describe('mapGatewayError', () => {
  it('maps RPC tokens', () => {
    expect(mapGatewayError({ message: 'MFA_REQUIRED' })).toBe('mfa_required');
    expect(mapGatewayError({ message: 'FORBIDDEN' })).toBe('forbidden');
    expect(mapGatewayError({ message: 'COUPON_CODE_TAKEN' })).toBe('duplicate');
    expect(mapGatewayError({ message: 'ZONE_ETA_INVALID' })).toBe('invalid_input');
  });

  it('falls back to SQLSTATE', () => {
    expect(mapGatewayError({ code: '42501', message: 'permission denied' })).toBe('forbidden');
    expect(mapGatewayError({ code: '23505', message: 'duplicate key' })).toBe('duplicate');
  });

  it('treats an empty error as a network failure', () => {
    expect(mapGatewayError({})).toBe('network');
  });

  it('has an Arabic message for every code', () => {
    expect(errorMessageAr('mfa_required')).toContain('التحقق');
    expect(errorMessageAr('forbidden')).not.toBe('');
  });
});
