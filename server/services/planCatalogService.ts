import { txQuery } from '../db/tenantContext';
import { isDeviceModuleOrphaned, mergePlanFeatures, type PlanUsage } from '../../src/config/planEditing';
import { BillingServiceError } from './billingService';
import { mapPlanRow, PLAN_COLUMNS_SQL, type PlanCatalogItem, type PlanDbRow } from './subscriptionService';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';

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

/** Active plans with their subscriber count and the highest consumption of any subscriber. */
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
     WHERE p.is_active = TRUE
     ORDER BY p.sort_order ASC, p.code ASC`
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
  input: PlanUpdateInput;
  expectedUpdatedAt: string;
  reason?: string;
  actorUserId: string;
  actorUsername: string;
}): Promise<AdminPlanView> {
  const { code, input } = opts;
  const currentRes = await txQuery<PlanDbRow & { updated_at: Date }>(
    `SELECT ${PLAN_COLUMNS_SQL}, updated_at FROM public.plans WHERE code = $1 AND is_active = TRUE FOR UPDATE`,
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
  const features = mergePlanFeatures(current.features, input.features);
  if (isDeviceModuleOrphaned(features)) {
    throw new BillingServiceError(400, 'PLAN_FEATURES_INVALID', 'ربط أجهزة البصمة يحتاج وحدة الموارد البشرية في الباقة نفسها.');
  }

  const next: PlanUpdateInput = { ...input, features };
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(next) as Array<keyof PlanUpdateInput>) {
    const same =
      key === 'features'
        ? [...current.features].sort().join() === [...features].sort().join()
        : current[key] === next[key];
    if (!same) changes[key] = { from: current[key], to: next[key] };
  }

  if (Object.keys(changes).length > 0) {
    await txQuery(
      `UPDATE public.plans
       SET name_ar = $2, name_en = $3, price_monthly = $4, price_quarterly = $5, price_semiannual = $6,
           price_yearly = $7, max_users = $8, max_employees = $9, max_devices = $10, max_storage_mb = $11,
           features = $12::jsonb, updated_at = NOW()
       WHERE code = $1`,
      [
        code, next.nameAr, next.nameEn, next.priceMonthly, next.priceQuarterly, next.priceSemiannual,
        next.priceYearly, next.maxUsers, next.maxEmployees, next.maxDevices, next.maxStorageMb,
        JSON.stringify(features),
      ]
    );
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
