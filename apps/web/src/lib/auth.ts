import { createAuthService, createMemorySessionStore, type AuthService } from '@kfs/auth';
import { createSupabaseAuthGateway, type SupabaseAuthLike } from '@kfs/auth/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Sign-in is delegated to `@kfs/auth` for its validation and Arabic errors.
 * Session persistence itself belongs to the Supabase client, which also hands
 * the token to Realtime, so there is a single source of truth on disk.
 */
export function createSignInService(client: SupabaseClient): AuthService {
  return createAuthService({
    gateway: createSupabaseAuthGateway(client as unknown as SupabaseAuthLike),
    store: createMemorySessionStore(),
  });
}
