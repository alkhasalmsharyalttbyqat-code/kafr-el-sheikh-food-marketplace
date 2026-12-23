import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseAdminLike } from '@kfs/admin/supabase';
import type { AdminEnv } from '../env';

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The console keeps its aal2 session in `sessionStorage`: one tab, gone when the
 * tab closes, never shared with a second tab. That shortens the window and the
 * blast radius of a leaked refresh token, but it is not an XSS defence - script
 * on the same origin can still read it. The real controls are the strict CSP at
 * deploy time and, later, an HttpOnly cookie from a backend for frontend
 * (ADR-0018).
 */
export function adminAuthOptions(storage: SessionStorageLike) {
  return {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage,
  } as const;
}

export function createBrowserClient(env: AdminEnv): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: adminAuthOptions(window.sessionStorage),
  });
}

/** The admin package depends on a structural subset, not on supabase-js. */
export function asAdminClient(client: SupabaseClient): SupabaseAdminLike {
  return client as unknown as SupabaseAdminLike;
}
