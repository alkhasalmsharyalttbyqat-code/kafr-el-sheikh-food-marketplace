export type MediaErrorCode =
  | 'empty_file'
  | 'too_large'
  | 'unsupported_type'
  | 'mime_mismatch'
  | 'extension_mismatch'
  | 'unreadable_file'
  | 'conversion_failed'
  | 'aborted'
  | 'invalid_path'
  | 'network';

export const MEDIA_ERROR_MESSAGES: Readonly<Record<MediaErrorCode, string>> = {
  empty_file: 'الملف فارغ. اختر صورة أخرى.',
  too_large: 'حجم الصورة أكبر من 5 ميجابايت. صغّرها ثم أعد المحاولة.',
  unsupported_type: 'الصيغة غير مدعومة. المسموح: JPG أو PNG أو WebP.',
  mime_mismatch: 'نوع الملف لا يطابق محتواه الحقيقي. أعد تصدير الصورة.',
  extension_mismatch: 'امتداد الملف لا يطابق نوعه الحقيقي. أعد تصدير الصورة.',
  unreadable_file: 'تعذّر قراءة الملف. أعد المحاولة.',
  conversion_failed: 'تعذّر تجهيز الصورة. جرّب صورة أخرى.',
  aborted: 'أُلغي الرفع.',
  invalid_path: 'مسار التخزين غير صالح.',
  network: 'تعذّر الاتصال بالشبكة. تحقّق من الإنترنت وأعد المحاولة.',
};

export type MediaFailure = {
  readonly ok: false;
  readonly code: MediaErrorCode;
  readonly messageAr: string;
};

export type MediaSuccess<T> = { readonly ok: true; readonly data: T };

export type MediaResult<T> = MediaSuccess<T> | MediaFailure;

export function mediaFailure(code: MediaErrorCode): MediaFailure {
  return { ok: false, code, messageAr: MEDIA_ERROR_MESSAGES[code] };
}

export function mediaSuccess<T>(data: T): MediaSuccess<T> {
  return { ok: true, data };
}
