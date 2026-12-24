import { describe, expect, it } from 'vitest';

import {
  emailSchema,
  egyptianPhoneSchema,
  moneySchema,
  normalizeEgyptianPhone,
  orderNoteSchema,
  passwordSchema,
  slugSchema,
} from '../src/validation';

describe('email', () => {
  it('normalises case and whitespace', () => {
    expect(emailSchema.parse('  User@Example.COM ')).toBe('user@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(emailSchema.safeParse('user@').success).toBe(false);
    expect(emailSchema.safeParse('user example.com').success).toBe(false);
  });

  it('enforces the 254 character cap', () => {
    const local = (length: number) => `${'a'.repeat(length)}@example.com`;
    expect(emailSchema.safeParse(local(242)).success).toBe(true);
    expect(emailSchema.safeParse(local(243)).success).toBe(false);
  });

  it('rejects a hostile multi-megabyte string without scanning it as an address', () => {
    const started = performance.now();
    const parsed = emailSchema.safeParse('x'.repeat(2_000_000));
    const elapsed = performance.now() - started;

    if (parsed.success) throw new Error('a two megabyte email was accepted');
    expect(parsed.error.issues.map((issue) => issue.message)).toEqual(['email_too_long']);
    expect(elapsed).toBeLessThan(5_000);
  });
});

describe('password', () => {
  it('enforces the 8..72 range', () => {
    expect(passwordSchema.safeParse('1234567').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(true);
    expect(passwordSchema.safeParse('a'.repeat(73)).success).toBe(false);
  });
});

describe('Egyptian phone', () => {
  it('accepts the four valid prefixes', () => {
    for (const phone of ['01001234567', '01101234567', '01201234567', '01501234567']) {
      expect(egyptianPhoneSchema.safeParse(phone).success).toBe(true);
    }
  });

  it('rejects wrong length or prefix', () => {
    expect(egyptianPhoneSchema.safeParse('0100123456').success).toBe(false);
    expect(egyptianPhoneSchema.safeParse('01301234567').success).toBe(false);
  });

  it('normalises international input to the local form', () => {
    expect(normalizeEgyptianPhone('+20 100 123 4567')).toBe('01001234567');
    expect(normalizeEgyptianPhone('0020-100-123-4567')).toBe('01001234567');
    expect(normalizeEgyptianPhone('0100 123 4567')).toBe('01001234567');
  });
});

describe('other fields', () => {
  it('caps the order note at 300 characters', () => {
    expect(orderNoteSchema.safeParse('ا'.repeat(300)).success).toBe(true);
    expect(orderNoteSchema.safeParse('ا'.repeat(301)).success).toBe(false);
  });

  it('requires integer non-negative money', () => {
    expect(moneySchema.safeParse(1500).success).toBe(true);
    expect(moneySchema.safeParse(15.5).success).toBe(false);
    expect(moneySchema.safeParse(-1).success).toBe(false);
  });

  it('accepts only lowercase kebab-case slugs', () => {
    expect(slugSchema.safeParse('abu-tarek').success).toBe(true);
    expect(slugSchema.safeParse('Abu Tarek').success).toBe(false);
    expect(slugSchema.safeParse('abu--tarek').success).toBe(false);
  });
});
