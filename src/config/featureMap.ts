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
  'zkteco',
  'shipping',
  'notifications',
  'priority_support',
  'executive_reports',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

/** Modules a tenant can be sold/granted individually (shown in the super-admin overrides editor). */
export const SELLABLE_FEATURES: FeatureKey[] = [
  'estimates',
  'work_orders',
  'invoices',
  'purchases',
  'shipping',
  'hr',
  'zkteco',
  'notifications',
  'reports',
];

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
  zkteco: 'ربط أجهزة البصمة',
  shipping: 'أوامر النقل والسائقون',
  notifications: 'إشعارات واتساب و SMS',
  priority_support: 'الدعم ذو الأولوية',
  executive_reports: 'التقارير التنفيذية',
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
  work_orders: 'work_orders',
  invoices: 'invoices',
  deleted_invoices: 'invoices',
  purchase_invoices: 'purchases',
  shipping_orders: 'shipping',
  drivers: 'shipping',
};

/** Feature required to read or write a `/api/collection/:table` table, or `null` when ungated. */
export function resolveTableFeature(table: string): FeatureKey | null {
  if (table.startsWith('hr_')) return 'hr';
  return EXACT_TABLE_FEATURES[table] ?? null;
}

/** Feature required to open a main navigation tab, or `null` when the tab is always available. */
export const VIEW_FEATURES: Partial<Record<string, FeatureKey>> = {
  estimates: 'estimates',
  workOrders: 'work_orders',
  invoices: 'invoices',
  purchases: 'purchases',
  hr: 'hr',
  reports: 'reports',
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
export function applyFeatureOverrides(planFeatures: readonly string[], rawOverrides: unknown): string[] {
  const { add, remove } = normalizeFeatureOverrides(rawOverrides);
  const result = new Set<string>(planFeatures);
  for (const k of add) result.add(k);
  for (const k of remove) {
    if (k !== 'core') result.delete(k);
  }
  return Array.from(result);
}

/** Lowest standard plan that includes a feature (for upgrade hints); `null` for starter features. */
export const FEATURE_MIN_PLAN: Partial<Record<FeatureKey, 'Pro' | 'Enterprise'>> = {
  estimates: 'Pro',
  hr: 'Pro',
  zkteco: 'Pro',
  shipping: 'Pro',
  notifications: 'Pro',
  priority_support: 'Enterprise',
  executive_reports: 'Enterprise',
};

/** User-facing Arabic message shown when a locked module is opened. */
export function featureLockedMessageAr(feature: string): string {
  const label = isFeatureKey(feature) ? FEATURE_LABELS_AR[feature] : feature;
  const minPlan = isFeatureKey(feature) ? FEATURE_MIN_PLAN[feature] : undefined;
  return minPlan
    ? `وحدة «${label}» متاحة بدءاً من الباقة ${minPlan === 'Pro' ? 'الاحترافية (Pro)' : 'المؤسسية (Enterprise)'}. يرجى ترقية الباقة لتفعيلها.`
    : `وحدة «${label}» غير مفعّلة في اشتراكك الحالي. تواصل مع إدارة المنصة لتفعيلها.`;
}
