import { txQuery } from '../db/tenantContext';
import { QuotaGuardError } from '../middleware/quotaGuard';
import { fetchTenantSubscriptionStatusInTx } from './subscriptionService';

const BYTES_PER_MB = 1024 * 1024;

/** Upload categories that never count toward (or get blocked by) the storage quota. */
const STORAGE_EXEMPT_CATEGORIES = new Set(['receipts']);

export function isStorageQuotaExemptCategory(category: string): boolean {
  return STORAGE_EXEMPT_CATEGORIES.has(category.trim().toLowerCase());
}

async function lockTenantRow(tenantId: string): Promise<void> {
  await txQuery('SELECT id FROM public.tenants WHERE id = $1 FOR UPDATE', [tenantId]);
}

/** Refuses to register another active fingerprint device beyond the plan's `max_devices`. */
export async function assertDeviceQuotaInTx(tenantId: string): Promise<void> {
  await lockTenantRow(tenantId);
  const sub = await fetchTenantSubscriptionStatusInTx(tenantId);
  if (!sub || sub.maxDevices === null) return;
  const res = await txQuery<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM public.agent_devices WHERE tenant_id = $1 AND status = 'active'",
    [tenantId]
  );
  const active = res.rows[0]?.cnt ?? 0;
  if (active >= sub.maxDevices) {
    throw new QuotaGuardError(
      403,
      'DEVICE_LIMIT_REACHED',
      `وصلت إلى الحد الأقصى لأجهزة البصمة في باقتك (${sub.maxDevices}). ألغِ جهازاً غير مستخدم أو قم بترقية الباقة.`
    );
  }
}

export async function countActiveEmployeesInTx(tenantId: string): Promise<number> {
  const res = await txQuery<{ cnt: number }>(
    'SELECT COUNT(*)::int AS cnt FROM public.hr_employees WHERE tenant_id = $1 AND is_active = TRUE',
    [tenantId]
  );
  return res.rows[0]?.cnt ?? 0;
}

/**
 * Called after an `hr_employees` upsert inside the same transaction: rejects (rolling back the batch)
 * when it grew the active headcount beyond `max_employees`. Edits that do not add active employees are
 * always allowed, so a tenant that downgraded can still maintain existing records.
 */
export async function enforceEmployeeQuotaAfterUpsertInTx(tenantId: string, activeBefore: number): Promise<void> {
  const sub = await fetchTenantSubscriptionStatusInTx(tenantId);
  if (!sub || sub.maxEmployees === null) return;
  const activeAfter = await countActiveEmployeesInTx(tenantId);
  if (activeAfter > sub.maxEmployees && activeAfter > activeBefore) {
    throw new QuotaGuardError(
      403,
      'EMPLOYEE_LIMIT_REACHED',
      `وصلت إلى الحد الأقصى لعدد الموظفين النشطين في باقتك (${sub.maxEmployees}). عطّل موظفين سابقين أو قم بترقية الباقة.`
    );
  }
}

/**
 * Reserves `bytes` of the tenant's storage quota (row-locked counter). Throws 413-style
 * `STORAGE_QUOTA_EXCEEDED` when the upload would exceed `max_storage_mb`.
 */
export async function reserveStorageInTx(tenantId: string, bytes: number): Promise<void> {
  const size = Math.max(0, Math.floor(bytes));
  await txQuery(
    `INSERT INTO public.tenant_storage_usage (tenant_id) VALUES ($1) ON CONFLICT (tenant_id) DO NOTHING`,
    [tenantId]
  );
  const usageRes = await txQuery<{ bytes_used: string }>(
    'SELECT bytes_used::text FROM public.tenant_storage_usage WHERE tenant_id = $1 FOR UPDATE',
    [tenantId]
  );
  const used = Number(usageRes.rows[0]?.bytes_used) || 0;
  const sub = await fetchTenantSubscriptionStatusInTx(tenantId);
  if (sub && sub.maxStorageMb !== null && used + size > sub.maxStorageMb * BYTES_PER_MB) {
    throw new QuotaGuardError(
      413,
      'STORAGE_QUOTA_EXCEEDED',
      `مساحة التخزين في باقتك ممتلئة (${sub.maxStorageMb} ميجابايت). احذف مرفقات غير لازمة أو قم بترقية الباقة.`
    );
  }
  await txQuery(
    `UPDATE public.tenant_storage_usage
     SET bytes_used = bytes_used + $2, files_count = files_count + 1, updated_at = NOW()
     WHERE tenant_id = $1`,
    [tenantId, size]
  );
}

/** Gives back a reservation when the object write itself failed after `reserveStorageInTx`. */
export async function releaseStorageInTx(tenantId: string, bytes: number): Promise<void> {
  await txQuery(
    `UPDATE public.tenant_storage_usage
     SET bytes_used = GREATEST(0, bytes_used - $2), files_count = GREATEST(0, files_count - 1), updated_at = NOW()
     WHERE tenant_id = $1`,
    [tenantId, Math.max(0, Math.floor(bytes))]
  );
}
