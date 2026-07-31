export const ar = {
  product: 'إدارة مشاوير',
  nav: {
    overview: 'نظرة عامة',
    runners: 'طلبات المندوبين',
    pricing: 'التسعير',
    dispatch: 'الطلبات والتوزيع',
    logout: 'تسجيل الخروج',
  },
  login: {
    title: 'دخول فريق الإدارة',
    body: 'الدخول المحلي متاح للتطوير فقط.',
    action: 'الدخول كمسؤول',
  },
} as const;

export const statusLabel: Record<string, string> = {
  PENDING: 'تحت المراجعة',
  APPROVED: 'معتمد',
  REJECTED: 'مرفوض',
  SUSPENDED: 'موقوف',
  DRAFT: 'مسودة',
  ACTIVE: 'مفعلة',
  INACTIVE: 'غير مفعلة',
  ARCHIVED: 'مؤرشفة',
  SEARCHING: 'جاري البحث',
  MANUAL_REVIEW: 'محتاج تدخل يدوي',
  ASSIGNED: 'تم الإسناد',
  OFFERED: 'العرض متاح',
  ACCEPTED: 'تم القبول',
  EXPIRED: 'انتهى',
};

export const dispatchFilters = ['SEARCHING', 'MANUAL_REVIEW', 'ASSIGNED'] as const;

export function pricingValuesAreValid(values: Record<string, number>): boolean {
  return Object.values(values).every((value) => Number.isFinite(value) && value >= 0);
}

export function arabicError(error: unknown): string {
  const value = String(error);
  if (value.includes('401')) return 'الجلسة انتهت، سجل دخول من جديد';
  if (value.includes('403')) return 'الحساب مش مسموح له بالإجراء ده';
  if (value.includes('409')) return 'البيانات اتغيرت أو فيه تعارض. حدث الصفحة وجرب تاني';
  if (value.includes('fetch')) return 'مش قادرين نوصل للخدمة دلوقتي';
  return 'حصلت مشكلة. حاول تاني';
}
