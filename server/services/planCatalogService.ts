import { txQuery } from '../db/tenantContext';
import { isDeviceModuleOrphaned, mergePlanFeatures, type PlanUsage } from '../../src/config/planEditing';
import { BillingServiceError } from './billingService';
import { mapPlanRow, PLAN_COLUMNS_SQL, type PlanCatalogItem, type PlanDbRow } from './subscriptionService';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';
import { BILLING_CYCLES, priceForCycle, type BillingCycle } from '../../src/config/billingCycles';
import { TRIAL_PLAN_CODE } from '../../src/config/planMarketing';

export interface AdminPlanView extends PlanCatalogItem {
  updatedAt: string;
  usage: PlanUsage;
}

export interface PlanUpdateInput {
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceSemiannual: number;
  priceYearly: number;
  maxUsers: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
  maxStorageMb: number | null;
  features: string[];
  descriptionAr: string;
  badgeAr: string;
  isPublic: boolean;
  billingCycles: BillingCycle[];
  setupFee: number;
  setupFeeWaivedCycles: BillingCycle[];
  sortOrder: number;
}

/** Fields added with free-form plans; an update that omits them keeps the plan's current values. */
type PlanOfferKeys = 'descriptionAr' | 'badgeAr' | 'isPublic' | 'billingCycles' | 'setupFee' | 'setupFeeWaivedCycles' | 'sortOrder';
export type PlanUpdatePatch = Omit<PlanUpdateInput, PlanOfferKeys> & Partial<Pick<PlanUpdateInput, PlanOfferKeys>>;

/** What to do for companies already on the plan when the change takes something from them. */
export interface PlanChangeOptions {
  /** Removed modules stay for current subscribers as a per-company addition. */
  keepFeaturesForSubscribers: boolean;
  /** Current subscribers keep today's price per changed cycle as their own price. */
  keepPricesForSubscribers: boolean;
}

type AdminPlanRow = PlanDbRow & {
  updated_at: Date;
  tenants_count: number;
  pending_receipts: number;
  peak_users: number;
  peak_employees: number;
  peak_devices: number;
  peak_storage_mb: number;
};

/** Every plan (archived ones last) with its subscriber count and the highest consumption of any subscriber. */
export async function listAdminPlansInTx(): Promise<AdminPlanView[]> {
  const res = await txQuery<AdminPlanRow>(
    `SELECT ${PLAN_COLUMNS_SQL.split(',').map((c) => `p.${c.trim()}`).join(', ')}, p.updated_at,
            u.tenants_count, u.peak_users, u.peak_employees, u.peak_devices, u.peak_storage_mb,
            (SELECT COUNT(*)::int FROM public.payment_receipts r
             WHERE r.plan_code = p.code AND r.status = 'pending_review') AS pending_receipts
     FROM public.plans p
     CROSS JOIN LATERAL (
       SELECT COUNT(*)::int AS tenants_count,
              COALESCE(MAX(c.users), 0)::int AS peak_users,
              COALESCE(MAX(c.employees), 0)::int AS peak_employees,
              COALESCE(MAX(c.devices), 0)::int AS peak_devices,
              COALESCE(CEIL(MAX(c.bytes) / 1048576.0), 0)::int AS peak_storage_mb
       FROM (
         SELECT (SELECT COUNT(*) FROM public.users x
                 WHERE x.tenant_id = t.id AND x.is_active = TRUE AND x.role <> 'super_admin') AS users,
                (SELECT COUNT(*) FROM public.hr_employees e WHERE e.tenant_id = t.id AND e.is_active = TRUE) AS employees,
                (SELECT COUNT(*) FROM public.agent_devices d WHERE d.tenant_id = t.id AND d.status = 'active') AS devices,
                (SELECT s.bytes_used FROM public.tenant_storage_usage s WHERE s.tenant_id = t.id) AS bytes
         FROM public.tenants t
         LEFT JOIN public.subscriptions sub ON sub.tenant_id = t.id
         WHERE COALESCE(sub.plan_code, t.plan) = p.code
       ) c
     ) u
     ORDER BY p.is_active DESC, p.sort_order ASC, p.code ASC`
  );
  return res.rows.map((row) => ({
    ...mapPlanRow(row),
    updatedAt: row.updated_at.toISOString(),
    usage: {
      tenantsCount: row.tenants_count,
      pendingReceiptsCount: row.pending_receipts,
      peakUsers: row.peak_users,
      peakEmployees: row.peak_employees,
      peakDevices: row.peak_devices,
      peakStorageMb: row.peak_storage_mb,
    },
  }));
}

/**
 * Changes a plan for everyone on it. `expectedUpdatedAt` is the version the editor was opened on, so two
 * super admins cannot overwrite each other unknowingly.
 */
export async function updatePlanInTx(opts: {
  code: string;
  input: PlanUpdatePatch;
  options?: PlanChangeOptions;
  expectedUpdatedAt: string;
  reason?: string;
  actorUserId: string;
  actorUsername: string;
}): Promise<AdminPlanView> {
  const { code } = opts;
  const currentRes = await txQuery<PlanDbRow & { updated_at: Date }>(
    `SELECT ${PLAN_COLUMNS_SQL}, updated_at FROM public.plans WHERE code = $1 FOR UPDATE`,
    [code]
  );
  const currentRow = currentRes.rows[0];
  if (!currentRow) {
    throw new BillingServiceError(404, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير موجودة.');
  }
  if (currentRow.updated_at.toISOString() !== opts.expectedUpdatedAt) {
    throw new BillingServiceError(409, 'PLAN_CHANGED', 'عُدّلت هذه الباقة بعد فتح النافذة. حدّث البيانات ثم أعد التعديل.');
  }

  const current = mapPlanRow(currentRow);
  const defined = Object.fromEntries(Object.entries(opts.input).filter(([, v]) => v !== undefined));
  const input: PlanUpdateInput = {
    descriptionAr: current.descriptionAr,
    badgeAr: current.badgeAr,
    isPublic: current.isPublic,
    billingCycles: current.billingCycles,
    setupFee: current.setupFee,
    setupFeeWaivedCycles: current.setupFeeWaivedCycles,
    sortOrder: current.sortOrder,
    ...(defined as PlanUpdatePatch),
  };
  assertPlanOfferValid(input);
  const features = mergePlanFeatures(current.features, input.features);
  if (isDeviceModuleOrphaned(features)) {
    throw new BillingServiceError(400, 'PLAN_FEATURES_INVALID', 'ربط أجهزة البصمة يحتاج الحضور أو الموارد البشرية في الباقة نفسها.');
  }

  const next: PlanUpdateInput = { ...input, features };
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(next) as Array<keyof PlanUpdateInput>) {
    const same = Array.isArray(next[key])
      ? [...(current[key] as string[])].sort().join() === [...(next[key] as string[])].sort().join()
      : current[key] === next[key];
    if (!same) changes[key] = { from: current[key], to: next[key] };
  }

  if (Object.keys(changes).length > 0) {
    const kept = await keepForSubscribersInTx(code, current, next, opts.options);
    await txQuery(
      `UPDATE public.plans
       SET name_ar = $2, name_en = $3, price_monthly = $4, price_quarterly = $5, price_semiannual = $6,
           price_yearly = $7, max_users = $8, max_employees = $9, max_devices = $10, max_storage_mb = $11,
           features = $12::jsonb, description_ar = $13, badge_ar = $14, is_public = $15,
           billing_cycles = $16::jsonb, setup_fee = $17, setup_fee_waived_cycles = $18::jsonb,
           sort_order = $19, updated_at = NOW()
       WHERE code = $1`,
      [code, ...planWriteParams(next)]
    );
    if (kept.features.length > 0) changes.keptFeaturesForSubscribers = { from: null, to: kept.features };
    if (kept.prices.length > 0) changes.keptPricesForSubscribers = { from: null, to: kept.prices };
    if (changes.maxUsers) {
      // Same rule as a plan change: the tenant row carries a copy of the seat limit.
      await txQuery(
        `UPDATE public.tenants t
         SET max_users = COALESCE($2::int, 1000), updated_at = NOW()
         WHERE COALESCE((SELECT s.plan_code FROM public.subscriptions s WHERE s.tenant_id = t.id), t.plan) = $1`,
        [code, next.maxUsers]
      );
    }
    await recordSuperAdminAuditInTx({
      actorUserId: opts.actorUserId,
      actorUsername: opts.actorUsername,
      actionType: 'PLAN_UPDATED',
      targetEntityId: code,
      reason: opts.reason?.trim() || `تعديل الباقة ${next.nameAr}`,
      details: { planCode: code, changes },
    });
  }

  const updated = (await listAdminPlansInTx()).find((p) => p.code === code);
  if (!updated) throw new BillingServiceError(404, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير موجودة.');
  return updated;
}


/** Values for the plan columns in INSERT/UPDATE order ($2 … $19 after the code). */
function planWriteParams(p: PlanUpdateInput): unknown[] {
  return [
    p.nameAr, p.nameEn, p.priceMonthly, p.priceQuarterly, p.priceSemiannual, p.priceYearly,
    p.maxUsers, p.maxEmployees, p.maxDevices, p.maxStorageMb, JSON.stringify(p.features),
    p.descriptionAr, p.badgeAr, p.isPublic, JSON.stringify(p.billingCycles), p.setupFee,
    JSON.stringify(p.setupFeeWaivedCycles), p.sortOrder,
  ];
}

function assertPlanOfferValid(input: PlanUpdateInput): void {
  if (input.billingCycles.length === 0) {
    throw new BillingServiceError(400, 'PLAN_CYCLES_REQUIRED', 'اختر دورة دفع واحدة على الأقل للباقة.');
  }
  for (const cycle of input.billingCycles) {
    if (!(priceForCycle(input, cycle) > 0)) {
      throw new BillingServiceError(400, 'PLAN_PRICE_REQUIRED', 'كل دورة دفع متاحة تحتاج سعراً أكبر من صفر.');
    }
  }
}

/**
 * Applies the editor's "keep for current subscribers" choices before the plan changes: removed modules
 * become per-company additions, and today's price of each changed cycle becomes the company's own price
 * (only where the company has none yet). Returns what was kept, for the audit log.
 */
async function keepForSubscribersInTx(
  code: string,
  before: PlanUpdateInput,
  after: PlanUpdateInput,
  options: PlanChangeOptions | undefined
): Promise<{ features: string[]; prices: BillingCycle[] }> {
  const kept = { features: [] as string[], prices: [] as BillingCycle[] };
  if (!options) return kept;
  if (options.keepFeaturesForSubscribers) {
    const removed = before.features.filter((f) => !after.features.includes(f) && f !== 'core');
    if (removed.length > 0) {
      await txQuery(
        `UPDATE public.subscriptions s
         SET feature_overrides = jsonb_build_object(
               'add', (SELECT COALESCE(jsonb_agg(DISTINCT f), '[]'::jsonb) FROM (
                 SELECT jsonb_array_elements_text(COALESCE(s.feature_overrides->'add', '[]'::jsonb)) AS f
                 UNION SELECT unnest($2::text[])
               ) x),
               'remove', COALESCE(s.feature_overrides->'remove', '[]'::jsonb)
             ),
             updated_at = NOW()
         WHERE s.plan_code = $1`,
        [code, removed]
      );
      kept.features = removed;
    }
  }
  if (options.keepPricesForSubscribers) {
    for (const cycle of BILLING_CYCLES) {
      const oldPrice = priceForCycle(before, cycle);
      if (oldPrice === priceForCycle(after, cycle)) continue;
      await txQuery(
        `UPDATE public.subscriptions
         SET custom_prices = custom_prices || jsonb_build_object($2::text, $3::numeric),
             custom_price_note = CASE WHEN custom_price_note = '' THEN $4 ELSE custom_price_note END,
             updated_at = NOW()
         WHERE plan_code = $1 AND NOT (custom_prices ? $2)`,
        [code, cycle, oldPrice, 'سعر سابق محفوظ عند تعديل الباقة']
      );
      kept.prices.push(cycle);
    }
  }
  return kept;
}

/** A new plan, empty or copied from another one; archived plans can be copied too. */
export async function createPlanInTx(opts: {
  code: string;
  input: PlanUpdateInput;
  reason?: string;
  actorUserId: string;
  actorUsername: string;
}): Promise<AdminPlanView> {
  assertPlanOfferValid(opts.input);
  const features = mergePlanFeatures(['core', 'customers', 'suppliers'], opts.input.features);
  if (isDeviceModuleOrphaned(features)) {
    throw new BillingServiceError(400, 'PLAN_FEATURES_INVALID', 'ربط أجهزة البصمة يحتاج الحضور أو الموارد البشرية في الباقة نفسها.');
  }
  const exists = await txQuery('SELECT 1 FROM public.plans WHERE code = $1', [opts.code]);
  if ((exists.rowCount ?? 0) > 0) {
    throw new BillingServiceError(409, 'PLAN_CODE_TAKEN', 'رمز الباقة مستخدم. اختر رمزاً آخر.');
  }
  const next = { ...opts.input, features };
  await txQuery(
    `INSERT INTO public.plans (
       code, name_ar, name_en, price_monthly, price_quarterly, price_semiannual, price_yearly,
       max_users, max_employees, max_devices, max_storage_mb, features, description_ar, badge_ar,
       is_public, billing_cycles, setup_fee, setup_fee_waived_cycles, sort_order, currency, is_active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16::jsonb, $17,
             $18::jsonb, $19, 'د.ل', TRUE)`,
    [opts.code, ...planWriteParams(next)]
  );
  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'PLAN_CREATED',
    targetEntityId: opts.code,
    reason: opts.reason?.trim() || `إنشاء الباقة ${next.nameAr}`,
    details: { planCode: opts.code, plan: next },
  });
  const created = (await listAdminPlansInTx()).find((p) => p.code === opts.code);
  if (!created) throw new BillingServiceError(500, 'PLAN_NOT_CREATED', 'تعذر إنشاء الباقة.');
  return created;
}

/**
 * Archives or restores a plan. An archived plan is hidden from new purchases; its subscribers keep it
 * and may renew. The free-trial plan cannot be archived, nor the last plan open for purchase.
 */
export async function setPlanArchivedInTx(opts: {
  code: string;
  archived: boolean;
  reason?: string;
  actorUserId: string;
  actorUsername: string;
}): Promise<AdminPlanView> {
  const row = await txQuery<{ is_active: boolean }>('SELECT is_active FROM public.plans WHERE code = $1 FOR UPDATE', [opts.code]);
  if (!row.rows[0]) throw new BillingServiceError(404, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير موجودة.');
  if (opts.archived) {
    if (opts.code === TRIAL_PLAN_CODE) {
      throw new BillingServiceError(409, 'PLAN_IS_TRIAL', 'هذه باقة الفترة التجريبية للشركات الجديدة، ولا يمكن أرشفتها.');
    }
    const open = await txQuery<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.plans WHERE is_active = TRUE AND is_public = TRUE AND code <> $1',
      [opts.code]
    );
    if ((open.rows[0]?.cnt ?? 0) === 0) {
      throw new BillingServiceError(409, 'PLAN_LAST_OPEN', 'لا يمكن أرشفة آخر باقة متاحة للشراء.');
    }
  }
  await txQuery(
    `UPDATE public.plans
     SET is_active = $2, archived_at = CASE WHEN $2 THEN NULL ELSE NOW() END, updated_at = NOW()
     WHERE code = $1`,
    [opts.code, !opts.archived]
  );
  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: opts.archived ? 'PLAN_ARCHIVED' : 'PLAN_RESTORED',
    targetEntityId: opts.code,
    reason: opts.reason?.trim() || (opts.archived ? `أرشفة الباقة ${opts.code}` : `استعادة الباقة ${opts.code}`),
    details: { planCode: opts.code },
  });
  const updated = (await listAdminPlansInTx()).find((p) => p.code === opts.code);
  if (!updated) throw new BillingServiceError(404, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير موجودة.');
  return updated;
}
