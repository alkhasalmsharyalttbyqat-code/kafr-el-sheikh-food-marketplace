import { describe, expect, it } from 'vitest';

import { ar, direction, formatNumber, isRtl, t } from '../src/i18n/index';

describe('Arabic dictionary', () => {
  it('is the RTL source of truth', () => {
    expect(direction).toBe('rtl');
    expect(isRtl).toBe(true);
  });

  it('has no empty values and no latin-only values', () => {
    for (const [key, value] of Object.entries(ar)) {
      expect(value.trim().length, key).toBeGreaterThan(0);
      expect(/[\u0600-\u06FF]/.test(value), key).toBe(true);
    }
  });

  it('interpolates parameters and keeps unknown placeholders visible', () => {
    expect(t('common.minutes', { count: 25 })).toBe('25 دقيقة');
    expect(t('common.minutes')).toBe('{count} دقيقة');
  });

  it('falls back to the key when a translation is missing', () => {
    const missing = 'common.missing' as unknown as Parameters<typeof t>[0];
    expect(t(missing)).toBe('common.missing');
  });

  it('formats numbers with Latin digits', () => {
    expect(formatNumber(1234.5)).toBe('1,234.5');
  });
});
