const INSTANT_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/;

export interface Instant {
  /** Whole seconds since the epoch. */
  readonly seconds: number;
  /** The sub-second part in microseconds, 0–999999. */
  readonly micros: number;
}

/**
 * Postgres trims trailing zeros in the fractional part, so timestamps cannot be
 * compared as strings. Parsing them keeps the microsecond precision the database
 * uses to order two updates that land in the same millisecond.
 */
export function parseInstant(value: string): Instant | null {
  const match = INSTANT_PATTERN.exec(value);
  if (match === null) return null;
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const base = Date.parse(
    `${year}-${month}-${day}T${hour}:${minute}:${second}${zone === 'Z' ? 'Z' : zone}`,
  );
  if (Number.isNaN(base)) return null;
  const micros = fraction === undefined ? 0 : Number(fraction.padEnd(6, '0'));
  return { seconds: Math.floor(base / 1000), micros };
}

/** Negative when `a` is older than `b`, positive when newer, 0 when equal. */
export function compareInstants(a: string, b: string): number {
  const left = parseInstant(a);
  const right = parseInstant(b);
  if (left === null || right === null) {
    // An unparseable value must never win a comparison, so treat it as oldest.
    if (left === null && right === null) return 0;
    return left === null ? -1 : 1;
  }
  if (left.seconds !== right.seconds) return left.seconds - right.seconds;
  return left.micros - right.micros;
}
