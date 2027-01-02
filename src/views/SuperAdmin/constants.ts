import type { AdminTenantSummary, TenantStatusType } from '../../api/superAdminApi';
import type { BadgeTone } from '../../components/ui/Badge';

export const TENANT_STATUS_BADGE: Record<TenantStatusType, { label: string; tone: BadgeTone }> = {
  active: { label: 'نشطة', tone: 'success' },
  trial: { label: 'فترة تجريبية', tone: 'info' },
  past_due: { label: 'منتهية السداد', tone: 'warning' },
  suspended: { label: 'مجمّدة', tone: 'danger' },
  cancelled: { label: 'ملغاة', tone: 'neutral' },
};

export const ADMIN_ACTION_LABELS: Record<string, { label: string; tone: BadgeTone }> = {
  RECEIPT_APPROVED: { label: 'اعتماد إيصال', tone: 'success' },
  RECEIPT_REJECTED: { label: 'رفض إيصال', tone: 'danger' },
  VOUCHERS_GENERATED: { label: 'توليد قسائم', tone: 'brand' },
  TENANT_STATUS_CHANGED: { label: 'تعديل حالة شركة', tone: 'warning' },
  TENANT_PLAN_CHANGED: { label: 'تعديل باقة شركة', tone: 'info' },
  TENANT_FEATURES_CHANGED: { label: 'تعديل وحدات شركة', tone: 'neutral' },
  PLAN_UPDATED: { label: 'تعديل باقة المنصة', tone: 'warning' },
  PLAN_CREATED: { label: 'إنشاء باقة', tone: 'brand' },
  PLAN_ARCHIVED: { label: 'أرشفة باقة', tone: 'neutral' },
  PLAN_RESTORED: { label: 'استعادة باقة', tone: 'success' },
  TENANT_PRICE_CHANGED: { label: 'سعر خاص لشركة', tone: 'info' },
  DISCOUNT_CODE_SAVED: { label: 'كود خصم', tone: 'brand' },
  BILLING_SETTINGS_SAVED: { label: 'حسابات الدفع', tone: 'warning' },
  ACCOUNT_RECOVERY_ISSUED: { label: 'إصدار رابط استعادة', tone: 'warning' },
  ACCOUNT_RECOVERY_DISMISSED: { label: 'إغلاق طلب استعادة', tone: 'neutral' },
  USER_SUSPENDED: { label: 'إيقاف مستخدم', tone: 'danger' },
  USER_ACTIVATED: { label: 'تفعيل مستخدم', tone: 'success' },
  PURCHASE_REQUEST_FROZEN: { label: 'تجميد طلب شراء', tone: 'warning' },
  PURCHASE_REQUEST_UNFROZEN: { label: 'فكّ تجميد طلب شراء', tone: 'success' },
  PURCHASE_REQUEST_DELETED: { label: 'حذف طلب شراء', tone: 'danger' },
};

/** Badge for an admin action, falling back to the raw action code. */
export const adminActionBadge = (actionType: string) =>
  ADMIN_ACTION_LABELS[actionType] ?? { label: actionType, tone: 'neutral' as BadgeTone };

/** Whether this tenant is the platform owner's own company (protected from freezing). */
export const isPlatformTenant = (tenant: AdminTenantSummary, currentTenantId: string | null) =>
  Boolean(currentTenantId && tenant.id.toLowerCase() === currentTenantId.toLowerCase());
