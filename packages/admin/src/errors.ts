import { t, type TranslationKey } from '@kfs/shared';

export type AdminErrorCode =
  | 'auth_required'
  | 'forbidden'
  | 'mfa_required'
  | 'not_found'
  | 'duplicate'
  | 'invalid_input'
  | 'network'
  | 'unexpected';

const MESSAGE_TO_KEY: Readonly<Record<AdminErrorCode, TranslationKey>> = {
  auth_required: 'error.admin.auth_required',
  forbidden: 'error.admin.forbidden',
  mfa_required: 'error.admin.mfa_required',
  not_found: 'error.admin.not_found',
  duplicate: 'error.admin.duplicate',
  invalid_input: 'error.admin.invalid_input',
  network: 'error.admin.network',
  unexpected: 'common.error',
};

/** Tokens raised by the P7 RPCs and their SQLSTATE fallbacks. */
const TOKENS: Readonly<Record<string, AdminErrorCode>> = {
  AUTH_REQUIRED: 'auth_required',
  FORBIDDEN: 'forbidden',
  MFA_REQUIRED: 'mfa_required',
  CITY_NOT_FOUND: 'not_found',
  ZONE_NOT_FOUND: 'not_found',
  COUPON_NOT_FOUND: 'not_found',
  RESTAURANT_NOT_FOUND: 'not_found',
  ZONE_NAME_TAKEN: 'duplicate',
  COUPON_CODE_TAKEN: 'duplicate',
  ZONE_NAME_INVALID: 'invalid_input',
  ZONE_AMOUNT_INVALID: 'invalid_input',
  ZONE_ETA_INVALID: 'invalid_input',
  ZONE_BOUNDARY_INVALID: 'invalid_input',
  COUPON_CODE_INVALID: 'invalid_input',
  COUPON_TYPE_INVALID: 'invalid_input',
  COUPON_VALUE_INVALID: 'invalid_input',
  COUPON_WINDOW_INVALID: 'invalid_input',
  COUPON_LIMIT_INVALID: 'invalid_input',
  SETTING_INVALID: 'invalid_input',
};

const SQLSTATE_TO_CODE: Readonly<Record<string, AdminErrorCode>> = {
  '42501': 'forbidden',
  '23505': 'duplicate',
  '22023': 'invalid_input',
  P0002: 'not_found',
};

export function errorMessageAr(code: AdminErrorCode): string {
  return t(MESSAGE_TO_KEY[code]);
}

export function mapGatewayError(error: {
  code?: string | null;
  message?: string | null;
}): AdminErrorCode {
  const message = error.message ?? '';
  for (const [token, code] of Object.entries(TOKENS)) {
    if (message.includes(token)) return code;
  }
  const code = error.code ?? '';
  const byState = SQLSTATE_TO_CODE[code];
  if (byState !== undefined) return byState;
  if (code === '' && message === '') return 'network';
  return 'unexpected';
}
