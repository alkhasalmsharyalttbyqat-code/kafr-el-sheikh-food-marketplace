import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@kfs/db-types';
import type { PublicEnv } from '@kfs/shared';

import type { SessionStorage } from './secureStore';

export type KfsClient = SupabaseClient<Database>;

export function createKfsClient(env: PublicEnv, storage: SessionStorage): KfsClient {
  return createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: true,
      // A native app has no redirect URL to parse.
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}
