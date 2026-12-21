export type CatalogErrorCode =
  | 'invalid_input'
  | 'invalid_query'
  | 'invalid_limit'
  | 'invalid_cursor'
  | 'invalid_slug'
  | 'invalid_url'
  | 'not_found'
  | 'forbidden'
  | 'conflict'
  | 'rate_limited'
  | 'network'
  | 'qr_failed'
  | 'unexpected';

export const CATALOG_ERROR_MESSAGES: Readonly<Record<CatalogErrorCode, string>> = {
  invalid_input: 'البيانات غير صحيحة. راجع الحقول المطلوبة.',
  invalid_query: 'اكتب كلمتين على الأقل للبحث.',
  invalid_limit: 'عدد النتائج غير صالح.',
  invalid_cursor: 'تعذّر تحميل الصفحة التالية. أعد البحث.',
  invalid_slug: 'رابط المطعم غير صالح.',
  invalid_url: 'الرابط غير صالح.',
  not_found: 'العنصر غير موجود أو لم يعد متاحًا.',
  forbidden: 'لا تملك صلاحية لهذا الإجراء.',
  conflict: 'هناك تعارض مع بيانات موجودة.',
  rate_limited: 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.',
  network: 'تعذّر الاتصال بالشبكة. تحقّق من الإنترنت وأعد المحاولة.',
  qr_failed: 'تعذّر إنشاء رمز QR.',
  unexpected: 'حدث خطأ غير متوقع. أعد المحاولة لاحقًا.',
};

export type CatalogFailure = {
  readonly ok: false;
  readonly code: CatalogErrorCode;
  readonly messageAr: string;
};

export type CatalogSuccess<T> = { readonly ok: true; readonly data: T };

export type CatalogResult<T> = CatalogSuccess<T> | CatalogFailure;

export function catalogFailure(code: CatalogErrorCode): CatalogFailure {
  return { ok: false, code, messageAr: CATALOG_ERROR_MESSAGES[code] };
}

export function catalogSuccess<T>(data: T): CatalogSuccess<T> {
  return { ok: true, data };
}
