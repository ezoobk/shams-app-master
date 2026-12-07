import { isValidUuid, txQuery } from '../db/tenantContext';
import { BillingServiceError, getBillingCycleDays, toIsoOrNull, type BillingCycleType } from './billingService';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';
import { applyFeatureOverrides, normalizeFeatureOverrides, type FeatureOverrides } from '../../src/config/featureMap';

export type TenantStatusValue = 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';

export interface AdminTenantSummary {
  id: string;
  name: string;
  slug: string;
  planCode: string;
  planNameAr: string;
  status: TenantStatusValue;
  billingCycle: string;
  maxUsers: number | null;
  activeUsersCount: number;
  agentsCount: number;
  connectedAgentsCount: number;
  pendingReceiptsCount: number;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** Plan features before overrides. */
  planFeatures: string[];
  /** Super-admin per-tenant add/remove adjustments on top of the plan. */
  featureOverrides: FeatureOverrides;
  /** Effective entitlements (plan + overrides). */
  features: string[];
  createdAt: string;
  updatedAt: string;
}

interface TenantSummaryDbRow {
  id: string;
  name: string;
  slug: string;
  plan_code: string;
  plan_name_ar: string | null;
  status: string;
  billing_cycle: string | null;
  plan_max_users: number | null;
  tenant_max_users: number;
  active_users_count: number;
  agents_count: number;
  connected_agents_count: number;
  pending_receipts_count: number;
  trial_ends_at: string | Date | null;
  current_period_start: string | Date | null;
  current_period_end: string | Date | null;
  plan_features: unknown;
  feature_overrides: unknown;
  created_at: string | Date;
  updated_at: string | Date;
}

function mapTenantRow(r: TenantSummaryDbRow): AdminTenantSummary {
  const effectiveMax = r.plan_code === 'enterprise' ? null : (r.plan_max_users ?? r.tenant_max_users);
  const planFeatures = Array.isArray(r.plan_features) ? r.plan_features.map(String) : [];
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    planCode: r.plan_code,
    planNameAr: r.plan_name_ar || r.plan_code,
    status: r.status as TenantStatusValue,
    billingCycle: r.billing_cycle || 'monthly',
    maxUsers: effectiveMax === null ? null : Number(effectiveMax),
    activeUsersCount: Number(r.active_users_count) || 0,
    agentsCount: Number(r.agents_count) || 0,
    connectedAgentsCount: Number(r.connected_agents_count) || 0,
    pendingReceiptsCount: Number(r.pending_receipts_count) || 0,
    trialEndsAt: toIsoOrNull(r.trial_ends_at),
    currentPeriodStart: toIsoOrNull(r.current_period_start),
    currentPeriodEnd: toIsoOrNull(r.current_period_end),
    planFeatures,
    featureOverrides: normalizeFeatureOverrides(r.feature_overrides),
    features: applyFeatureOverrides(planFeatures, r.feature_overrides),
    createdAt: toIsoOrNull(r.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(r.updated_at) ?? new Date().toISOString(),
  };
}

const TENANT_SELECT_SQL = `
  SELECT t.id, t.name, t.slug,
         COALESCE(s.plan_code, t.plan) AS plan_code,
         p.name_ar AS plan_name_ar,
         t.status,
         COALESCE(s.billing_cycle, 'monthly') AS billing_cycle,
         p.max_users AS plan_max_users,
         t.max_users AS tenant_max_users,
         (SELECT COUNT(*)::int FROM public.users u WHERE u.tenant_id = t.id AND u.is_active = TRUE AND u.role <> 'super_admin') AS active_users_count,
         (SELECT COUNT(*)::int FROM public.agent_devices d WHERE d.tenant_id = t.id AND d.status = 'active') AS agents_count,
         (SELECT COUNT(*)::int FROM public.agent_devices d WHERE d.tenant_id = t.id AND d.status = 'active' AND d.last_heartbeat_at > NOW() - INTERVAL '10 minutes') AS connected_agents_count,
         (SELECT COUNT(*)::int FROM public.payment_receipts r WHERE r.tenant_id = t.id AND r.status = 'pending_review') AS pending_receipts_count,
         COALESCE(s.trial_ends_at, t.trial_ends_at) AS trial_ends_at,
         s.current_period_start,
         s.current_period_end,
         p.features AS plan_features,
         COALESCE(s.feature_overrides, '{}'::jsonb) AS feature_overrides,
         t.created_at,
         t.updated_at
  FROM public.tenants t
  LEFT JOIN public.subscriptions s ON s.tenant_id = t.id
  LEFT JOIN public.plans p ON p.code = COALESCE(s.plan_code, t.plan)
`;

export async function listAllTenantsInTx(opts: {
  status?: string;
  search?: string;
} = {}): Promise<AdminTenantSummary[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const cleanStatus = opts.status && opts.status !== 'all' ? opts.status.trim() : '';
  if (cleanStatus) {
    params.push(cleanStatus);
    conditions.push(`t.status = $${params.length}`);
  }

  const cleanSearch = opts.search?.trim();
  if (cleanSearch) {
    params.push(`%${cleanSearch.toLowerCase()}%`);
    conditions.push(`(LOWER(t.name) LIKE $${params.length} OR LOWER(t.slug) LIKE $${params.length})`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await txQuery<TenantSummaryDbRow>(
    `${TENANT_SELECT_SQL}
     ${whereSql}
     ORDER BY (t.slug = 'shams') DESC, t.created_at DESC
     LIMIT 200`,
    params
  );
  return res.rows.map(mapTenantRow);
}

async function getTenantSummaryByIdInTx(tenantId: string): Promise<AdminTenantSummary> {
  const res = await txQuery<TenantSummaryDbRow>(`${TENANT_SELECT_SQL} WHERE t.id = $1 LIMIT 1`, [tenantId]);
  if (!res.rows[0]) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'لم يتم العثور على الشركة المطلوبة.');
  }
  return mapTenantRow(res.rows[0]);
}

const RESTRICTIVE_STATUSES = new Set<TenantStatusValue>(['suspended', 'cancelled', 'past_due']);

export async function updateTenantStatusInTx(opts: {
  tenantId: string;
  actorTenantId: string | null;
  actorUserId: string;
  actorUsername: string;
  status: TenantStatusValue;
  reason?: string;
}): Promise<AdminTenantSummary> {
  if (!isValidUuid(opts.tenantId)) {
    throw new BillingServiceError(400, 'INVALID_TENANT_ID', 'معرّف الشركة غير صالح.');
  }

  const targetId = opts.tenantId.trim().toLowerCase();
  const cleanReason = opts.reason?.trim() || '';

  if (RESTRICTIVE_STATUSES.has(opts.status)) {
    if (opts.actorTenantId && targetId === opts.actorTenantId.toLowerCase()) {
      throw new BillingServiceError(
        409,
        'SELF_TENANT_SUSPEND_FORBIDDEN',
        'غير مسموح: لا يمكن تجميد أو إيقاف الشركة التابع لها حساب مدير المنصة الحالي.'
      );
    }
    if (cleanReason.length < 3) {
      throw new BillingServiceError(
        400,
        'STATUS_REASON_REQUIRED',
        'يرجى كتابة سبب واضح (3 أحرف على الأقل) عند تجميد أو تعليق الشركة.'
      );
    }
  }

  const lockedRes = await txQuery<{ id: string; slug: string; status: string }>(
    'SELECT id, slug, status FROM public.tenants WHERE id = $1 FOR UPDATE',
    [targetId]
  );
  const existing = lockedRes.rows[0];
  if (!existing) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'لم يتم العثور على الشركة المطلوبة.');
  }

  await txQuery('UPDATE public.tenants SET status = $2, updated_at = NOW() WHERE id = $1', [
    targetId,
    opts.status,
  ]);
  await txQuery('UPDATE public.subscriptions SET status = $2, updated_at = NOW() WHERE tenant_id = $1', [
    targetId,
    opts.status,
  ]);

  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'TENANT_STATUS_CHANGED',
    targetTenantId: targetId,
    targetEntityId: targetId,
    reason: cleanReason || `تغيير الحالة إلى ${opts.status}`,
    details: {
      tenantSlug: existing.slug,
      previousStatus: existing.status,
      nextStatus: opts.status,
    },
  });

  return getTenantSummaryByIdInTx(targetId);
}

export async function updateTenantPlanInTx(opts: {
  tenantId: string;
  actorUserId: string;
  actorUsername: string;
  planCode: 'starter' | 'pro' | 'enterprise';
  billingCycle: BillingCycleType;
  durationDays?: number | null;
  reason?: string;
}): Promise<AdminTenantSummary> {
  if (!isValidUuid(opts.tenantId)) {
    throw new BillingServiceError(400, 'INVALID_TENANT_ID', 'معرّف الشركة غير صالح.');
  }
  const targetId = opts.tenantId.trim().toLowerCase();

  const lockedRes = await txQuery<{ id: string; slug: string; plan: string }>(
    'SELECT id, slug, plan FROM public.tenants WHERE id = $1 FOR UPDATE',
    [targetId]
  );
  const tenant = lockedRes.rows[0];
  if (!tenant) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'لم يتم العثور على الشركة المطلوبة.');
  }

  const planRes = await txQuery<{ code: string; max_users: number | null }>(
    'SELECT code, max_users FROM public.plans WHERE code = $1 AND is_active = TRUE LIMIT 1',
    [opts.planCode]
  );
  const plan = planRes.rows[0];
  if (!plan) {
    throw new BillingServiceError(400, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير متوفرة في الدليل.');
  }

  const activeUsersRes = await txQuery<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM public.users WHERE tenant_id = $1 AND is_active = TRUE AND role <> 'super_admin'",
    [targetId]
  );
  const activeUsers = activeUsersRes.rows[0]?.cnt ?? 0;
  if (plan.max_users !== null && activeUsers > plan.max_users) {
    throw new BillingServiceError(
      409,
      'PLAN_USER_SEAT_CONFLICT',
      `لا يمكن تحويل الباقة لأن عدد المستخدمين النشطين (${activeUsers}) يتجاوز حد المقاعد (${plan.max_users}).`
    );
  }

  const openEnded = opts.durationDays === null;
  const effectiveDays =
    openEnded
      ? null
      : Math.max(1, Math.min(opts.durationDays ?? getBillingCycleDays(opts.billingCycle), 3650));

  const endExprSql = openEnded ? 'NULL' : 'NOW() + make_interval(days => $4)';
  const subParams: unknown[] = openEnded
    ? [targetId, plan.code, opts.billingCycle]
    : [targetId, plan.code, opts.billingCycle, effectiveDays];

  await txQuery(
    `INSERT INTO public.subscriptions (
       tenant_id, plan_code, status, billing_cycle, current_period_start, current_period_end, auto_renew, updated_at
     )
     VALUES ($1, $2, 'active', $3, NOW(), ${endExprSql}, FALSE, NOW())
     ON CONFLICT (tenant_id) DO UPDATE SET
       plan_code = EXCLUDED.plan_code,
       status = 'active',
       billing_cycle = EXCLUDED.billing_cycle,
       current_period_start = NOW(),
       current_period_end = EXCLUDED.current_period_end,
       updated_at = NOW()`,
    subParams
  );

  await txQuery(
    `UPDATE public.tenants
     SET plan = $2, status = 'active', max_users = COALESCE($3, 1000), updated_at = NOW()
     WHERE id = $1`,
    [targetId, plan.code, plan.max_users]
  );

  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'TENANT_PLAN_CHANGED',
    targetTenantId: targetId,
    targetEntityId: targetId,
    reason: opts.reason?.trim() || `تغيير يدوي للباقة إلى ${plan.code}`,
    details: {
      tenantSlug: tenant.slug,
      previousPlan: tenant.plan,
      nextPlan: plan.code,
      billingCycle: opts.billingCycle,
      durationDays: effectiveDays,
      openEnded,
    },
  });

  return getTenantSummaryByIdInTx(targetId);
}

/**
 * Sets a tenant's per-module overrides (sell or withhold single modules regardless of plan).
 * Overrides survive plan changes. Creates the subscription row from the tenant record when missing.
 */
export async function updateTenantFeatureOverridesInTx(opts: {
  tenantId: string;
  actorUserId: string;
  actorUsername: string;
  overrides: unknown;
  reason?: string;
}): Promise<AdminTenantSummary> {
  if (!isValidUuid(opts.tenantId)) {
    throw new BillingServiceError(400, 'INVALID_TENANT_ID', 'معرّف الشركة غير صالح.');
  }
  const targetId = opts.tenantId.trim().toLowerCase();
  const lockedRes = await txQuery<{ id: string; slug: string }>(
    'SELECT id, slug FROM public.tenants WHERE id = $1 FOR UPDATE',
    [targetId]
  );
  const tenant = lockedRes.rows[0];
  if (!tenant) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'لم يتم العثور على الشركة المطلوبة.');
  }

  const previousRes = await txQuery<{ feature_overrides: unknown }>(
    'SELECT feature_overrides FROM public.subscriptions WHERE tenant_id = $1 LIMIT 1',
    [targetId]
  );
  const previous = normalizeFeatureOverrides(previousRes.rows[0]?.feature_overrides);
  const next = normalizeFeatureOverrides(opts.overrides);

  await txQuery(
    `INSERT INTO public.subscriptions (
       tenant_id, plan_code, status, billing_cycle, trial_ends_at, current_period_start, current_period_end, feature_overrides
     )
     SELECT t.id, COALESCE(NULLIF(t.plan, ''), 'starter'), t.status, 'monthly', t.trial_ends_at, t.created_at, t.trial_ends_at, $2::jsonb
     FROM public.tenants t
     WHERE t.id = $1
     ON CONFLICT (tenant_id) DO UPDATE SET
       feature_overrides = EXCLUDED.feature_overrides,
       updated_at = NOW()`,
    [targetId, JSON.stringify(next)]
  );

  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'TENANT_FEATURES_CHANGED',
    targetTenantId: targetId,
    targetEntityId: targetId,
    reason: opts.reason?.trim() || 'تعديل الوحدات المفعّلة للشركة',
    details: { tenantSlug: tenant.slug, previous, next },
  });

  return getTenantSummaryByIdInTx(targetId);
}
