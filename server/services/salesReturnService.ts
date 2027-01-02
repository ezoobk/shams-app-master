import { isBatchLine } from '../../src/config/productionBatch';
import { loadCashCustomerIdInTx } from './cashCustomer';
import { txQuery } from '../db/tenantContext';
import { syncInvoiceInTx } from './inventoryDocuments';
import { lockStockInTx } from './inventoryLedger';
import { CORE_TABLE_DEFINITIONS } from '../db/repos/coreTableDefinitions';
import {
  PaymentServiceError,
  RECEIVABLE_INVOICE_TYPE,
  applyStoredCreditInTx,
  createSalesRefundInTx,
  type PaymentMethod,
  type PaymentView,
} from './paymentService';

/**
 * Sales return (استرجاع) of a final invoice, quick sales included, in one transaction:
 * 1. the invoice moves to the deleted-invoices archive marked 'returned' (kept, never deleted),
 * 2. its serial-numbered products go back to their manufacturing state so they can be sold again,
 * 3. what the customer paid is either kept as credit on their account (it settles their open invoices,
 *    oldest first) or paid back with a refund voucher out of the till.
 * 4. its materials come back to stock at the cost they left with.
 */
export type ReturnMode = 'credit' | 'refund';

export interface ReturnInvoiceInput {
  tenantId: string;
  invoiceId: string;
  /** Required when something was paid; ignored otherwise. */
  mode?: ReturnMode | null;
  user: { id: string; name: string };
  /** `invoices.return`: any final invoice. */
  canReturnInvoices: boolean;
  /** `pos.return`: quick-sale invoices only. */
  canReturnQuickSales: boolean;
}

export interface ReturnInvoiceResult {
  invoiceId: string;
  customerName: string;
  netTotal: number;
  paid: number;
  mode: ReturnMode | null;
  /** Refund vouchers, one per way the customer paid (cash back as cash, card back to the card…). */
  refunds: PaymentView[];
  /** Credit that went straight to the customer's other open invoices. */
  creditApplied: number;
  restoredSerials: string[];
  returnedOn: string;
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface InvoiceRow {
  id: string;
  type: string;
  customer_id: string | null;
  customer_name: string;
  net_total: string;
  source: string | null;
  items: Array<{ serialNumber?: string | null }> | null;
}

type WorkOrderItem = { serialNumber?: string; status?: string; mfgStatus?: string } & Record<string, unknown>;

/** A sold product goes back to the state it was made to: ready, or still being made. */
export function restoredStatus(item: { mfgStatus?: string | null }): string {
  return item.mfgStatus || 'جاهز';
}

/** What a return may do with the money: a walk-in cash customer has no account to keep credit on. */
export function allowedReturnModes(paid: number, isCashCustomer: boolean): ReturnMode[] {
  if (!(paid > 0.0005)) return [];
  return isCashCustomer ? ['refund'] : ['credit', 'refund'];
}

async function paidOnInvoice(id: string): Promise<number> {
  const res = await txQuery<{ total: string }>(
    `SELECT (COALESCE((SELECT SUM(amount) FROM public.payments WHERE invoice_id = $1), 0)
           + COALESCE((SELECT SUM(amount) FROM public.payment_allocations WHERE invoice_id = $1), 0))::text AS total`,
    [id]
  );
  return round3(Number(res.rows[0]?.total) || 0);
}

/** What was paid on the invoice, per payment method (direct receipts and allocated shares of spread ones). */
async function paidByMethod(id: string): Promise<Array<{ method: PaymentMethod; amount: number }>> {
  const res = await txQuery<{ method: PaymentMethod; amount: string }>(
    `SELECT method, SUM(amount)::text AS amount FROM (
       SELECT method, amount FROM public.payments WHERE invoice_id = $1
       UNION ALL
       SELECT p.method, a.amount FROM public.payment_allocations a
       JOIN public.payments p ON p.tenant_id = a.tenant_id AND p.id = a.payment_id
       WHERE a.invoice_id = $1
     ) t GROUP BY method ORDER BY SUM(amount) DESC, method`,
    [id]
  );
  return res.rows.map((r) => ({ method: r.method, amount: round3(Number(r.amount) || 0) })).filter((r) => r.amount > 0.0005);
}

async function restoreProducts(serials: string[]): Promise<string[]> {
  if (serials.length === 0) return [];
  const wanted = new Set(serials);
  const restored: string[] = [];
  const orders = await txQuery<{ id: string; items: WorkOrderItem[] | null }>(
    `SELECT id, items FROM public.work_orders w
     WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(w.items) e WHERE e->>'serialNumber' = ANY($1::text[]))
     FOR UPDATE`,
    [serials]
  );
  for (const wo of orders.rows) {
    const next = (wo.items ?? []).map((it) => {
      const sn = String(it?.serialNumber ?? '');
      // Pieces of a batch come back by themselves: what is sold is counted from the invoices.
      if (wanted.has(sn) && isBatchLine(it)) restored.push(sn);
      if (!wanted.has(sn) || isBatchLine(it) || it.status !== 'مباع') return it;
      restored.push(sn);
      return { ...it, status: restoredStatus(it) };
    });
    await txQuery('UPDATE public.work_orders SET items = $2::jsonb WHERE id = $1', [
      wo.id,
      JSON.stringify(next),
    ]);
  }
  return restored;
}

/** Columns the invoice and its archive share (everything but the computed paid amount). */
function sharedInvoiceColumns(): string[] {
  const archived = new Set(CORE_TABLE_DEFINITIONS.deleted_invoices.columns.map((c) => c.pgCol));
  return CORE_TABLE_DEFINITIONS.invoices.columns
    .filter((c) => !c.readOnly && archived.has(c.pgCol))
    .map((c) => c.pgCol);
}

export async function returnInvoiceInTx(input: ReturnInvoiceInput): Promise<ReturnInvoiceResult> {
  const res = await txQuery<InvoiceRow>(
    'SELECT id, type, customer_id, customer_name, net_total::text, source, items FROM public.invoices WHERE id = $1 FOR UPDATE',
    [input.invoiceId]
  );
  const inv = res.rows[0];
  if (!inv) throw new PaymentServiceError(404, 'INVOICE_NOT_FOUND', 'لم يتم العثور على الفاتورة، ربما استُرجعت أو حُذفت.');
  if (inv.type !== RECEIVABLE_INVOICE_TYPE) {
    throw new PaymentServiceError(400, 'NOT_FINAL_INVOICE', 'الاسترجاع للفواتير النهائية فقط.');
  }
  const isQuickSale = inv.source === 'pos';
  if (!input.canReturnInvoices && !(isQuickSale && input.canReturnQuickSales)) {
    throw new PaymentServiceError(403, 'PERMISSION_DENIED', 'ليس لديك صلاحية استرجاع هذه الفاتورة.');
  }

  const paid = await paidOnInvoice(inv.id);
  const methods = await paidByMethod(inv.id);
  const isCash = !inv.customer_id || inv.customer_id === (await loadCashCustomerIdInTx());
  const allowed = allowedReturnModes(paid, isCash);
  const mode: ReturnMode | null = allowed.length === 0 ? null : (input.mode ?? null);
  if (allowed.length > 0 && (!mode || !allowed.includes(mode))) {
    throw new PaymentServiceError(
      400,
      isCash ? 'CASH_CUSTOMER_REFUND_ONLY' : 'RETURN_MODE_REQUIRED',
      isCash
        ? 'الزبون النقدي لا رصيد له: يُردّ إليه المبلغ المدفوع نقداً.'
        : 'اختر ما يُفعل بالمبلغ المدفوع: رصيد للعميل أو ردّه نقداً.'
    );
  }

  const returnedOn = localDay();
  const cols = sharedInvoiceColumns();
  const list = cols.join(', ');
  // 1. Archive first, so credit given back below cannot settle the returned invoice itself.
  await txQuery(
    `INSERT INTO public.deleted_invoices (tenant_id, ${list}, deleted_at, archive_reason, returned_on, returned_by, returned_paid, return_mode)
     SELECT tenant_id, ${list}, NOW(), 'returned', $2::date, $3, $4, $5 FROM public.invoices WHERE id = $1
     ON CONFLICT (tenant_id, id) DO UPDATE SET
       ${cols.filter((c) => c !== 'id').map((c) => `${c} = EXCLUDED.${c}`).join(', ')},
       deleted_at = EXCLUDED.deleted_at, archive_reason = 'returned', returned_on = EXCLUDED.returned_on,
       returned_by = EXCLUDED.returned_by, returned_paid = EXCLUDED.returned_paid, return_mode = EXCLUDED.return_mode`,
    [inv.id, returnedOn, input.user.name, paid, mode]
  );
  await txQuery('DELETE FROM public.invoices WHERE id = $1', [inv.id]);

  // 2. Products.
  const serials = (inv.items ?? []).map((it) => String(it?.serialNumber ?? '').trim()).filter(Boolean);
  const restoredSerials = await restoreProducts(serials);

  const stock = await lockStockInTx();
  if (stock) await syncInvoiceInTx({ id: inv.id, wasCounted: true, returned: true, settings: stock, by: input.user.name });

  // 3. Money.
  const refunds: PaymentView[] = [];
  let creditApplied = 0;
  if (mode === 'refund') {
    // The receipts stay on the returned invoice and the refunds cancel them on the statement and in the till.
    for (const m of methods) {
      refunds.push(
        await createSalesRefundInTx({
          tenantId: input.tenantId,
          returnedInvoiceId: inv.id,
          customerId: inv.customer_id,
          customerName: inv.customer_name,
          amount: m.amount,
          method: m.method,
          date: returnedOn,
          createdBy: input.user.name,
        })
      );
    }
    await txQuery('UPDATE public.deleted_invoices SET refund_payment_id = $2 WHERE id = $1', [
      inv.id,
      refunds.map((r) => r.id).join('، '),
    ]);
  } else if (mode === 'credit' && inv.customer_id) {
    // Receipts made for this invoice become on-account credit, like a voucher recorded on the account.
    await txQuery(
      `UPDATE public.payments
       SET invoice_id = NULL, auto_apply_credit = true, returned_invoice_id = $1, updated_at = NOW(),
           notes = btrim(concat_ws(' ', notes, $2::text))
       WHERE invoice_id = $1`,
      [inv.id, `(رصيد من الفاتورة المسترجعة ${inv.id})`]
    );
    await txQuery('DELETE FROM public.payment_allocations WHERE invoice_id = $1', [inv.id]);
    const party = await txQuery<{ id: string; name: string; opening_balance: string }>(
      'SELECT id, name, opening_balance::text FROM public.customers WHERE id = $1',
      [inv.customer_id]
    );
    if (party.rows[0]) creditApplied = await applyStoredCreditInTx(input.tenantId, 'customer', party.rows[0]);
  }

  return {
    invoiceId: inv.id,
    customerName: inv.customer_name,
    netTotal: round3(Number(inv.net_total) || 0),
    paid,
    mode,
    refunds,
    creditApplied,
    restoredSerials,
    returnedOn,
  };
}
