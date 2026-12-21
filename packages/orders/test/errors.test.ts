import { describe, expect, it } from 'vitest';
import { errorMessageAr, mapGatewayError } from '../src/errors';

describe('mapGatewayError', () => {
  it('reads the P5 tokens', () => {
    expect(mapGatewayError({ message: 'ORDER_TRANSITION_NOT_ALLOWED' })).toBe('invalid_transition');
    expect(mapGatewayError({ message: 'STATUS_UNCHANGED' })).toBe('unchanged');
    expect(mapGatewayError({ message: 'CANCEL_WINDOW_CLOSED' })).toBe('cancel_window_closed');
    expect(mapGatewayError({ message: 'ORDER_ALREADY_CLOSED' })).toBe('already_closed');
    expect(mapGatewayError({ message: 'FORBIDDEN' })).toBe('forbidden');
  });

  it('falls back to the SQLSTATE when the message is a sentence', () => {
    expect(mapGatewayError({ code: 'P0002', message: 'no rows' })).toBe('not_found');
    expect(mapGatewayError({ code: '42501' })).toBe('forbidden');
  });

  it('detects a dead connection', () => {
    expect(mapGatewayError({ message: 'TypeError: Failed to fetch' })).toBe('network');
  });

  it('does not pretend to understand anything else', () => {
    expect(mapGatewayError({ message: 'boom', code: 'XX000' })).toBe('unexpected');
    expect(mapGatewayError(null)).toBe('unexpected');
  });
});

describe('errorMessageAr', () => {
  it('never leaks the raw key', () => {
    const codes = [
      'auth_required',
      'forbidden',
      'not_found',
      'invalid_transition',
      'unchanged',
      'reason_required',
      'cancel_window_closed',
      'cancel_not_allowed',
      'already_closed',
      'invalid_input',
      'rate_limited',
      'network',
      'unexpected',
    ] as const;
    for (const code of codes) {
      expect(errorMessageAr(code)).not.toMatch(/^(error|common)\./);
    }
  });
});
