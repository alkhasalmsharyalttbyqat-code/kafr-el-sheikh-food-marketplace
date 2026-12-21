import { t, type TranslationKey } from '@kfs/shared';

export type OrderErrorCode =
  | 'auth_required'
  | 'forbidden'
  | 'not_found'
  | 'invalid_transition'
  | 'unchanged'
  | 'reason_required'
  | 'cancel_window_closed'
  | 'cancel_not_allowed'
  | 'already_closed'
  | 'invalid_input'
  | 'rate_limited'
  | 'network'
  | 'unexpected';

const MESSAGE_TO_KEY: Readonly<Record<OrderErrorCode, TranslationKey>> = {
  auth_required: 'error.order.auth_required',
  forbidden: 'error.order.forbidden',
  not_found: 'error.order.not_found',
  invalid_transition: 'error.order.invalid_transition',
  unchanged: 'error.order.unchanged',
  reason_required: 'error.order.reason_required',
  cancel_window_closed: 'error.order.cancel_window_closed',
  cancel_not_allowed: 'error.order.cancel_not_allowed',
  already_closed: 'error.order.already_closed',
  invalid_input: 'error.order.invalid_input',
  rate_limited: 'error.order.rate_limited',
  network: 'error.order.network',
  unexpected: 'common.error',
};

/** The RPC tokens raised by P5, mapped to their client code. */
const TOKENS: Readonly<Record<string, OrderErrorCode>> = {
  AUTH_REQUIRED: 'auth_required',
  FORBIDDEN: 'forbidden',
  ORDER_NOT_FOUND: 'not_found',
  STATUS_INVALID: 'invalid_input',
  STATUS_UNCHANGED: 'unchanged',
  ORDER_TRANSITION_NOT_ALLOWED: 'invalid_transition',
  CANCEL_REASON_REQUIRED: 'reason_required',
  CANCEL_WINDOW_CLOSED: 'cancel_window_closed',
  CANCEL_NOT_ALLOWED: 'cancel_not_allowed',
  ORDER_ALREADY_CLOSED: 'already_closed',
  RATE_LIMITED: 'rate_limited',
};

const SQLSTATE_TO_CODE: Readonly<Record<string, OrderErrorCode>> = {
  '42501': 'forbidden',
  P0002: 'not_found',
  '22023': 'invalid_input',
  '23514': 'invalid_transition',
  '53400': 'rate_limited',
};

export interface GatewayErrorLike {
  readonly code?: string | null;
  readonly message?: string | null;
}

/**
 * P5 raises a token as the exception message and a SQLSTATE as the code. The
 * token is more specific (STATUS_UNCHANGED and ORDER_TRANSITION_NOT_ALLOWED
 * share 23514), so it is read first.
 */
export function mapGatewayError(error: GatewayErrorLike | null | undefined): OrderErrorCode {
  if (error === null || error === undefined) return 'unexpected';
  const message = (error.message ?? '').trim();
  const token = TOKENS[message];
  if (token !== undefined) return token;
  const code = error.code ?? '';
  const fromState = SQLSTATE_TO_CODE[code];
  if (fromState !== undefined) return fromState;
  if (/failed to fetch|network|load failed|networkerror/i.test(message)) return 'network';
  return 'unexpected';
}

export function errorMessageAr(code: OrderErrorCode): string {
  return t(MESSAGE_TO_KEY[code]);
}
