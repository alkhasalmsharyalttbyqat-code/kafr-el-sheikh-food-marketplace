import { z } from 'zod';

import { MAX_MONEY_PIASTRES } from './money';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'email_too_long')
  .pipe(z.email('invalid_email'));

export const passwordSchema = z.string().min(8, 'password_too_short').max(72, 'password_too_long');

/** Egyptian mobile numbers: 010/011/012/015 followed by 8 digits. */
export const egyptianPhoneSchema = z
  .string()
  .trim()
  .regex(/^01[0125][0-9]{8}$/, 'invalid_egyptian_phone');

export const optionalPhoneSchema = z.union([z.literal(''), egyptianPhoneSchema]).optional();

export const personNameSchema = z.string().trim().min(2, 'name_too_short').max(60, 'name_too_long');

export const orderNoteSchema = z.string().trim().max(300, 'note_too_long');

export const moneySchema = z
  .number()
  .int('money_must_be_integer')
  .min(0, 'money_negative')
  .max(MAX_MONEY_PIASTRES);

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'invalid_slug');

/** Accepts local or international input and returns the canonical local form. */
export function normalizeEgyptianPhone(input: string): string {
  const digits = input.replace(/[^0-9]/g, '');
  if (digits.startsWith('0020')) return `0${digits.slice(4)}`;
  if (digits.startsWith('20')) return `0${digits.slice(2)}`;
  return digits;
}
