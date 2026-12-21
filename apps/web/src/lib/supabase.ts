import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseOrdersLike } from '@kfs/orders/supabase';
import type { WebEnv } from '../env';

export function createBrowserClient(env: WebEnv): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
}

/** The orders package depends on a structural subset, not on supabase-js. */
export function asOrdersClient(client: SupabaseClient): SupabaseOrdersLike {
  return client as unknown as SupabaseOrdersLike;
}
