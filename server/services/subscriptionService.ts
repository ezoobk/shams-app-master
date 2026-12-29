import { getPool } from '../db/pool';
import {
  getActiveTxClient,
  isValidUuid,
  runInTenantTransaction,
  txQuery,
} from '../db/tenantContext';
import { applyFeatureOverrides } from '../../src/config/featureMap';
import { planBillingCycles, normalizeCustomPrices, type CustomPrices } from '../../src/config/planPricing';
import type { BillingCycle } from '../../src/config/billingCycles';

export interface PlanCatalogItem {
  code: string;
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceSemiannual: number;
  priceYearly: number;
  currency: string;
  maxUsers: number | null;
  maxDevices: number | null;
  maxEmployees: number | null;
  maxStorageMb: number | null;
  features: string[];
  sortOrder: number;
  descriptionAr: string;
  badgeAr: string;
  /** Shown on the landing and subscription pages. */
  isPublic: boolean;
  /** False once archived: no new purchases, current subscribers keep it. */
  isActive: boolean;
  billingCycles: BillingCycle[];
  setupFee: number;
  setupFeeWaivedCycles: BillingCycle[];
}

export interface TenantSubscriptionStatus {
  tenantId: string;
  planCode: string;
  planNameAr: string;
  planNameEn: string;
  status: string;
  billingCycle: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  maxUsers: number | null;
  activeUsersCount: number;
  remainingSeats: number | null;
  /** Plan resource quotas (`null` = unlimited). */
  maxDevices: number | null;
  maxEmployees: number | null;
  maxStorageMb: number | null;
  /** Current consumption; only filled by `GET /api/subscription/status`. */
  usage?: TenantResourceUsage;
  /** The company's own plan, also when it is archived or hidden from the public list (for renewing). */
  currentPlan?: PlanCatalogItem | null;
  features: string[];
  /** Prices set for this company by the platform owner (per cycle); empty = plan prices. */
  customPrices: CustomPrices;
  customPriceNote: string;
  /** False until the first paid receipt that carried the plan's setup fee (or a waiver). */
  setupFeePaid: boolean;
  isReadOnly: boolean;
  readOnlyReason: 'trial_expired' | 'subscription_expired' | 'past_due' | 'suspended' | 'cancelled' | null;
  daysRemaining: number | null;
  expiryAlertLevel: 'none' | 'expiring_soon' | 'expired';
  expiryAlertMessage: string | null;
}

export interface PlanDbRow {
  code: string;
  name_ar: string;
  name_en: string;
  price_monthly: string | number;
  price_quarterly: string | number;
  price_semiannual: string | number;
  price_yearly: string | number;
  currency: string;
  max_users: number | null;
  max_devices: number | null;
  max_employees: number | null;
  max_storage_mb: number | null;
  features: unknown;
  sort_order: number;
  description_ar: string | null;
  badge_ar: string | null;
  is_public: boolean | null;
  is_active: boolean | null;
  billing_cycles: unknown;
  setup_fee: string | number | null;
  setup_fee_waived_cycles: unknown;
}

interface SubJoinRow {
  tenant_id: string;
  plan_code: string;
  status: string;
  billing_cycle: string;
  trial_ends_at: string | Date | null;
  current_period_start: string | Date | null;
  current_period_end: string | Date | null;
  name_ar: string;
  name_en: string;
  max_users: number | null;
  max_devices: number | null;
  max_employees: number | null;
  max_storage_mb: number | null;
  features: unknown;
  feature_overrides: unknown;
  industry: string | null;
  custom_prices: unknown;
  custom_price_note: string | null;
  setup_fee_paid_at: string | Date | null;
}

function toIsoStringOrNull(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  return String(val);
}

function nullableInt(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export interface TenantResourceUsage {
  activeDevicesCount: number;
  activeEmployeesCount: number;
  storageBytesUsed: number;
  storedFilesCount: number;
}

/** Current resource consumption for quota meters (devices, active employees, uploaded bytes). */
export async function fetchTenantResourceUsageInTx(tenantId: string): Promise<TenantResourceUsage> {
  const res = await txQuery<{ devices: number; employees: number; bytes: string | null; files: number | null }>(
    `SELECT
       (SELECT COUNT(*)::int FROM public.fingerprint_devices d WHERE d.tenant_id = $1) AS devices,
       (SELECT COUNT(*)::int FROM public.hr_employees e WHERE e.tenant_id = $1 AND e.is_active = TRUE) AS employees,
       (SELECT u.bytes_used::text FROM public.tenant_storage_usage u WHERE u.tenant_id = $1) AS bytes,
       (SELECT u.files_count FROM public.tenant_storage_usage u WHERE u.tenant_id = $1) AS files`,
    [tenantId]
  );
  const row = res.rows[0];
  return {
    activeDevicesCount: Number(row?.devices) || 0,
    activeEmployeesCount: Number(row?.employees) || 0,
    storageBytesUsed: Number(row?.bytes) || 0,
    storedFilesCount: Number(row?.files) || 0,
  };
}

function parseFeaturesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface SubscriptionHealthResult {
  isReadOnly: boolean;
  readOnlyReason: TenantSubscriptionStatus['readOnlyReason'];
  daysRemaining: number | null;
  expiryAlertLevel: TenantSubscriptionStatus['expiryAlertLevel'];
  expiryAlertMessage: string | null;
}

function evaluateSubscriptionHealth(
  status: string,
  trialEndsAt: string | null,
  currentPeriodEnd: string | null
): SubscriptionHealthResult {
  const nowMs = Date.now();

  if (status === 'past_due' || status === 'suspended' || status === 'cancelled') {
    return {
      isReadOnly: true,
      readOnlyReason: status,
      daysRemaining: 0,
      expiryAlertLevel: 'expired',
      expiryAlertMessage: 'انتهت صلاحية الاشتراك والحساب في وضع القراءة فقط. يرجى التجديد أو الترقية.',
    };
  }

  if (status === 'trial') {
    const endMs = trialEndsAt ? new Date(trialEndsAt).getTime() : NaN;
    if (!Number.isFinite(endMs) || endMs <= nowMs) {
      return {
        isReadOnly: true,
        readOnlyReason: 'trial_expired',
        daysRemaining: 0,
        expiryAlertLevel: 'expired',
        expiryAlertMessage: 'انتهت الفترة التجريبية. الحساب في وضع القراءة فقط حتى تفعيل الباقة.',
      };
    }
    const daysRemaining = Math.max(0, Math.ceil((endMs - nowMs) / MS_PER_DAY));
    const isSoon = daysRemaining <= 3;
    return {
      isReadOnly: false,
      readOnlyReason: null,
      daysRemaining,
      expiryAlertLevel: isSoon ? 'expiring_soon' : 'none',
      expiryAlertMessage: isSoon
        ? daysRemaining === 0
          ? 'تنبيه: تنتهي الفترة التجريبية اليوم — يرجى الترقية لتجنب وضع القراءة فقط.'
          : `تنبيه: متبقي ${daysRemaining} أيام على انتهاء الفترة التجريبية.`
        : null,
    };
  }

  // status === 'active'
  if (!currentPeriodEnd) {
    return {
      isReadOnly: false,
      readOnlyReason: null,
      daysRemaining: null,
      expiryAlertLevel: 'none',
      expiryAlertMessage: null,
    };
  }

  const periodEndMs = new Date(currentPeriodEnd).getTime();
  if (!Number.isFinite(periodEndMs)) {
    return {
      isReadOnly: false,
      readOnlyReason: null,
      daysRemaining: null,
      expiryAlertLevel: 'none',
      expiryAlertMessage: null,
    };
  }

  if (periodEndMs <= nowMs) {
    return {
      isReadOnly: true,
      readOnlyReason: 'subscription_expired',
      daysRemaining: 0,
      expiryAlertLevel: 'expired',
      expiryAlertMessage: 'انتهت صلاحية الاشتراك المدفوع. الحساب في وضع القراءة فقط حتى التجديد.',
    };
  }

  const daysRemaining = Math.max(0, Math.ceil((periodEndMs - nowMs) / MS_PER_DAY));
  const isSoon = daysRemaining <= 7;
  return {
    isReadOnly: false,
    readOnlyReason: null,
    daysRemaining,
    expiryAlertLevel: isSoon ? 'expiring_soon' : 'none',
    expiryAlertMessage: isSoon
      ? daysRemaining === 0
        ? 'تنبيه: ينتهي الاشتراك اليوم — يرجى التجديد لتجنب التوقف.'
        : `تنبيه: متبقي ${daysRemaining} أيام على انتهاء صلاحية اشتراكك الحالي.`
      : null,
  };
}

/** Catalog columns read into `PlanDbRow`. */
export const PLAN_COLUMNS_SQL =
  'code, name_ar, name_en, price_monthly, price_quarterly, price_semiannual, price_yearly, ' +
  'currency, max_users, max_devices, max_employees, max_storage_mb, features, sort_order, ' +
  'description_ar, badge_ar, is_public, is_active, billing_cycles, setup_fee, setup_fee_waived_cycles';

export function mapPlanRow(row: PlanDbRow): PlanCatalogItem {
  return {
    code: row.code,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    priceMonthly: Number(row.price_monthly) || 0,
    priceQuarterly: Number(row.price_quarterly) || 0,
    priceSemiannual: Number(row.price_semiannual) || 0,
    priceYearly: Number(row.price_yearly) || 0,
    currency: row.currency || 'د.ل',
    maxUsers: row.max_users === null ? null : Number(row.max_users),
    maxDevices: nullableInt(row.max_devices),
    maxEmployees: nullableInt(row.max_employees),
    maxStorageMb: nullableInt(row.max_storage_mb),
    features: parseFeaturesList(row.features),
    sortOrder: Number(row.sort_order) || 0,
    descriptionAr: row.description_ar ?? '',
    badgeAr: row.badge_ar ?? '',
    isPublic: row.is_public !== false,
    isActive: row.is_active !== false,
    billingCycles: planBillingCycles({ billingCycles: parseFeaturesList(row.billing_cycles) }),
    setupFee: Number(row.setup_fee) || 0,
    setupFeeWaivedCycles: planBillingCycles({ billingCycles: parseFeaturesList(row.setup_fee_waived_cycles) }).filter(
      (c) => parseFeaturesList(row.setup_fee_waived_cycles).includes(c)
    ),
  };
}

/**
 * Returns the public catalog of active subscription plans.
 */
export async function fetchPlanByCodeInTx(code: string): Promise<PlanCatalogItem | null> {
  const res = await txQuery<PlanDbRow>(`SELECT ${PLAN_COLUMNS_SQL} FROM public.plans WHERE code = $1 LIMIT 1`, [code]);
  return res.rows[0] ? mapPlanRow(res.rows[0]) : null;
}

export async function getPublicPlans(): Promise<PlanCatalogItem[]> {
  const pool = getPool();
  const res = await pool.query<PlanDbRow>(
    `SELECT ${PLAN_COLUMNS_SQL}
     FROM public.plans
     WHERE is_active = TRUE AND is_public = TRUE
     ORDER BY sort_order ASC, code ASC`
  );
  return res.rows.map(mapPlanRow);
}

/**
 * Loads the active tenant's subscription entitlement, feature flags, seat usage, and read-only status
 * inside the active RLS transaction (with fallback to `tenants` for ad-hoc test fixtures).
 */
export async function fetchTenantSubscriptionStatusInTx(
  tenantId: string
): Promise<TenantSubscriptionStatus | null> {
  if (!isValidUuid(tenantId)) return null;

  let row: SubJoinRow | undefined;
  const subRes = await txQuery<SubJoinRow>(
    `SELECT s.tenant_id, s.plan_code, s.status, s.billing_cycle,
            s.trial_ends_at, s.current_period_start, s.current_period_end,
            p.name_ar, p.name_en, p.max_users, p.max_devices, p.max_employees, p.max_storage_mb,
            (SELECT t.settings->>'industry' FROM public.tenants t WHERE t.id = s.tenant_id) AS industry,
            p.features, s.feature_overrides, s.custom_prices, s.custom_price_note, s.setup_fee_paid_at
     FROM public.subscriptions s
     JOIN public.plans p ON p.code = s.plan_code
     WHERE s.tenant_id = $1
     LIMIT 1`,
    [tenantId]
  );
  row = subRes.rows[0];

  if (!row) {
    const fallbackRes = await txQuery<SubJoinRow>(
      `SELECT t.id AS tenant_id, p.code AS plan_code, t.status,
              'monthly'::text AS billing_cycle, t.trial_ends_at,
              t.created_at AS current_period_start, t.trial_ends_at AS current_period_end,
              p.name_ar, p.name_en, p.max_users, p.max_devices, p.max_employees, p.max_storage_mb,
              p.features, '{}'::jsonb AS feature_overrides, t.settings->>'industry' AS industry, '{}'::jsonb AS custom_prices,
              ''::text AS custom_price_note, NULL::timestamptz AS setup_fee_paid_at
       FROM public.tenants t
       JOIN public.plans p ON p.code = COALESCE(NULLIF(t.plan, ''), 'starter')
       WHERE t.id = $1
       LIMIT 1`,
      [tenantId]
    );
    row = fallbackRes.rows[0];
  }

  if (!row) return null;

  const activeUsersRes = await txQuery<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM public.users WHERE tenant_id = $1 AND is_active = TRUE AND role <> 'super_admin'",
    [tenantId]
  );
  const activeUsersCount = activeUsersRes.rows[0]?.cnt ?? 0;
  const maxUsers = row.max_users === null ? null : Number(row.max_users);
  const remainingSeats = maxUsers === null ? null : Math.max(0, maxUsers - activeUsersCount);
  const trialEndsAt = toIsoStringOrNull(row.trial_ends_at);
  const currentPeriodStart = toIsoStringOrNull(row.current_period_start);
  const currentPeriodEnd = toIsoStringOrNull(row.current_period_end);
  const health = evaluateSubscriptionHealth(row.status, trialEndsAt, currentPeriodEnd);

  return {
    tenantId: row.tenant_id,
    planCode: row.plan_code,
    planNameAr: row.name_ar,
    planNameEn: row.name_en,
    status: row.status,
    billingCycle: row.billing_cycle,
    trialEndsAt,
    currentPeriodStart,
    currentPeriodEnd,
    maxUsers,
    activeUsersCount,
    remainingSeats,
    maxDevices: nullableInt(row.max_devices),
    maxEmployees: nullableInt(row.max_employees),
    maxStorageMb: nullableInt(row.max_storage_mb),
    // Effective entitlements: plan features adjusted by super-admin per-tenant add/remove overrides.
    features: applyFeatureOverrides(parseFeaturesList(row.features), row.feature_overrides, row.industry),
    customPrices: normalizeCustomPrices(row.custom_prices),
    customPriceNote: row.custom_price_note ?? '',
    setupFeePaid: row.setup_fee_paid_at !== null && row.setup_fee_paid_at !== undefined,
    isReadOnly: health.isReadOnly,
    readOnlyReason: health.readOnlyReason,
    daysRemaining: health.daysRemaining,
    expiryAlertLevel: health.expiryAlertLevel,
    expiryAlertMessage: health.expiryAlertMessage,
  };
}

/**
 * Resolves the tenant's subscription status safely whether a DB transaction is already open or not.
 */
export async function resolveTenantSubscriptionForContext(opts: {
  tenantId: string;
  userId: string;
  role: string;
  isSuperAdmin: boolean;
}): Promise<TenantSubscriptionStatus | null> {
  try {
    getActiveTxClient();
    return await fetchTenantSubscriptionStatusInTx(opts.tenantId);
  } catch {
    return runInTenantTransaction(
      async () => fetchTenantSubscriptionStatusInTx(opts.tenantId),
      { pool: getPool(), context: opts }
    );
  }
}
