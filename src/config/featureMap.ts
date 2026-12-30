/**
 * Single source of truth for plan entitlements ("features"): which module each feature key unlocks,
 * which collection tables and screens belong to it, and how per-tenant overrides combine with the
 * plan's feature list. Imported by both the API server and the web client.
 */

export const FEATURE_KEYS = [
  'core',
  'estimates',
  'work_orders',
  'invoices',
  'purchases',
  'customers',
  'suppliers',
  'reports',
  'hr',
  'attendance',
  'zkteco',
  'shipping',
  'notifications',
  'priority_support',
  'executive_reports',
  'pos',
  'sales_returns',
  'public_requests',
  'showcase',
  'composite_materials',
  'contracting_work_orders',
  'inventory',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

/** Modules a tenant can be sold/granted individually (shown in the super-admin overrides editor). */
export const SELLABLE_FEATURES: FeatureKey[] = [
  'estimates',
  'composite_materials',
  'work_orders',
  'invoices',
  'pos',
  'sales_returns',
  'purchases',
  'public_requests',
  'shipping',
  'attendance',
  'hr',
  'zkteco',
  'notifications',
  'reports',
  'showcase',
];

/** Advertised on plan cards but unlocking nothing of their own yet. */
export const MARKETING_ONLY_FEATURES: FeatureKey[] = ['executive_reports', 'priority_support'];

/**
 * A module that includes another: full HR covers attendance, and estimates bring stock (the owner's decision:
 * stock is there wherever estimates are). Applied to every plan and tenant, so a plan with HR never needs
 * attendance listed separately, while a plan can sell attendance alone.
 */
export const IMPLIED_FEATURES: Partial<Record<FeatureKey, FeatureKey[]>> = {
  hr: ['attendance'],
  estimates: ['inventory'],
};

/**
 * A module a plan opens for one kind of company only: with contracting_work_orders, a contracting company
 * gets work orders and any other company gets nothing. The activity is the one kept on the company record
 * (registration, or the platform owner), not the product labels a company may change in its settings.
 */
export const ACTIVITY_FEATURES: Partial<Record<FeatureKey, { industry: string; opens: FeatureKey }>> = {
  contracting_work_orders: { industry: 'contracting', opens: 'work_orders' },
};

export const FEATURE_LABELS_AR: Record<FeatureKey, string> = {
  core: 'الأساسيات',
  estimates: 'التسعير وعروض الأسعار',
  work_orders: 'أوامر التصنيع',
  invoices: 'الفواتير وسجل الصادر',
  purchases: 'المشتريات',
  customers: 'العملاء',
  suppliers: 'الموردون',
  reports: 'التقارير',
  hr: 'الموارد البشرية والرواتب',
  attendance: 'الحضور والانصراف',
  zkteco: 'ربط أجهزة البصمة',
  shipping: 'أوامر النقل والسائقون',
  notifications: 'إشعارات واتساب و SMS',
  priority_support: 'الدعم ذو الأولوية',
  executive_reports: 'التقارير التنفيذية',
  pos: 'البيع السريع',
  sales_returns: 'استرجاع المبيعات',
  public_requests: 'طلبات الشراء العامة',
  showcase: 'الظهور في صفحة «عملاؤنا»',
  composite_materials: 'المواد المركّبة',
  contracting_work_orders: 'أمر العمل المفتوح (لشركات المقاولات)',
  inventory: 'المخزون',
};

export function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === 'string' && (FEATURE_KEYS as readonly string[]).includes(value);
}

/**
 * Collection tables owned by a module. Shared reference data (customers, suppliers, materials,
 * works, letters, settings, users) stays ungated so every plan's core flows keep working.
 */
const EXACT_TABLE_FEATURES: Record<string, FeatureKey> = {
  estimates: 'estimates',
  estimate_categories: 'estimates',
  // Work templates were removed (migration 042); the table is kept, readable with estimates.
  work_templates: 'estimates',
  work_orders: 'work_orders',
  invoices: 'invoices',
  deleted_invoices: 'invoices',
  pos_layouts: 'pos',
  purchase_invoices: 'purchases',
  shipping_orders: 'shipping',
  drivers: 'shipping',
  // Attendance on its own: the people, their shifts and leaves, and the punches.
  hr_employees: 'attendance',
  hr_shifts: 'attendance',
  hr_leaves: 'attendance',
  hr_attendance_logs: 'attendance',
};

/** Feature required to read or write a `/api/collection/:table` table, or `null` when ungated. */
export function resolveTableFeature(table: string): FeatureKey | null {
  const exact = EXACT_TABLE_FEATURES[table];
  if (exact) return exact;
  // Payroll, overtime, advances and settlements stay with full HR.
  if (table.startsWith('hr_')) return 'hr';
  return null;
}

/** Feature required to open a main navigation tab, or `null` when the tab is always available. */
export const VIEW_FEATURES: Partial<Record<string, FeatureKey>> = {
  estimates: 'estimates',
  workOrders: 'work_orders',
  invoices: 'invoices',
  pos: 'pos',
  purchases: 'purchases',
  publicRequests: 'public_requests',
  hr: 'attendance',
  reports: 'reports',
  inventory: 'inventory',
};

export function resolveViewFeature(viewId: string): FeatureKey | null {
  return VIEW_FEATURES[viewId] ?? null;
}

export interface FeatureOverrides {
  add: FeatureKey[];
  remove: FeatureKey[];
}

/** Normalizes a stored `subscriptions.feature_overrides` JSON value (unknown keys are dropped). */
export function normalizeFeatureOverrides(raw: unknown): FeatureOverrides {
  const obj = raw && typeof raw === 'object' ? (raw as { add?: unknown; remove?: unknown }) : {};
  const pick = (list: unknown): FeatureKey[] =>
    Array.isArray(list) ? Array.from(new Set(list.filter(isFeatureKey))) : [];
  const add = pick(obj.add);
  const remove = pick(obj.remove).filter((k) => !add.includes(k));
  return { add, remove };
}

/** Effective tenant features: plan features + overrides.add − overrides.remove ('core' always kept). */
export function applyFeatureOverrides(planFeatures: readonly string[], rawOverrides: unknown, industry: unknown): string[] {
  const { add, remove } = normalizeFeatureOverrides(rawOverrides);
  const result = new Set<string>(planFeatures);
  for (const k of add) result.add(k);
  for (const k of withActivityFeatures(Array.from(result), industry)) result.add(k);
  for (const k of remove) {
    if (k !== 'core') result.delete(k);
  }
  return withImpliedFeatures(Array.from(result));
}

/** Adds the modules these features open for a company of this activity. */
export function withActivityFeatures(features: readonly string[], industry: unknown): string[] {
  const result = new Set<string>(features);
  for (const key of features) {
    const rule = isFeatureKey(key) ? ACTIVITY_FEATURES[key] : undefined;
    if (rule && rule.industry === industry) result.add(rule.opens);
  }
  return Array.from(result);
}

/** Adds the modules that come with another (HR → attendance). */
export function withImpliedFeatures(features: readonly string[]): string[] {
  const result = new Set<string>(features);
  for (const key of features) {
    for (const implied of (isFeatureKey(key) && IMPLIED_FEATURES[key]) || []) result.add(implied);
  }
  return Array.from(result);
}
