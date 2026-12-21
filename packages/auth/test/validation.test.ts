import { describe, expect, it } from 'vitest';

import { validateEmail, validateFullName, validatePassword } from '../src/validation';

describe('validateEmail', () => {
  it('normalises a valid address', () => {
    const result = validateEmail('  Customer@Example.COM ');
    expect(result).toEqual({ ok: true, data: 'customer@example.com' });
  });

  it('rejects a malformed address with an Arabic message', () => {
    const result = validateEmail('not-an-email');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('invalid_email');
      expect(result.messageAr).toContain('البريد');
    }
  });
});

describe('validatePassword', () => {
  it('accepts a reasonable password', () => {
    expect(validatePassword('KafrSheikh2026')).toEqual({ ok: true, data: 'KafrSheikh2026' });
  });

  it('rejects short passwords', () => {
    const result = validatePassword('short');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('weak_password');
  });

  it('rejects common passwords', () => {
    const result = validatePassword('Password123');
    expect(result.ok).toBe(false);
  });

  it('rejects a single repeated character', () => {
    expect(validatePassword('aaaaaaaaaa').ok).toBe(false);
  });
});

describe('validateFullName', () => {
  it('accepts an Arabic name', () => {
    expect(validateFullName('أحمد محمود')).toEqual({ ok: true, data: 'أحمد محمود' });
  });

  it('rejects a one letter name', () => {
    expect(validateFullName('x').ok).toBe(false);
  });
});
