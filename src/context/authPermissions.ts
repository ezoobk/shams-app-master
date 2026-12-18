import type { User } from '../types';

export const PAGE_PERMISSIONS: Record<string, { label: string; actions: string[] }> = {
  dashboard: {
    label: 'لوحة التحكم',
    actions: [
      'view',
      'view_stats',
      'view_invoices_summary',
      'view_purchases_summary',
      'view_wo_movements',
      'view_hr_card',
      'view_recent_activity',
      'qa_estimates',
      'qa_final_invoices',
      'qa_work_orders',
      'qa_shipping',
      'qa_letters',
      'view_hr_shortcuts',
    ],
  },
  estimates: { label: 'التقديرات والعروض', actions: ['view', 'create', 'edit', 'delete', 'print'] },
  workOrders: { label: 'أوامر التصنيع', actions: ['view', 'create', 'edit', 'delete', 'print', 'change_status'] },
  invoices: { label: 'سجل الصادر', actions: ['view', 'create', 'edit', 'delete', 'print', 'return'] },
  customers: { label: 'العملاء', actions: ['view', 'create', 'edit', 'delete'] },
  suppliers: { label: 'الموردون', actions: ['view', 'create', 'edit', 'delete'] },
  purchases: { label: 'المشتريات', actions: ['view', 'create', 'edit', 'delete', 'print'] },
  publicRequests: { label: 'طلبات الشراء العامة', actions: ['view', 'create', 'edit', 'delete'] },
  payments: { label: 'الدفعات وكشوف الحساب', actions: ['view', 'create', 'delete', 'print'] },
  pos: { label: 'البيع السريع', actions: ['view', 'sell', 'edit_price', 'discount', 'credit', 'summary', 'return', 'configure'] },
  drivers: { label: 'السائقون', actions: ['view', 'create', 'edit', 'delete'] },
  materials: { label: 'إدارة المواد', actions: ['view', 'create', 'edit', 'delete'] },
  worksOf: { label: 'أنواع الأعمال', actions: ['view', 'create', 'edit', 'delete'] },
  estimateCategories: { label: 'تصنيف التقديرات', actions: ['view', 'create', 'edit', 'delete'] },
  workTemplates: { label: 'قوالب الأعمال', actions: ['view', 'create', 'edit', 'delete'] },
  hr: { label: 'الموارد البشرية', actions: ['view', 'create', 'edit', 'delete', 'sync', 'payroll', 'print'] },
  reports: { label: 'التقارير والأداء', actions: ['view', 'view_financials', 'export'] },
  settings: { label: 'الإعدادات العامة', actions: ['view', 'manage'] },
  users: { label: 'إدارة المستخدمين', actions: ['view', 'manage'] },
  auditLog: { label: 'سجل حركات النظام', actions: ['view', 'manage', 'export'] },
};

export const ACTION_LABELS: Record<string, string> = {
  view: 'عرض الصفحة',
  create: 'إضافة',
  edit: 'تعديل',
  delete: 'حذف',
  print: 'طباعة/تصدير',
  export: 'تصدير التقارير والبيانات',
  view_financials: 'عرض البيانات المالية',
  change_status: 'تغيير الحالة',
  sell: 'إتمام البيع',
  edit_price: 'تعديل السعر',
  discount: 'خصم فوق الحد',
  credit: 'البيع على الحساب',
  summary: 'ملخص اليوم',
  return: 'استرجاع الفواتير',
  configure: 'تنسيق اللوحات',
  sync: 'مزامنة جهاز البصمة',
  payroll: 'احتساب واعتماد مسير الرواتب',
  manage: 'إدارة وتعديل كامل',
  view_stats: 'إجماليات النظام العامة',
  view_invoices_summary: 'إجمالي الفواتير النهائية',
  view_purchases_summary: 'إجمالي فواتير المشتريات',
  view_wo_movements: 'آخر حركات أوامر التصنيع',
  view_hr_card: 'مؤشرات الموارد البشرية',
  view_recent_activity: 'أحدث السجلات والملفات',
  qa_estimates: 'اختصار فاتورة مبدئية',
  qa_final_invoices: 'اختصار فاتورة نهائية',
  qa_work_orders: 'اختصار أمر تصنيع',
  qa_shipping: 'اختصار أمر نقل',
  qa_letters: 'اختصار مراسلة',
  view_hr_shortcuts: 'اختصارات الموارد البشرية',
};

export const ALL_PAGES = Object.keys(PAGE_PERMISSIONS).map((id) => ({
  id,
  label: PAGE_PERMISSIONS[id].label,
}));

export function normalizeUserPermissions(rawUser: User): User {
  const finalUser: User = { ...rawUser };
  if (!finalUser.permissions) {
    finalUser.permissions = {};
    (finalUser.allowedPages || []).forEach((p) => {
      finalUser.permissions[p] = PAGE_PERMISSIONS[p]?.actions || ['view'];
    });
  }
  if (finalUser.permissions.dashboard && finalUser.permissions.dashboard.includes('view')) {
    const hasGranular = finalUser.permissions.dashboard.some(
      (a) => (a.startsWith('view_') && a !== 'view_financials') || a.startsWith('qa_')
    );
    if (!hasGranular) {
      finalUser.permissions.dashboard = [...PAGE_PERMISSIONS.dashboard.actions];
    }
  }
  return finalUser;
}

export function evaluateUserPermission(
  currentUser: User | null,
  pageId: string,
  action: string = 'view'
): boolean {
  if (!currentUser) return false;
  if (pageId === 'superAdmin') return currentUser.role === 'super_admin';
  if (currentUser.role === 'admin' || currentUser.role === 'super_admin') return true;

  let perms = currentUser.permissions;
  if (!perms) {
    perms = {};
    (currentUser.allowedPages || []).forEach((p) => {
      perms[p] = PAGE_PERMISSIONS[p]?.actions || ['view'];
    });
  }

  const userActions = perms[pageId] || [];
  if (pageId === 'dashboard' && action !== 'view' && userActions.includes('view')) {
    const hasConfiguredGranular = userActions.some(
      (a) => (a.startsWith('view_') && a !== 'view_financials') || a.startsWith('qa_')
    );
    if (!hasConfiguredGranular) {
      return true;
    }
  }
  return userActions.includes(action);
}
