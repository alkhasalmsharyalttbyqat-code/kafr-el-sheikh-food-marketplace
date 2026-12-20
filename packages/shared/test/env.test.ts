import { describe, expect, it } from 'vitest';

import { assertClientSafeKey, decodeJwtPayload, parsePublicEnv, redactKey } from '../src/env';

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

const anonKey = makeJwt({ role: 'anon', iss: 'supabase' });
const serviceRoleKey = makeJwt({ role: 'service_role', iss: 'supabase' });

describe('public env parsing', () => {
  it('reads Expo, Vite, or plain variable names', () => {
    expect(
      parsePublicEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: anonKey,
      }),
    ).toEqual({ supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: anonKey });
    expect(
      parsePublicEnv({
        VITE_SUPABASE_URL: 'https://y.supabase.co',
        VITE_SUPABASE_ANON_KEY: anonKey,
      }).supabaseUrl,
    ).toBe('https://y.supabase.co');
  });

  it('fails when a required value is missing or not a URL', () => {
    expect(() => parsePublicEnv({})).toThrow(/invalid public environment/);
    expect(() =>
      parsePublicEnv({ SUPABASE_URL: 'not-a-url', SUPABASE_ANON_KEY: anonKey }),
    ).toThrow();
  });

  it('refuses a service_role key in client configuration', () => {
    expect(() =>
      parsePublicEnv({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: serviceRoleKey }),
    ).toThrow(/expected role "anon"/);
  });
});

describe('key handling', () => {
  it('decodes a JWT payload', () => {
    expect(decodeJwtPayload(anonKey)?.['role']).toBe('anon');
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
  });

  it('accepts non-JWT publishable keys', () => {
    expect(() => assertClientSafeKey('sb_publishable_0123456789abcdef')).not.toThrow();
  });

  it('redacts keys for logs', () => {
    expect(redactKey(anonKey)).toMatch(/^.{6}….{4}$/);
    expect(redactKey('short')).toBe('***');
  });
});
