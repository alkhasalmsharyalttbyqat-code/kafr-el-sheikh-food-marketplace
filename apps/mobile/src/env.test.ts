import { DEFAULT_CITY_CODE, cityCodeFrom, readMobileEnv } from './env';

const URL = 'http://127.0.0.1:54321';
const ANON_KEY = 'anon-key-that-is-long-enough-to-pass';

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
    const serviceKey = 'header.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature';
    expect(
      readMobileEnv({
        EXPO_PUBLIC_SUPABASE_URL: URL,
        EXPO_PUBLIC_SUPABASE_ANON_KEY: serviceKey,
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
