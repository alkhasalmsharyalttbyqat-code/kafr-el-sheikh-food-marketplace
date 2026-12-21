import { describe, expect, it } from 'vitest';
import { compareInstants, parseInstant } from '../src/instant';

describe('parseInstant', () => {
  it('reads whole seconds', () => {
    expect(parseInstant('2026-12-23T10:00:00+00:00')).toEqual({
      seconds: Math.floor(Date.parse('2026-12-23T10:00:00Z') / 1000),
      micros: 0,
    });
  });

  it('keeps microsecond precision', () => {
    expect(parseInstant('2026-12-23T10:00:00.000123Z')?.micros).toBe(123);
  });

  it('pads short fractions to microseconds', () => {
    expect(parseInstant('2026-12-23T10:00:00.5Z')?.micros).toBe(500_000);
  });

  it('rejects anything else', () => {
    expect(parseInstant('yesterday')).toBeNull();
    expect(parseInstant('')).toBeNull();
  });
});

describe('compareInstants', () => {
  it('orders two updates inside the same second', () => {
    expect(
      compareInstants('2026-12-23T10:00:00.100000+00:00', '2026-12-23T10:00:00.200000+00:00'),
    ).toBeLessThan(0);
  });

  it('treats a missing fraction as zero', () => {
    expect(
      compareInstants('2026-12-23T10:00:00+00:00', '2026-12-23T10:00:00.000001+00:00'),
    ).toBeLessThan(0);
  });

  it('honours the timezone offset', () => {
    expect(compareInstants('2026-12-23T13:00:00+03:00', '2026-12-23T10:00:01Z')).toBeLessThan(0);
  });

  it('never lets an unparseable value win', () => {
    expect(compareInstants('garbage', '2026-12-23T10:00:00Z')).toBeLessThan(0);
    expect(compareInstants('2026-12-23T10:00:00Z', 'garbage')).toBeGreaterThan(0);
  });
});
