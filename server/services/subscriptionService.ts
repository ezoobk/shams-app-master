import { getPool } from '../db/pool';
import {
  getActiveTxClient,
  isValidUuid,
  runInTenantTransaction,
  txQuery,
} from '../db/tenantContext';

export interface PlanCatalogItem {
  code: string;
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceYearly: number;
  currency: string;
  maxUsers: number | null;
  features: string[];
  sortOrder: number;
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
  features: string[];
  isReadOnly: boolean;
  readOnlyReason: 'trial_expired' | 'past_due' | 'suspended' | 'cancelled' | null;
}

interface PlanDbRow {
  code: string;
  name_ar: string;
  name_en: string;
  price_monthly: string | number;
  price_quarterly: string | number;
  price_yearly: string | number;
  currency: string;
  max_users: number | null;
  features: unknown;
  sort_order: number;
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
  features: unknown;
}

function toIsoStringOrNull(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  return String(val);
}

function parseFeaturesList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

function evaluateReadOnlyState(
  status: string,
  trialEndsAt: string | null
): { isReadOnly: boolean; readOnlyReason: TenantSubscriptionStatus['readOnlyReason'] } {
  if (status === 'past_due' || status === 'suspended' || status === 'cancelled') {
    return { isReadOnly: true, readOnlyReason: status };
  }
  if (status === 'trial') {
    const endMs = trialEndsAt ? new Date(trialEndsAt).getTime() : NaN;
    if (!Number.isFinite(endMs) || endMs <= Date.now()) {
      return { isReadOnly: true, readOnlyReason: 'trial_expired' };
    }
  }
  return { isReadOnly: false, readOnlyReason: null };
}

/**
 * Returns the public catalog of active subscription plans (`plans` is read-only for `shams_app`).
 */
export async function getPublicPlans(): Promise<PlanCatalogItem[]> {
  const pool = getPool();
  const res = await pool.query<PlanDbRow>(
    `SELECT code, name_ar, name_en, price_monthly, price_quarterly, price_yearly,
            currency, max_users, features, sort_order
     FROM public.plans
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, code ASC`
  );
  return res.rows.map((row) => ({
    code: row.code,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    priceMonthly: Number(row.price_monthly) || 0,
    priceQuarterly: Number(row.price_quarterly) || 0,
    priceYearly: Number(row.price_yearly) || 0,
    currency: row.currency || 'د.ل',
    maxUsers: row.max_users === null ? null : Number(row.max_users),
    features: parseFeaturesList(row.features),
    sortOrder: Number(row.sort_order) || 0,
  }));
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
            p.name_ar, p.name_en, p.max_users, p.features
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
              p.name_ar, p.name_en, p.max_users, p.features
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
    'SELECT COUNT(*)::int AS cnt FROM public.users WHERE is_active = TRUE'
  );
  const activeUsersCount = activeUsersRes.rows[0]?.cnt ?? 0;
  const maxUsers = row.max_users === null ? null : Number(row.max_users);
  const remainingSeats = maxUsers === null ? null : Math.max(0, maxUsers - activeUsersCount);
  const trialEndsAt = toIsoStringOrNull(row.trial_ends_at);
  const readOnly = evaluateReadOnlyState(row.status, trialEndsAt);

  return {
    tenantId: row.tenant_id,
    planCode: row.plan_code,
    planNameAr: row.name_ar,
    planNameEn: row.name_en,
    status: row.status,
    billingCycle: row.billing_cycle,
    trialEndsAt,
    currentPeriodStart: toIsoStringOrNull(row.current_period_start),
    currentPeriodEnd: toIsoStringOrNull(row.current_period_end),
    maxUsers,
    activeUsersCount,
    remainingSeats,
    features: parseFeaturesList(row.features),
    isReadOnly: readOnly.isReadOnly,
    readOnlyReason: readOnly.readOnlyReason,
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
