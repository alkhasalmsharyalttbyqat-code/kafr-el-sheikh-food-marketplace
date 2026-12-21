import { createAuthService, createMemorySessionStore, type AuthService } from '@kfs/auth';
import { createSupabaseAuthGateway, type SupabaseAuthLike } from '@kfs/auth/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Session persistence belongs to the Supabase client so the token on disk is the
 * one that carries the aal claim the database checks.
 */
export function createAdminAuthService(client: SupabaseClient): AuthService {
  return createAuthService({
    gateway: createSupabaseAuthGateway(client as unknown as SupabaseAuthLike),
    store: createMemorySessionStore(),
  });
}
