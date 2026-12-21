export interface WebEnv {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
}

/**
 * Only the publishable anon key belongs in a browser bundle. The service-role
 * key bypasses RLS, so it is never read here (ADR-0009).
 */
export function readEnv(source: ImportMetaEnv): WebEnv | null {
  const supabaseUrl = source.VITE_SUPABASE_URL?.trim() ?? '';
  const supabaseAnonKey = source.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (supabaseUrl === '' || supabaseAnonKey === '') return null;
  return { supabaseUrl, supabaseAnonKey };
}
