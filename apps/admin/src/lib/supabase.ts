import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseAdminLike } from '@kfs/admin/supabase';
import type { AdminEnv } from '../env';

export function createBrowserClient(env: AdminEnv): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
}

/** The admin package depends on a structural subset, not on supabase-js. */
export function asAdminClient(client: SupabaseClient): SupabaseAdminLike {
  return client as unknown as SupabaseAdminLike;
}
