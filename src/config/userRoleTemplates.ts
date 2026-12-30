import { PAGE_PERMISSIONS } from '../context/authPermissions';

/** Pages of the permissions list grouped like the sidebar, so a long list reads as a few short ones. */
export const PERMISSION_SECTIONS: Array<{ id: string; label: string; pages: string[] }> = [
  { id: 'dashboard', label: 'لوحة التحكم', pages: ['dashboard'] },
  { id: 'operations', label: 'العمليات', pages: ['estimates', 'workOrders', 'pos', 'invoices', 'purchases', 'publicRequests'] },
  { id: 'finance', label: 'المالية والعملاء', pages: ['payments', 'customers', 'suppliers', 'drivers'] },
  {
    id: 'resources',
    label: 'الموارد والتقارير',
    pages: ['materials', 'inventory', 'worksOf', 'estimateCategories', 'hr', 'reports'],
  },
  { id: 'system', label: 'إدارة النظام', pages: ['settings', 'users', 'auditLog'] },
];

/** Every permission page in a section; pages missing from the list above land in «أخرى». */
export function permissionSections(): Array<{ id: string; label: string; pages: string[] }> {
  const known = new Set(PERMISSION_SECTIONS.flatMap((s) => s.pages));
  const sections = PERMISSION_SECTIONS.map((s) => ({ ...s, pages: s.pages.filter((p) => p in PAGE_PERMISSIONS) }));
  const rest = Object.keys(PAGE_PERMISSIONS).filter((p) => !known.has(p));
  if (rest.length > 0) sections.push({ id: 'other', label: 'أخرى', pages: rest });
  return sections.filter((s) => s.pages.length > 0);
}

type Grants = Record<string, string[] | 'all'>;

/** Ready-made roles: a starting point that can still be edited page by page. */
export const ROLE_TEMPLATES: Array<{ id: string; label: string; description: string; grants: Grants }> = [
  {
    id: 'cashier',
    label: 'كاشير',
    description: 'البيع السريع وملخص اليوم، وعرض العملاء',
    // No dashboard: a cashier signs in to the quick sale page.
    grants: { pos: ['view', 'sell', 'summary'], customers: ['view'] },
  },
  {
    id: 'sales',
    label: 'مبيعات',
    description: 'التقديرات والفواتير والعملاء والتحصيل',
    grants: {
      dashboard: ['view', 'view_invoices_summary', 'qa_estimates', 'qa_final_invoices'],
      estimates: ['view', 'create', 'edit', 'print'],
      invoices: ['view', 'create', 'edit', 'print'],
      pos: ['view', 'sell', 'summary'],
      customers: ['view', 'create', 'edit'],
      payments: ['view', 'create', 'print'],
      inventory: ['view'],
    },
  },
  {
    id: 'accountant',
    label: 'محاسب',
    description: 'الفواتير والمشتريات والسندات وكشوف الحساب والتقارير المالية',
    grants: {
      dashboard: ['view', 'view_stats', 'view_invoices_summary', 'view_purchases_summary'],
      invoices: ['view', 'print', 'return'],
      purchases: ['view', 'create', 'edit', 'print'],
      publicRequests: ['view', 'create', 'edit'],
      payments: 'all',
      customers: ['view', 'create', 'edit'],
      suppliers: ['view', 'create', 'edit'],
      inventory: ['view', 'view_costs', 'adjust'],
      reports: 'all',
    },
  },
  {
    id: 'production',
    label: 'مشرف إنتاج',
    description: 'أوامر التصنيع وحالاتها، وعرض التقديرات والمواد',
    grants: {
      dashboard: ['view', 'view_wo_movements', 'qa_work_orders'],
      workOrders: ['view', 'create', 'edit', 'print', 'change_status', 'issue_materials'],
      estimates: ['view'],
      materials: ['view'],
      inventory: ['view'],
      worksOf: ['view'],
    },
  },
  {
    id: 'hr',
    label: 'موارد بشرية',
    description: 'الموظفون والحضور والرواتب',
    grants: { dashboard: ['view', 'view_hr_card', 'view_hr_shortcuts'], hr: 'all' },
  },
  {
    id: 'viewer',
    label: 'عرض فقط',
    description: 'يفتح كل الصفحات دون إضافة أو تعديل',
    grants: {
      ...Object.fromEntries(Object.keys(PAGE_PERMISSIONS).map((p) => [p, ['view']])),
      dashboard: PAGE_PERMISSIONS.dashboard.actions.filter((a) => a === 'view' || a.startsWith('view_')),
    },
  },
];

/** The permissions a template grants, keeping only actions that exist (and `view` with any other). */
export function templatePermissions(templateId: string): Record<string, string[]> {
  const t = ROLE_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return {};
  const out: Record<string, string[]> = {};
  for (const [page, grant] of Object.entries(t.grants)) {
    const all = PAGE_PERMISSIONS[page]?.actions;
    if (!all) continue;
    const actions = grant === 'all' ? [...all] : all.filter((a) => grant.includes(a));
    if (actions.length === 0) continue;
    if (!actions.includes('view') && all.includes('view')) actions.unshift('view');
    out[page] = actions;
  }
  return out;
}

/** Granted / available counts for a page, ignoring actions the catalogue no longer has. */
export function grantedCount(pageId: string, permissions: Record<string, string[]>): { granted: number; total: number } {
  const all = PAGE_PERMISSIONS[pageId]?.actions ?? [];
  const mine = new Set(permissions[pageId] ?? []);
  return { granted: all.filter((a) => mine.has(a)).length, total: all.length };
}
