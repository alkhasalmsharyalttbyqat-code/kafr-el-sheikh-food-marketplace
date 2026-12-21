import type { AuthErrorCode, AuthFailure } from './types';

export const AUTH_ERROR_MESSAGES: Readonly<Record<AuthErrorCode, string>> = {
  invalid_email: 'صيغة البريد الإلكتروني غير صحيحة.',
  weak_password: 'كلمة المرور ضعيفة. استخدم 8 أحرف على الأقل وتجنّب الكلمات الشائعة.',
  invalid_name: 'الاسم قصير جدًا. اكتب اسمًا من حرفين على الأقل.',
  invalid_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  email_not_confirmed: 'يجب تأكيد بريدك الإلكتروني أولًا. تحقق من صندوق الوارد.',
  email_taken: 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول أو استعادة كلمة المرور.',
  rate_limited: 'محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.',
  session_expired: 'انتهت الجلسة. سجّل الدخول من جديد.',
  mfa_required: 'هذا الحساب يتطلب رمز التحقق الثنائي.',
  invalid_mfa_code: 'رمز التحقق غير صحيح أو انتهت صلاحيته.',
  network: 'تعذّر الاتصال بالشبكة. تحقق من الإنترنت وأعد المحاولة.',
  unexpected: 'حدث خطأ غير متوقع. أعد المحاولة لاحقًا.',
};

export function authFailure(code: AuthErrorCode): AuthFailure {
  return { ok: false, code, messageAr: AUTH_ERROR_MESSAGES[code] };
}

interface GatewayErrorShape {
  readonly code?: unknown;
  readonly status?: unknown;
  readonly message?: unknown;
}

const CODE_MAP: Readonly<Record<string, AuthErrorCode>> = {
  invalid_credentials: 'invalid_credentials',
  invalid_grant: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  user_already_exists: 'email_taken',
  email_exists: 'email_taken',
  weak_password: 'weak_password',
  over_email_send_rate_limit: 'rate_limited',
  over_request_rate_limit: 'rate_limited',
  over_sms_send_rate_limit: 'rate_limited',
  mfa_verification_failed: 'invalid_mfa_code',
  invalid_totp: 'invalid_mfa_code',
  mfa_challenge_expired: 'invalid_mfa_code',
  session_not_found: 'session_expired',
  refresh_token_not_found: 'session_expired',
};

export function mapGatewayError(error: unknown): AuthFailure {
  if (error === null || error === undefined) {
    return authFailure('unexpected');
  }

  const shape = error as GatewayErrorShape;
  const code = typeof shape.code === 'string' ? shape.code : '';
  const status = typeof shape.status === 'number' ? shape.status : undefined;
  const message = typeof shape.message === 'string' ? shape.message : '';

  if (code !== '' && CODE_MAP[code] !== undefined) {
    return authFailure(CODE_MAP[code]);
  }

  if (status === 429) {
    return authFailure('rate_limited');
  }

  if (status === 400 && /invalid login credentials/i.test(message)) {
    return authFailure('invalid_credentials');
  }

  if (status === 401 || status === 403) {
    return authFailure('invalid_credentials');
  }

  if (error instanceof TypeError || /failed to fetch|network ?error|load failed/i.test(message)) {
    return authFailure('network');
  }

  return authFailure('unexpected');
}
