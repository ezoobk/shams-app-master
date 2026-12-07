import type { TenantStatusType } from '../../api/superAdminApi';

export const TENANT_STATUS_BADGE: Record<TenantStatusType, { label: string; cls: string }> = {
  active: { label: 'نشطة', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  trial: { label: 'فترة تجريبية', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  past_due: { label: 'منتهية السداد', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  suspended: { label: 'مجمّدة', cls: 'bg-red-50 text-red-700 border-red-200' },
  cancelled: { label: 'ملغاة', cls: 'bg-slate-100 text-slate-600 border-slate-300' },
};

export const ADMIN_ACTION_LABELS: Record<string, { label: string; cls: string }> = {
  RECEIPT_APPROVED: { label: 'اعتماد إيصال', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  RECEIPT_REJECTED: { label: 'رفض إيصال', cls: 'bg-red-50 text-red-700 border-red-200' },
  VOUCHERS_GENERATED: { label: 'توليد قسائم', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  TENANT_STATUS_CHANGED: { label: 'تعديل حالة شركة', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  TENANT_PLAN_CHANGED: { label: 'تعديل باقة شركة', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  TENANT_FEATURES_CHANGED: { label: 'تعديل وحدات شركة', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
};
