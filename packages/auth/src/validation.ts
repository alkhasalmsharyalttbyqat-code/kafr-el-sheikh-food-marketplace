import { emailSchema, passwordSchema, personNameSchema } from '@kfs/shared';

import { authFailure } from './errors';
import type { AuthResult } from './types';

/** A short list is enough to stop the most obvious choices without a paid API. */
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  '11111111',
  '00000000',
  'iloveyou',
  'admin123',
  'welcome1',
  'letmein1',
  'arabic12',
  'egypt123',
]);

export function validateEmail(value: string): AuthResult<string> {
  const parsed = emailSchema.safeParse(value);
  return parsed.success ? { ok: true, data: parsed.data } : authFailure('invalid_email');
}

export function validatePassword(value: string): AuthResult<string> {
  const parsed = passwordSchema.safeParse(value);
  if (!parsed.success) {
    return authFailure('weak_password');
  }
  const normalized = parsed.data.toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) {
    return authFailure('weak_password');
  }
  if (/^(.)\1+$/.test(parsed.data)) {
    return authFailure('weak_password');
  }
  return { ok: true, data: parsed.data };
}

export function validateFullName(value: string): AuthResult<string> {
  const parsed = personNameSchema.safeParse(value);
  return parsed.success ? { ok: true, data: parsed.data } : authFailure('invalid_name');
}
