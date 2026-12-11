import crypto from 'node:crypto';
import { txQuery } from '../db/tenantContext';
import { getTenantPresignedUrl } from './storage/storageService';
import { assertTenantKeyOwnership, TenantStorageError } from './storage/storageTypes';
import {
  resolveConfiguredBankAccounts,
  type BankAccountInfo,
} from './payments/paymentProvider';
import { BILLING_CYCLE_DAYS, type BillingCycle } from '../../src/config/billingCycles';

export type BillingCycleType = BillingCycle;

export function getBillingCycleDays(cycle: BillingCycleType): number {
  return BILLING_CYCLE_DAYS[cycle] ?? 30;
}

const DEV_FALLBACK_VOUCHER_PEPPER = 'shams-dev-voucher-pepper-change-in-production-2026';
let warnedFallbackPepper = false;

export class BillingServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'BillingServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface PaymentReceiptView {
  id: string;
  tenantId: string;
  tenantSlug?: string;
  tenantName?: string;
  planCode: string;
  billingCycle: BillingCycleType;
  paymentMethod: string;
  bankName: string | null;
  bankReference: string | null;
  amount: number;
  currency: string;
  receiptStorageKey: string | null;
  receiptUrl: string | null;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  periodDays: number;
  subscriptionInvoiceId?: string | null;
  notes: string | null;
  createdAt: string;
}

export interface ReceiptDbRow {
  id: string;
  tenant_id: string;
  tenant_slug?: string | null;
  tenant_name?: string | null;
  plan_code: string;
  billing_cycle: string;
  payment_method: string;
  bank_name: string | null;
  bank_reference: string | null;
  amount: string | number;
  currency: string;
  receipt_storage_key: string | null;
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | Date | null;
  rejection_reason: string | null;
  period_days: number;
  subscription_invoice_id?: string | null;
  notes: string | null;
  created_at: string | Date;
}

export interface PlanBillingRow {
  code: string;
  name_ar: string;
  max_users: number | null;
  currency: string;
  price_monthly: string | number;
  price_quarterly: string | number;
  price_semiannual: string | number;
  price_yearly: string | number;
}

function getVoucherPepper(): string {
  const configured = process.env.VOUCHER_PEPPER?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new BillingServiceError(
      500,
      'VOUCHER_PEPPER_MISSING',
      '[FATAL] متغير البيئة VOUCHER_PEPPER مطلوب في بيئة الإنتاج.'
    );
  }
  if (!warnedFallbackPepper) {
    warnedFallbackPepper = true;
    console.warn('[Billing] VOUCHER_PEPPER not set; using local development fallback pepper.');
  }
  return DEV_FALLBACK_VOUCHER_PEPPER;
}

export function normalizeVoucherCode(rawCode: string): string {
  return rawCode.trim().replace(/[\s-]+/g, '').toUpperCase();
}

export function hashVoucherCode(rawCode: string): { normalized: string; hash: string; prefix: string } {
  const normalized = normalizeVoucherCode(rawCode);
  if (normalized.length < 8) {
    throw new BillingServiceError(400, 'VOUCHER_INVALID', 'صيغة كود القسيمة غير مكتملة أو غير صالحة.');
  }
  const pepper = getVoucherPepper();
  const hash = crypto.createHash('sha256').update(`${pepper}:${normalized}`, 'utf8').digest('hex');
  const prefix = normalized.slice(0, 6);
  return { normalized, hash, prefix };
}

export function toIsoOrNull(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  return String(v);
}

export async function hydrateReceiptRow(row: ReceiptDbRow): Promise<PaymentReceiptView> {
  let receiptUrl: string | null = null;
  if (row.receipt_storage_key) {
    const ownedKey = assertTenantKeyOwnership(row.tenant_id, row.receipt_storage_key);
    const signed = await getTenantPresignedUrl(row.tenant_id, ownedKey);
    receiptUrl = signed.url;
  }

  return {
    id: row.id,
    tenantId: row.tenant_id,
    ...(row.tenant_slug ? { tenantSlug: row.tenant_slug } : {}),
    ...(row.tenant_name ? { tenantName: row.tenant_name } : {}),
    planCode: row.plan_code,
    billingCycle: row.billing_cycle as BillingCycleType,
    paymentMethod: row.payment_method,
    bankName: row.bank_name,
    bankReference: row.bank_reference,
    amount: Number(row.amount) || 0,
    currency: row.currency || 'د.ل',
    receiptStorageKey: row.receipt_storage_key,
    receiptUrl,
    status: row.status as PaymentReceiptView['status'],
    reviewedBy: row.reviewed_by,
    reviewedAt: toIsoOrNull(row.reviewed_at),
    rejectionReason: row.rejection_reason,
    periodDays: Number(row.period_days) || 30,
    subscriptionInvoiceId: row.subscription_invoice_id ?? null,
    notes: row.notes,
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
  };
}

export function getBillingBankAccounts(): BankAccountInfo[] {
  return resolveConfiguredBankAccounts();
}

export async function listTenantReceiptsInTx(): Promise<PaymentReceiptView[]> {
  const res = await txQuery<ReceiptDbRow>(
    `SELECT id, tenant_id, plan_code, billing_cycle, payment_method, bank_name,
            bank_reference, amount, currency, receipt_storage_key, status,
            reviewed_by, reviewed_at, rejection_reason, period_days,
            subscription_invoice_id, notes, created_at
     FROM public.payment_receipts
     ORDER BY created_at DESC
     LIMIT 50`
  );
  return Promise.all(res.rows.map(hydrateReceiptRow));
}

export async function submitBankTransferReceiptInTx(input: {
  tenantId: string;
  planCode: string;
  billingCycle: BillingCycleType;
  bankName: string;
  bankReference: string;
  amount: number;
  receiptStorageKey: string;
  notes?: string;
}): Promise<PaymentReceiptView> {
  if (/^data:/i.test(input.receiptStorageKey.trim())) {
    throw new BillingServiceError(
      400,
      'BASE64_DISALLOWED',
      'يُمنع إرسال صور Base64 مباشرة؛ يرجى رفع صورة الإشعار أولاً عبر نقطة الرفع المخصصة.'
    );
  }

  let cleanKey: string;
  try {
    cleanKey = assertTenantKeyOwnership(input.tenantId, input.receiptStorageKey);
  } catch (err) {
    const msg = err instanceof TenantStorageError ? err.message : 'مفتاح صورة الإشعار غير صالح.';
    throw new BillingServiceError(403, 'INVALID_RECEIPT_STORAGE_KEY', msg);
  }

  if (!cleanKey.toLowerCase().startsWith(`tenants/${input.tenantId.toLowerCase()}/receipts/`)) {
    throw new BillingServiceError(
      400,
      'INVALID_RECEIPT_CATEGORY',
      'يجب أن يكون ملف الإشعار مرفوعاً ضمن فئة إيصالات السداد (receipts).'
    );
  }

  const planRes = await txQuery<PlanBillingRow>(
    `SELECT code, name_ar, max_users, currency, price_monthly, price_quarterly, price_semiannual, price_yearly
     FROM public.plans
     WHERE code = $1 AND is_active = TRUE
     LIMIT 1`,
    [input.planCode]
  );
  const plan = planRes.rows[0];
  if (!plan) {
    throw new BillingServiceError(400, 'PLAN_NOT_FOUND', 'الباقة المحددة غير متوفرة.');
  }

  const activeUsersRes = await txQuery<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM public.users WHERE tenant_id = $1 AND is_active = TRUE AND role <> 'super_admin'",
    [input.tenantId]
  );
  const activeUsers = activeUsersRes.rows[0]?.cnt ?? 0;
  if (plan.max_users !== null && activeUsers > plan.max_users) {
    throw new BillingServiceError(
      409,
      'PLAN_USER_SEAT_CONFLICT',
      `عدد المستخدمين النشطين (${activeUsers}) يتجاوز الحد الأقصى لهذه الباقة (${plan.max_users}).`
    );
  }

  const periodDays = BILLING_CYCLE_DAYS[input.billingCycle] ?? 30;
  const cleanRef = input.bankReference.trim();

  try {
    const inserted = await txQuery<ReceiptDbRow>(
      `INSERT INTO public.payment_receipts (
         tenant_id, plan_code, billing_cycle, payment_method, bank_name,
         bank_reference, amount, currency, receipt_storage_key, status,
         period_days, notes
       )
       VALUES ($1, $2, $3, 'bank_transfer', $4, $5, $6, $7, $8, 'pending_review', $9, $10)
       RETURNING id, tenant_id, plan_code, billing_cycle, payment_method, bank_name,
                 bank_reference, amount, currency, receipt_storage_key, status,
                 reviewed_by, reviewed_at, rejection_reason, period_days, notes, created_at`,
      [
        input.tenantId,
        plan.code,
        input.billingCycle,
        input.bankName.trim(),
        cleanRef,
        input.amount,
        plan.currency || 'د.ل',
        cleanKey,
        periodDays,
        input.notes?.trim() || null,
      ]
    );
    return hydrateReceiptRow(inserted.rows[0]);
  } catch (err: unknown) {
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr?.code === '23505') {
      throw new BillingServiceError(
        409,
        'DUPLICATE_BANK_REFERENCE',
        `رقم المرجع المصرفي "${cleanRef}" مستخدم بالفعل في طلب قيد المراجعة أو معتمد مسبقاً.`
      );
    }
    throw err;
  }
}

export async function redeemVoucherInTx(userId: string, rawCode: string): Promise<{
  receiptId: string;
  invoiceId: string;
  invoiceNumber: string;
  planCode: string;
  billingCycle: BillingCycleType;
  status: string;
  periodDays: number;
  currentPeriodEnd: string;
  maxUsers: number | null;
}> {
  const { hash } = hashVoucherCode(rawCode);
  try {
    const res = await txQuery<{
      receipt_id: string;
      invoice_id: string;
      invoice_number: string;
      plan_code: string;
      billing_cycle: string;
      status: string;
      period_days: number;
      current_period_end: string | Date;
      max_users: number | null;
    }>('SELECT * FROM public.redeem_subscription_voucher($1, $2)', [userId, hash]);

    const row = res.rows[0];
    return {
      receiptId: row.receipt_id,
      invoiceId: row.invoice_id,
      invoiceNumber: row.invoice_number,
      planCode: row.plan_code,
      billingCycle: row.billing_cycle as BillingCycleType,
      status: row.status,
      periodDays: Number(row.period_days) || 30,
      currentPeriodEnd: toIsoOrNull(row.current_period_end) ?? new Date().toISOString(),
      maxUsers: row.max_users === null ? null : Number(row.max_users),
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('VOUCHER_ALREADY_REDEEMED')) {
      throw new BillingServiceError(409, 'VOUCHER_ALREADY_REDEEMED', 'تم استخدام كود القسيمة مسبقاً ولا يمكن إعادة استخدامه.');
    }
    if (msg.includes('PLAN_USER_SEAT_CONFLICT')) {
      throw new BillingServiceError(409, 'PLAN_USER_SEAT_CONFLICT', 'عدد المستخدمين النشطين يتجاوز حد المقاعد في باقة القسيمة.');
    }
    if (msg.includes('VOUCHER_EXPIRED')) {
      throw new BillingServiceError(400, 'VOUCHER_EXPIRED', 'انتهت صلاحية كود القسيمة.');
    }
    if (msg.includes('VOUCHER_INVALID')) {
      throw new BillingServiceError(400, 'VOUCHER_INVALID', 'كود القسيمة غير صحيح أو غير موجود.');
    }
    if (msg.includes('TENANT_CONTEXT_REQUIRED')) {
      throw new BillingServiceError(403, 'TENANT_CONTEXT_REQUIRED', 'سياق الشركة غير متاح لتفعيل القسيمة.');
    }
    throw err;
  }
}
