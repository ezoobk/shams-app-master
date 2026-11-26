import crypto from 'node:crypto';
import { isValidUuid, txQuery } from '../db/tenantContext';
import {
  BillingServiceError,
  getBillingCycleDays,
  hashVoucherCode,
  hydrateReceiptRow,
  toIsoOrNull,
  type BillingCycleType,
  type PaymentReceiptView,
  type PlanBillingRow,
  type ReceiptDbRow,
} from './billingService';

export interface IssuedVoucherResult {
  id: string;
  code: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface VoucherRecordView {
  id: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays: number;
  isRedeemed: boolean;
  redeemedByTenantId: string | null;
  redeemedTenantSlug: string | null;
  redeemedTenantName: string | null;
  redeemedByUserId: string | null;
  redeemedAt: string | null;
  expiresAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

const VOUCHER_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateFormattedVoucherCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g++) {
    let segment = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      segment += VOUCHER_CHARSET[bytes[i] % VOUCHER_CHARSET.length];
    }
    groups.push(segment);
  }
  return `SHMS-${groups.join('-')}`;
}

/**
 * Lists tenant payment receipts for platform `super_admin` review inside an active RLS transaction.
 */
export async function adminListReceiptsInTx(statusFilter?: string): Promise<PaymentReceiptView[]> {
  const cleanStatus = statusFilter && statusFilter !== 'all' ? statusFilter.trim() : '';
  const whereClause = cleanStatus ? 'WHERE r.status = $1' : '';
  const params = cleanStatus ? [cleanStatus] : [];

  const res = await txQuery<ReceiptDbRow>(
    `SELECT r.id, r.tenant_id, t.slug AS tenant_slug, t.name AS tenant_name,
            r.plan_code, r.billing_cycle, r.payment_method, r.bank_name,
            r.bank_reference, r.amount, r.currency, r.receipt_storage_key, r.status,
            r.reviewed_by, r.reviewed_at, r.rejection_reason, r.period_days, r.notes, r.created_at
     FROM public.payment_receipts r
     LEFT JOIN public.tenants t ON t.id = r.tenant_id
     ${whereClause}
     ORDER BY (r.status = 'pending_review') DESC, r.created_at DESC
     LIMIT 100`,
    params
  );

  return Promise.all(res.rows.map(hydrateReceiptRow));
}

/**
 * Atomically approves a `pending_review` bank receipt (`FOR UPDATE`), verifies seat compatibility (409),
 * extends subscription period cumulatively from `GREATEST(COALESCE(current_period_end, NOW()), NOW())`,
 * and keeps `subscriptions` and `tenants` strictly synchronized.
 */
export async function adminApproveReceiptInTx(
  receiptId: string,
  reviewerUsername: string
): Promise<PaymentReceiptView> {
  if (!isValidUuid(receiptId)) {
    throw new BillingServiceError(400, 'INVALID_RECEIPT_ID', 'معرّف إشعار الدفع غير صالح.');
  }

  const lockedReceiptRes = await txQuery<ReceiptDbRow>(
    `SELECT id, tenant_id, plan_code, billing_cycle, payment_method, bank_name,
            bank_reference, amount, currency, receipt_storage_key, status,
            reviewed_by, reviewed_at, rejection_reason, period_days, notes, created_at
     FROM public.payment_receipts
     WHERE id = $1
     FOR UPDATE`,
    [receiptId]
  );
  const receipt = lockedReceiptRes.rows[0];
  if (!receipt) {
    throw new BillingServiceError(404, 'RECEIPT_NOT_FOUND', 'لم يتم العثور على إشعار الدفع المطلوب.');
  }
  if (receipt.status !== 'pending_review') {
    throw new BillingServiceError(
      409,
      'RECEIPT_ALREADY_REVIEWED',
      'تمت مراجعة هذا الإشعار مسبقاً ولا يمكن إعادة اعتماده.'
    );
  }

  const tenantLockRes = await txQuery<{ id: string }>(
    'SELECT id FROM public.tenants WHERE id = $1 FOR UPDATE',
    [receipt.tenant_id]
  );
  if (tenantLockRes.rowCount === 0) {
    throw new BillingServiceError(404, 'TENANT_NOT_FOUND', 'سجل الشركة المرتبط بالإشعار غير موجود.');
  }

  const planRes = await txQuery<PlanBillingRow>(
    `SELECT code, name_ar, max_users, currency, price_monthly, price_quarterly, price_yearly
     FROM public.plans
     WHERE code = $1 AND is_active = TRUE
     LIMIT 1`,
    [receipt.plan_code]
  );
  const plan = planRes.rows[0];
  if (!plan) {
    throw new BillingServiceError(400, 'PLAN_NOT_FOUND', 'الباقة المطلوبة غير متوفرة في الدليل.');
  }

  const activeUsersRes = await txQuery<{ cnt: number }>(
    'SELECT COUNT(*)::int AS cnt FROM public.users WHERE tenant_id = $1 AND is_active = TRUE',
    [receipt.tenant_id]
  );
  const activeUsers = activeUsersRes.rows[0]?.cnt ?? 0;
  if (plan.max_users !== null && activeUsers > plan.max_users) {
    throw new BillingServiceError(
      409,
      'PLAN_USER_SEAT_CONFLICT',
      `لا يمكن اعتماد الباقة لأن عدد المستخدمين النشطين (${activeUsers}) يتجاوز حد المقاعد (${plan.max_users}).`
    );
  }

  const periodDays = Math.max(
    1,
    Number(receipt.period_days) || getBillingCycleDays(receipt.billing_cycle as BillingCycleType)
  );

  const subRes = await txQuery<{
    id: string;
    status: string;
    trial_ends_at: string | Date | null;
    current_period_start: string | Date | null;
    current_period_end: string | Date | null;
  }>(
    `SELECT id, status, trial_ends_at, current_period_start, current_period_end
     FROM public.subscriptions
     WHERE tenant_id = $1
     FOR UPDATE`,
    [receipt.tenant_id]
  );
  const currentSub = subRes.rows[0];

  const periodCalcRes = await txQuery<{ new_end: string | Date }>(
    `SELECT (GREATEST(COALESCE($1::timestamptz, NOW()), NOW()) + make_interval(days => $2)) AS new_end`,
    [toIsoOrNull(currentSub?.current_period_end ?? null), periodDays]
  );
  const newPeriodEnd = periodCalcRes.rows[0].new_end;

  await txQuery(
    `INSERT INTO public.subscriptions (
       tenant_id, plan_code, status, billing_cycle, trial_ends_at,
       current_period_start, current_period_end, auto_renew, updated_at
     )
     VALUES ($1, $2, 'active', $3, $4, NOW(), $5, FALSE, NOW())
     ON CONFLICT (tenant_id) DO UPDATE SET
       plan_code = EXCLUDED.plan_code,
       status = 'active',
       billing_cycle = EXCLUDED.billing_cycle,
       current_period_start = CASE
         WHEN public.subscriptions.status = 'active' AND public.subscriptions.current_period_end > NOW()
           THEN public.subscriptions.current_period_start
         ELSE NOW()
       END,
       current_period_end = EXCLUDED.current_period_end,
       updated_at = NOW()`,
    [receipt.tenant_id, plan.code, receipt.billing_cycle, toIsoOrNull(currentSub?.trial_ends_at), newPeriodEnd]
  );

  await txQuery(
    `UPDATE public.tenants
     SET plan = $2,
         status = 'active',
         max_users = COALESCE($3, 1000),
         updated_at = NOW()
     WHERE id = $1`,
    [receipt.tenant_id, plan.code, plan.max_users]
  );

  const updatedRes = await txQuery<ReceiptDbRow>(
    `UPDATE public.payment_receipts
     SET status = 'approved',
         reviewed_by = $2,
         reviewed_at = NOW(),
         rejection_reason = NULL,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, tenant_id, plan_code, billing_cycle, payment_method, bank_name,
               bank_reference, amount, currency, receipt_storage_key, status,
               reviewed_by, reviewed_at, rejection_reason, period_days, notes, created_at`,
    [receipt.id, reviewerUsername]
  );

  return hydrateReceiptRow(updatedRes.rows[0]);
}

/**
 * Atomically rejects a `pending_review` bank receipt (`FOR UPDATE`) with an explicit rejection reason.
 */
export async function adminRejectReceiptInTx(
  receiptId: string,
  reviewerUsername: string,
  rejectionReason: string
): Promise<PaymentReceiptView> {
  if (!isValidUuid(receiptId)) {
    throw new BillingServiceError(400, 'INVALID_RECEIPT_ID', 'معرّف إشعار الدفع غير صالح.');
  }

  const cleanReason = rejectionReason.trim();
  if (!cleanReason) {
    throw new BillingServiceError(400, 'REJECTION_REASON_REQUIRED', 'يرجى إدخال سبب رفض إشعار السداد.');
  }

  const lockedRes = await txQuery<ReceiptDbRow>(
    'SELECT id, status FROM public.payment_receipts WHERE id = $1 FOR UPDATE',
    [receiptId]
  );
  const existing = lockedRes.rows[0];
  if (!existing) {
    throw new BillingServiceError(404, 'RECEIPT_NOT_FOUND', 'لم يتم العثور على إشعار الدفع المطلوب.');
  }
  if (existing.status !== 'pending_review') {
    throw new BillingServiceError(
      409,
      'RECEIPT_ALREADY_REVIEWED',
      'تمت مراجعة هذا الإشعار مسبقاً ولا يمكن تغيير حالته.'
    );
  }

  const updatedRes = await txQuery<ReceiptDbRow>(
    `UPDATE public.payment_receipts
     SET status = 'rejected',
         reviewed_by = $2,
         reviewed_at = NOW(),
         rejection_reason = $3,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, tenant_id, plan_code, billing_cycle, payment_method, bank_name,
               bank_reference, amount, currency, receipt_storage_key, status,
               reviewed_by, reviewed_at, rejection_reason, period_days, notes, created_at`,
    [receiptId, reviewerUsername, cleanReason]
  );

  return hydrateReceiptRow(updatedRes.rows[0]);
}

export async function adminGenerateVouchersInTx(opts: {
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays?: number;
  count?: number;
  expiresAt?: string | null;
  createdBy: string;
}): Promise<IssuedVoucherResult[]> {
  const count = Math.max(1, Math.min(opts.count ?? 1, 20));
  const durationDays = Math.max(1, Math.min(opts.durationDays ?? getBillingCycleDays(opts.billingCycle), 3650));
  const results: IssuedVoucherResult[] = [];

  for (let i = 0; i < count; i++) {
    const rawCode = generateFormattedVoucherCode();
    const { hash } = hashVoucherCode(rawCode);
    const displayPrefix = rawCode.slice(0, 9);

    const createdRes = await txQuery<{
      id: string;
      code_prefix: string;
      plan_code: string;
      billing_cycle: string;
      duration_days: number;
      expires_at: string | Date | null;
      created_at: string | Date;
    }>(
      'SELECT * FROM public.admin_create_voucher($1, $2, $3, $4, $5, $6, $7)',
      [hash, displayPrefix, opts.planCode, opts.billingCycle, durationDays, opts.expiresAt ?? null, opts.createdBy]
    );
    const row = createdRes.rows[0];
    results.push({
      id: row.id,
      code: rawCode,
      codePrefix: row.code_prefix,
      planCode: row.plan_code,
      billingCycle: row.billing_cycle as BillingCycleType,
      durationDays: Number(row.duration_days),
      expiresAt: toIsoOrNull(row.expires_at),
      createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    });
  }

  return results;
}

export async function adminListVouchersInTx(limit = 50): Promise<VoucherRecordView[]> {
  interface VoucherDbRow {
    id: string; code_prefix: string; plan_code: string; billing_cycle: string; duration_days: number;
    is_redeemed: boolean; redeemed_by_tenant_id: string | null; redeemed_tenant_slug: string | null;
    redeemed_tenant_name: string | null; redeemed_by_user_id: string | null; redeemed_at: string | Date | null;
    expires_at: string | Date | null; created_by: string | null; created_at: string | Date;
  }
  const res = await txQuery<VoucherDbRow>('SELECT * FROM public.admin_list_vouchers($1)', [limit]);

  return res.rows.map((r) => ({
    id: r.id,
    codePrefix: r.code_prefix,
    planCode: r.plan_code,
    billingCycle: r.billing_cycle as BillingCycleType,
    durationDays: Number(r.duration_days),
    isRedeemed: Boolean(r.is_redeemed),
    redeemedByTenantId: r.redeemed_by_tenant_id,
    redeemedTenantSlug: r.redeemed_tenant_slug,
    redeemedTenantName: r.redeemed_tenant_name,
    redeemedByUserId: r.redeemed_by_user_id,
    redeemedAt: toIsoOrNull(r.redeemed_at),
    expiresAt: toIsoOrNull(r.expires_at),
    createdBy: r.created_by,
    createdAt: toIsoOrNull(r.created_at) ?? new Date().toISOString(),
  }));
}
