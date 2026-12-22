import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminAuthOptions, createBrowserClient } from '../lib/supabase';

const ENV = { supabaseUrl: 'https://project.supabase.co', supabaseAnonKey: 'anon-key' };

/** `storage` is protected in the library types; the value is what decides persistence. */
function storageOf(client: SupabaseClient): Storage {
  return (client.auth as unknown as { storage: Storage }).storage;
}

describe('admin session storage', () => {
  it('persists the aal2 session in the tab-scoped store, not in localStorage', () => {
    const storage = storageOf(createBrowserClient(ENV));

    expect(storage).toBe(window.sessionStorage);
    expect(storage).not.toBe(window.localStorage);
  });

  it('keeps the session across reloads of the same tab and refreshes the token', () => {
    const options = adminAuthOptions(window.sessionStorage);

    expect(options.persistSession).toBe(true);
    expect(options.autoRefreshToken).toBe(true);
    expect(options.storage).toBe(window.sessionStorage);
  });

  it('reads and writes through whatever store it is given', () => {
    const calls: string[] = [];
    const store = {
      getItem(key: string) {
        calls.push(`get:${key}`);
        return 'value';
      },
      setItem(key: string, value: string) {
        calls.push(`set:${key}=${value}`);
      },
      removeItem(key: string) {
        calls.push(`del:${key}`);
      },
    };

    const { storage } = adminAuthOptions(store);
    storage.setItem('sb-auth-token', 'token');
    expect(storage.getItem('sb-auth-token')).toBe('value');
    storage.removeItem('sb-auth-token');

    expect(calls).toEqual(['set:sb-auth-token=token', 'get:sb-auth-token', 'del:sb-auth-token']);
  });

  it('drops the session when the tab is gone', () => {
    window.sessionStorage.setItem('sb-auth-token', 'token');
    window.sessionStorage.clear();

    expect(adminAuthOptions(window.sessionStorage).storage.getItem('sb-auth-token')).toBeNull();
  });
});
