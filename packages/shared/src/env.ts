import { z } from 'zod';

export interface PublicEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

const publicEnvSchema = z.object({
  supabaseUrl: z.string().url('invalid_supabase_url'),
  supabaseAnonKey: z.string().min(20, 'invalid_supabase_anon_key'),
});

function firstDefined(
  source: Record<string, string | undefined>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== '') return value;
  }
  return undefined;
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const globalAtob = (globalThis as { atob?: (value: string) => string }).atob;
  if (typeof globalAtob === 'function') return globalAtob(padded);
  const nodeBuffer = (
    globalThis as unknown as {
      Buffer?: { from: (v: string, e: string) => { toString: (e: string) => string } };
    }
  ).Buffer;
  if (nodeBuffer) return nodeBuffer.from(padded, 'base64').toString('binary');
  throw new Error('no base64 decoder available');
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[1] === undefined) return null;
  try {
    const json = base64UrlDecode(parts[1]);
    const parsed: unknown = JSON.parse(json);
    return parsed !== null && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * ADR-0009: a service_role key in a client bundle is a total compromise.
 * Fails closed — an unreadable key is rejected when it looks like a JWT.
 */
export function assertClientSafeKey(key: string): void {
  if (key.split('.').length === 3) {
    const payload = decodeJwtPayload(key);
    if (payload === null) throw new Error('supabase key: malformed JWT');
    if (payload['role'] !== 'anon') {
      throw new Error(`supabase key: expected role "anon", received "${String(payload['role'])}"`);
    }
  }
}

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const supabaseUrl = firstDefined(source, [
    'EXPO_PUBLIC_SUPABASE_URL',
    'VITE_SUPABASE_URL',
    'SUPABASE_URL',
  ]);
  const supabaseAnonKey = firstDefined(source, [
    'EXPO_PUBLIC_SUPABASE_ANON_KEY',
    'VITE_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
  ]);

  const parsed = publicEnvSchema.safeParse({ supabaseUrl, supabaseAnonKey });
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}:${issue.message}`)
      .join(', ');
    throw new Error(`invalid public environment: ${issues}`);
  }
  assertClientSafeKey(parsed.data.supabaseAnonKey);
  return parsed.data;
}

/** Safe for logs and error reports. */
export function redactKey(key: string): string {
  if (key.length <= 10) return '***';
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}
