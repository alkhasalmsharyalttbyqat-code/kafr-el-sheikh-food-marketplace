/**
 * Arabic is the source language of the product (ADR-0006).
 * Keys are stable identifiers; values are the only place user-facing text lives.
 */
export const ar = {
  'app.name': 'سوق كفر الشيخ',
  'common.loading': 'جارٍ التحميل…',
  'common.retry': 'إعادة المحاولة',
  'common.error': 'حدث خطأ، حاول مرة أخرى',
  'common.offline': 'لا يوجد اتصال بالإنترنت',
  'common.empty': 'لا يوجد شيء هنا بعد',
  'common.cancel': 'إلغاء',
  'common.confirm': 'تأكيد',
  'common.save': 'حفظ',
  'common.close': 'إغلاق',
  'common.minutes': '{count} دقيقة',
  'order.status.pending': 'بانتظار تأكيد المطعم',
  'order.status.confirmed': 'تم تأكيد الطلب',
  'order.status.preparing': 'قيد التحضير',
  'order.status.out_for_delivery': 'في الطريق إليك',
  'order.status.delivered': 'تم التسليم',
  'order.status.cancelled': 'تم الإلغاء',
  'order.status.rejected': 'اعتذر المطعم عن الطلب',
  'error.auth.required': 'سجّل الدخول للمتابعة',
  'error.zone.not_covered': 'هذه المنطقة غير مغطاة حاليًا',
  'error.restaurant.unavailable': 'المطعم غير متاح للطلبات الآن',
  'error.order.invalid_transition': 'لا يمكن تغيير حالة الطلب إلى هذه الحالة',
  'error.coupon.invalid': 'الكوبون غير صالح أو منتهي',
} as const;
