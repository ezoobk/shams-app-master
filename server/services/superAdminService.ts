import { isValidUuid, txQuery } from '../db/tenantContext';
import { BillingServiceError, getBillingCycleDays, toIsoOrNull, type BillingCycleType } from './billingService';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';
import { normalizeCustomPrices, type CustomPrices } from '../../src/config/planPricing';
import { applyFeatureOverrides, normalizeFeatureOverrides, type FeatureOverrides } from '../../src/config/featureMap';
import type { IndustryKey } from '../../src/config/industryProfiles';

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
  /** Activity chosen at registration (null for companies older than activities). Decides ACTIVITY_FEATURES. */
  industry: string | null;
  /** Phone given at registration; null for companies registered before it was required. */
  contactPhone: string | null;
  /** Super-admin per-tenant add/remove adjustments on top of the plan. */
  featureOverrides: FeatureOverrides;
  /** Effective entitlements (plan + overrides). */
  features: string[];
  /** Company price per cycle set by the platform owner; empty = plan prices. */
  customPrices: CustomPrices;
  customPriceNote: string;
  setupFeePaid: boolean;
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
  industry: string | null;
  contact_phone: string | null;
  feature_overrides: unknown;
  custom_prices: unknown;
  custom_price_note: string | null;
  setup_fee_paid_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

function mapTenantRow(r: TenantSummaryDbRow): AdminTenantSummary {
  const effectiveMax = r.plan_name_ar === null ? r.tenant_max_users : r.plan_max_users;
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
    contactPhone: r.contact_phone,
    industry: r.industry,
    featureOverrides: normalizeFeatureOverrides(r.feature_overrides),
    features: applyFeatureOverrides(planFeatures, r.feature_overrides, r.industry),
    customPrices: normalizeCustomPrices(r.custom_prices),
    customPriceNote: r.custom_price_note ?? '',
    setupFeePaid: r.setup_fee_paid_at !== null && r.setup_fee_paid_at !== undefined,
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
         t.settings->>'industry' AS industry,
         t.settings->>'contactPhone' AS contact_phone,
         COALESCE(s.feature_overrides, '{}'::jsonb) AS feature_overrides,
         COALESCE(s.custom_prices, '{}'::jsonb) AS custom_prices,
         COALESCE(s.custom_price_note, '') AS custom_price_note,
         s.setup_fee_paid_at,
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
     LIMIT 1000`,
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
  planCode: string;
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
 * Sets a tenant's per-module overrides (sell or withhold single modules regardless of plan) and its activity.
 * Overrides survive plan changes. Creates the subscription row from the tenant record when missing.
 */
export async function updateTenantFeatureOverridesInTx(opts: {
  tenantId: string;
  actorUserId: string;
  actorUsername: string;
  overrides: unknown;
  /** Left out: the activity stays as it is. */
  industry?: IndustryKey;
  reason?: string;
}): Promise<AdminTenantSummary> {
  if (!isValidUuid(opts.tenantId)) {
    throw new BillingServiceError(400, 'INVALID_TENANT_ID', 'معرّف الشركة غير صالح.');
  }
  const targetId = opts.tenantId.trim().toLowerCase();
  const lockedRes = await txQuery<{ id: string; slug: string; industry: string | null }>(
    "SELECT id, slug, settings->>'industry' AS industry FROM public.tenants WHERE id = $1 FOR UPDATE",
    [targetId]
  );
  const tenant = lockedRes.rows[0];
  if (!tenant) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'لم يتم العثور على الشركة المطلوبة.');
  }
  const industryChanged = opts.industry !== undefined && opts.industry !== tenant.industry;
  if (industryChanged) {
    await txQuery(
      `UPDATE public.tenants
       SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('industry', $2::text), updated_at = NOW()
       WHERE id = $1`,
      [targetId, opts.industry]
    );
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
    details: {
      tenantSlug: tenant.slug,
      previous,
      next,
      ...(industryChanged ? { industry: { from: tenant.industry, to: opts.industry } } : {}),
    },
  });

  return getTenantSummaryByIdInTx(targetId);
}

export interface AdminPlatformUserView {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatusValue;
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'user';
  jobTitle: string;
  isActive: boolean;
  isOwner: boolean;
  twoFactorEnabled: boolean;
  /** Pages the user can open (admins: every page). */
  pagesCount: number;
  createdAt: string;
}

interface PlatformUserDbRow {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  tenant_status: string;
  id: string;
  username: string;
  display_name: string;
  role: string;
  job_title: string | null;
  is_active: boolean;
  is_owner: boolean;
  two_factor_enabled: boolean;
  pages_count: number;
  created_at: string | Date;
}

/** Shortest search the users directory accepts, so an open page never lists everyone. */
export const PLATFORM_USERS_MIN_SEARCH = 2;

/**
 * Company users (platform owners excluded) for the super admin's directory: only those of one company, or
 * those matching a search of at least two letters. With neither, nothing is returned.
 * No password hashes, secrets or permissions detail leave the database.
 */
export async function listAllPlatformUsersInTx(
  opts: { search?: string; tenantId?: string; userId?: string } = {}
): Promise<AdminPlatformUserView[]> {
  const params: unknown[] = [];
  let where = "WHERE u.role <> 'super_admin' AND u.tenant_id IS NOT NULL";
  const cleanSearch = opts.search?.trim() ?? '';
  const tenantId = opts.tenantId && isValidUuid(opts.tenantId) ? opts.tenantId.trim().toLowerCase() : '';
  if (!tenantId && cleanSearch.length < PLATFORM_USERS_MIN_SEARCH) return [];
  if (tenantId) {
    params.push(tenantId);
    where += ` AND u.tenant_id = $${params.length}`;
  }
  if (opts.userId) {
    params.push(opts.userId);
    where += ` AND u.id = $${params.length}`;
  }
  if (cleanSearch.length >= PLATFORM_USERS_MIN_SEARCH) {
    params.push(`%${cleanSearch.toLowerCase()}%`);
    const n = params.length;
    where += ` AND (LOWER(u.username) LIKE $${n} OR LOWER(u.display_name) LIKE $${n} OR LOWER(COALESCE(u.job_title, '')) LIKE $${n} OR LOWER(t.name) LIKE $${n} OR LOWER(t.slug) LIKE $${n})`;
  }
  const res = await txQuery<PlatformUserDbRow>(
    `SELECT u.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug, t.status AS tenant_status,
            u.id, u.username, u.display_name, u.role, u.job_title, u.is_active, u.is_owner,
            COALESCE(f.is_enabled, FALSE) AS two_factor_enabled,
            (SELECT COUNT(*)::int FROM jsonb_each(CASE WHEN jsonb_typeof(u.permissions) = 'object' THEN u.permissions ELSE '{}'::jsonb END) e
              WHERE jsonb_typeof(e.value) = 'array' AND jsonb_array_length(e.value) > 0) AS pages_count,
            u.created_at
     FROM public.users u
     JOIN public.tenants t ON t.id = u.tenant_id
     LEFT JOIN public.user_totp_factors f ON f.tenant_id = u.tenant_id AND f.user_id = u.id
     ${where}
     ORDER BY t.name, u.is_owner DESC, (u.role = 'admin') DESC, u.display_name
     LIMIT 500`,
    params
  );
  return res.rows.map((r) => ({
    tenantId: r.tenant_id,
    tenantName: r.tenant_name,
    tenantSlug: r.tenant_slug,
    tenantStatus: r.tenant_status as TenantStatusValue,
    id: r.id,
    username: r.username,
    displayName: r.display_name || r.username,
    role: r.role === 'admin' ? 'admin' : 'user',
    jobTitle: r.job_title || '',
    isActive: Boolean(r.is_active),
    isOwner: Boolean(r.is_owner),
    twoFactorEnabled: Boolean(r.two_factor_enabled),
    pagesCount: Number(r.pages_count) || 0,
    createdAt: toIsoOrNull(r.created_at) ?? '',
  }));
}

/**
 * Suspends or re-activates one company user. Suspending also cuts off the user's open sessions
 * (`sessions_revoked_at`); the company owner and its last active admin cannot be suspended, and
 * re-activating respects the plan's user seats. Every change is written to the platform audit log.
 */
export async function setPlatformUserActiveInTx(opts: {
  tenantId: string;
  userId: string;
  active: boolean;
  reason?: string;
  actorUserId: string;
  actorUsername: string;
}): Promise<AdminPlatformUserView> {
  if (!isValidUuid(opts.tenantId) || !opts.userId.trim()) {
    throw new BillingServiceError(400, 'INVALID_USER_ID', 'معرّف المستخدم غير صالح.');
  }
  const tenantId = opts.tenantId.trim().toLowerCase();
  const userId = opts.userId.trim();
  const reason = opts.reason?.trim() || '';
  if (!opts.active && reason.length < 3) {
    throw new BillingServiceError(400, 'SUSPEND_REASON_REQUIRED', 'اكتب سبب الإيقاف (3 أحرف على الأقل).');
  }

  const found = await txQuery<{ username: string; display_name: string; role: string; is_active: boolean; is_owner: boolean }>(
    `SELECT username, display_name, role, is_active, is_owner FROM public.users
     WHERE tenant_id = $1 AND id = $2 AND role <> 'super_admin' FOR UPDATE`,
    [tenantId, userId]
  );
  const user = found.rows[0];
  if (!user) throw new BillingServiceError(404, 'USER_NOT_FOUND', 'لم يتم العثور على المستخدم.');

  if (user.is_active !== opts.active) {
    if (!opts.active) {
      if (user.is_owner) {
        throw new BillingServiceError(
          409,
          'OWNER_CANNOT_BE_SUSPENDED',
          'لا يمكن إيقاف مالك الشركة. لإيقاف الشركة كلها استعمل «تجميد» في إدارة الشركات.'
        );
      }
      if (user.role === 'admin') {
        const others = await txQuery<{ n: number }>(
          `SELECT COUNT(*)::int AS n FROM public.users
           WHERE tenant_id = $1 AND id <> $2 AND role = 'admin' AND is_active = TRUE`,
          [tenantId, userId]
        );
        if ((others.rows[0]?.n ?? 0) === 0) {
          throw new BillingServiceError(409, 'LAST_ACTIVE_ADMIN', 'لا يمكن إيقاف آخر مدير نشط في الشركة.');
        }
      }
    } else {
      const summary = await getTenantSummaryByIdInTx(tenantId);
      if (summary.maxUsers !== null && summary.activeUsersCount >= summary.maxUsers) {
        throw new BillingServiceError(
          409,
          'SEAT_LIMIT_REACHED',
          `باقة الشركة تسمح بـ ${summary.maxUsers} مستخدمين نشطين وكلها مستعملة. أوقف مستخدماً آخر أو رقِّ الباقة.`
        );
      }
    }

    await txQuery(
      `UPDATE public.users
       SET is_active = $3,
           sessions_revoked_at = CASE WHEN $3 THEN sessions_revoked_at ELSE NOW() END,
           updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2`,
      [tenantId, userId, opts.active]
    );
    await recordSuperAdminAuditInTx({
      actorUserId: opts.actorUserId,
      actorUsername: opts.actorUsername,
      actionType: opts.active ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
      targetTenantId: tenantId,
      targetEntityId: userId,
      reason: reason || (opts.active ? 'إعادة تفعيل المستخدم' : ''),
      details: { username: user.username, displayName: user.display_name, role: user.role },
    });
  }

  const row = (await listAllPlatformUsersInTx({ tenantId, userId }))[0];
  if (!row) throw new BillingServiceError(404, 'USER_NOT_FOUND', 'لم يتم العثور على المستخدم.');
  return row;
}
