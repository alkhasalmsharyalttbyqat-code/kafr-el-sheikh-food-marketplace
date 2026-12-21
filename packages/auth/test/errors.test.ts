import { describe, expect, it } from 'vitest';

import { AUTH_ERROR_MESSAGES, authFailure, mapGatewayError } from '../src/errors';
import type { AuthErrorCode } from '../src/types';

describe('mapGatewayError', () => {
  it('maps invalid credentials', () => {
    const failure = mapGatewayError({ code: 'invalid_credentials', status: 400 });
    expect(failure.code).toBe('invalid_credentials');
    expect(failure.messageAr).toContain('كلمة المرور');
  });

  it('maps an unconfirmed email', () => {
    expect(mapGatewayError({ code: 'email_not_confirmed' }).code).toBe('email_not_confirmed');
  });

  it('maps an existing account', () => {
    expect(mapGatewayError({ code: 'user_already_exists' }).code).toBe('email_taken');
  });

  it('maps rate limiting by status', () => {
    expect(mapGatewayError({ status: 429 }).code).toBe('rate_limited');
  });

  it('maps a network failure', () => {
    expect(mapGatewayError(new TypeError('Failed to fetch')).code).toBe('network');
  });

  it('falls back to a safe generic error', () => {
    expect(mapGatewayError({ message: 'boom' }).code).toBe('unexpected');
    expect(mapGatewayError(null).code).toBe('unexpected');
  });
});

describe('AUTH_ERROR_MESSAGES', () => {
  it('covers every code with Arabic text', () => {
    const codes: AuthErrorCode[] = [
      'invalid_email',
      'weak_password',
      'invalid_name',
      'invalid_credentials',
      'email_not_confirmed',
      'email_taken',
      'rate_limited',
      'session_expired',
      'mfa_required',
      'invalid_mfa_code',
      'network',
      'unexpected',
    ];
    for (const code of codes) {
      expect(AUTH_ERROR_MESSAGES[code].length).toBeGreaterThan(10);
      expect(authFailure(code)).toEqual({ ok: false, code, messageAr: AUTH_ERROR_MESSAGES[code] });
    }
  });
});
