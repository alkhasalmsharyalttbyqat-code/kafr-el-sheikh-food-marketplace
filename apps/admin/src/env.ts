export interface AdminEnv {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
}

/**
 * Only the publishable anon key belongs in a browser bundle. RLS plus the admin
 * RPCs decide what an admin may see (ADR-0009).
 */
export function readEnv(source: ImportMetaEnv): AdminEnv | null {
  const supabaseUrl = source.VITE_SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = source.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (supabaseUrl === '' || supabaseAnonKey === '') return null;
  return { supabaseUrl, supabaseAnonKey };
}
