import { DEFAULT_CITY_CODE, cityCodeFrom, readMobileEnv } from './env';

const URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'anon-key-that-is-long-enough-to-pass';

type BufferLike = { from(input: string): { toString(encoding: 'base64url'): string } };

/** Built at runtime so no JWT-shaped literal lives in the repository. */
const jwt = (payload: Record<string, unknown>): string => {
  const buffer = (globalThis as { Buffer?: BufferLike }).Buffer;
  if (buffer === undefined) throw new Error('test environment has no Buffer');
  return `${buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${buffer
    .from(JSON.stringify(payload))
    .toString('base64url')}.signature`;
};

describe('readMobileEnv', () => {
  it('accepts the Expo public variables', () => {
    const env = readMobileEnv({
      EXPO_PUBLIC_SUPABASE_URL: URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
    });
    expect(env).toEqual({
      ok: true,
      data: { supabaseUrl: URL, supabaseAnonKey: ANON_KEY },
    });
  });

  it('fails closed instead of throwing when the url is missing', () => {
    expect(readMobileEnv({ EXPO_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY })).toEqual({ ok: false });
  });

  it('refuses a key that is not an anon key', () => {
    const serviceKey = jwt({ role: 'service_role' });
    expect(
      readMobileEnv({
        EXPO_PUBLIC_SUPABASE_URL: URL,
        EXPO_PUBLIC_SUPABASE_ANON_KEY: serviceKey,
      }),
    ).toEqual({ ok: false });
  });

  it('refuses a key whose payload cannot be read', () => {
    expect(
      readMobileEnv({
        EXPO_PUBLIC_SUPABASE_URL: URL,
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'header.!!!not-base64!!!.signature',
      }),
    ).toEqual({ ok: false });
  });
});

describe('cityCodeFrom', () => {
  it('falls back to the launch city', () => {
    expect(cityCodeFrom({})).toBe(DEFAULT_CITY_CODE);
    expect(cityCodeFrom({ EXPO_PUBLIC_CITY_CODE: '   ' })).toBe(DEFAULT_CITY_CODE);
  });

  it('trims a configured code', () => {
    expect(cityCodeFrom({ EXPO_PUBLIC_CITY_CODE: ' kfs ' })).toBe('kfs');
  });
});
