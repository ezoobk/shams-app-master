import { isValidUuid, txQuery } from '../db/tenantContext';
import { BillingServiceError, toIsoOrNull, type BillingCycleType } from './billingService';

export interface SubscriptionInvoiceView {
  id: string;
  tenantId: string;
  subscriptionId: string | null;
  invoiceNumber: string;
  planCode: string;
  billingCycle: BillingCycleType;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  status: 'pending' | 'paid' | 'void' | 'failed';
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  tenantNameSnapshot: string;
  tenantSlugSnapshot: string;
  planNameArSnapshot: string;
  planNameEnSnapshot: string;
  periodStart: string | null;
  periodEnd: string | null;
  paymentMethod: string;
  paymentReferenceSnapshot: string | null;
  notes: string | null;
}

export interface SubscriptionInvoiceDbRow {
  id: string;
  tenant_id: string;
  subscription_id: string | null;
  invoice_number: string;
  plan_code: string;
  billing_cycle: string;
  subtotal: string | number;
  discount_amount: string | number;
  total_amount: string | number;
  currency: string;
  status: string;
  issued_at: string | Date;
  due_at: string | Date | null;
  paid_at: string | Date | null;
  tenant_name_snapshot: string;
  tenant_slug_snapshot: string;
  plan_name_ar_snapshot: string;
  plan_name_en_snapshot: string;
  period_start: string | Date | null;
  period_end: string | Date | null;
  payment_method: string;
  payment_reference_snapshot: string | null;
  notes: string | null;
}

const INVOICE_SELECT_COLS = `
  id, tenant_id, subscription_id, invoice_number, plan_code, billing_cycle,
  subtotal, discount_amount, total_amount, currency, status, issued_at, due_at, paid_at,
  tenant_name_snapshot, tenant_slug_snapshot, plan_name_ar_snapshot, plan_name_en_snapshot,
  period_start, period_end, payment_method, payment_reference_snapshot, notes
`;

export function hydrateSubscriptionInvoiceRow(row: SubscriptionInvoiceDbRow): SubscriptionInvoiceView {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    subscriptionId: row.subscription_id,
    invoiceNumber: row.invoice_number,
    planCode: row.plan_code,
    billingCycle: row.billing_cycle as BillingCycleType,
    subtotal: Number(row.subtotal) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    totalAmount: Number(row.total_amount) || 0,
    currency: row.currency || 'د.ل',
    status: row.status as SubscriptionInvoiceView['status'],
    issuedAt: toIsoOrNull(row.issued_at) ?? new Date().toISOString(),
    dueAt: toIsoOrNull(row.due_at),
    paidAt: toIsoOrNull(row.paid_at),
    tenantNameSnapshot: row.tenant_name_snapshot || '',
    tenantSlugSnapshot: row.tenant_slug_snapshot || '',
    planNameArSnapshot: row.plan_name_ar_snapshot || row.plan_code,
    planNameEnSnapshot: row.plan_name_en_snapshot || row.plan_code,
    periodStart: toIsoOrNull(row.period_start),
    periodEnd: toIsoOrNull(row.period_end),
    paymentMethod: row.payment_method || 'bank_transfer',
    paymentReferenceSnapshot: row.payment_reference_snapshot ?? null,
    notes: row.notes ?? null,
  };
}

/**
 * Issues and links an official paid subscription invoice atomically via `admin_issue_subscription_invoice`
 * strictly within a `super_admin` transaction.
 */
export async function issueSubscriptionInvoiceForReceiptAsSuperAdminInTx(
  receiptId: string
): Promise<SubscriptionInvoiceView> {
  const res = await txQuery<SubscriptionInvoiceDbRow>(
    'SELECT * FROM public.admin_issue_subscription_invoice($1)',
    [receiptId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new BillingServiceError(500, 'INVOICE_ISSUE_FAILED', 'تعذر إصدار فاتورة الاشتراك الرسمية.');
  }
  return hydrateSubscriptionInvoiceRow(row);
}

/**
 * Lists all subscription invoices belonging to the authenticated tenant (strictly enforced by FORCE RLS).
 */
export async function listTenantSubscriptionInvoicesInTx(): Promise<SubscriptionInvoiceView[]> {
  const res = await txQuery<SubscriptionInvoiceDbRow>(
    `SELECT ${INVOICE_SELECT_COLS}
     FROM public.subscription_invoices
     ORDER BY issued_at DESC, invoice_number DESC
     LIMIT 100`
  );
  return res.rows.map(hydrateSubscriptionInvoiceRow);
}

/**
 * Fetches a single official subscription invoice by UUID inside the tenant's RLS transaction.
 * Returns `null` cleanly if missing or owned by another tenant (mapped to HTTP 404).
 */
export async function getTenantSubscriptionInvoiceByIdInTx(
  invoiceId: string
): Promise<SubscriptionInvoiceView | null> {
  if (!isValidUuid(invoiceId)) return null;
  const res = await txQuery<SubscriptionInvoiceDbRow>(
    `SELECT ${INVOICE_SELECT_COLS}
     FROM public.subscription_invoices
     WHERE id = $1
     LIMIT 1`,
    [invoiceId]
  );
  const row = res.rows[0];
  return row ? hydrateSubscriptionInvoiceRow(row) : null;
}
