import { parsePublicEnv, type PublicEnv } from '@kfs/shared';

/** Used when the app is opened without a `.env`; matches the seeded city. */
export const DEFAULT_CITY_CODE = 'kafr-el-sheikh';

export type MobileEnv = { readonly ok: true; readonly data: PublicEnv } | { readonly ok: false };

/**
 * `parsePublicEnv` throws (it fails closed on a service_role key), so the app
 * turns that into a value the UI can render instead of a white screen.
 */
export function readMobileEnv(
  source: Readonly<Record<string, string | undefined>> = process.env,
): MobileEnv {
  try {
    return { ok: true, data: parsePublicEnv({ ...source }) };
  } catch {
    return { ok: false };
  }
}

export function cityCodeFrom(
  source: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const value = source['EXPO_PUBLIC_CITY_CODE'];
  return value !== undefined && value.trim() !== '' ? value.trim() : DEFAULT_CITY_CODE;
}
