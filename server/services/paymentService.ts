import { txQuery } from '../db/tenantContext';
import { computeAging, type AgingBuckets } from '../../src/config/payments';

/** Parties with an account statement: customers, suppliers and general accounts (expenses, advances…). */
export type PartyType = 'customer' | 'supplier' | 'account';
/** Any voucher party: 'other' covers expenses and other income with a free-text name and no statement. */
export type VoucherPartyType = PartyType | 'other';
export type PaymentDirection = 'in' | 'out';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'other';

/** Sales invoices that create a receivable. Proforma and technician invoices never do. */
export const RECEIVABLE_INVOICE_TYPE = 'نهائية';
/** Category of the voucher that pays a returned invoice back to the customer. */
export const SALES_RETURN_CATEGORY = 'sales_return';

export class PaymentServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'PaymentServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/** One share of a voucher settled against an invoice (voucher spread over several invoices). */
export interface PaymentAllocation {
  invoiceId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
}

export interface PaymentView {
  id: string;
  partyType: VoucherPartyType;
  direction: PaymentDirection;
  category: string | null;
  partyId: string | null;
  partyName: string;
  invoiceId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  date: string;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  /** Set on a refund voucher: the returned invoice it pays back. */
  returnedInvoiceId: string | null;
  /** Invoices this voucher was spread over (oldest first); empty for single-invoice or on-account vouchers. */
  allocations: PaymentAllocation[];
}

interface PaymentRow {
  id: string;
  party_type: VoucherPartyType;
  direction: PaymentDirection | null;
  category: string | null;
  party_id: string | null;
  party_name: string;
  invoice_id: string | null;
  purchase_invoice_id: string | null;
  amount: string;
  method: PaymentMethod;
  reference: string | null;
  date: string | Date;
  notes: string | null;
  created_by: string | null;
  created_at: string | Date;
  returned_invoice_id?: string | null;
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

function toDateString(val: string | Date | null | undefined): string {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function mapPayment(r: PaymentRow): PaymentView {
  return {
    id: r.id,
    partyType: r.party_type,
    direction: r.direction ?? (r.party_type === 'supplier' ? 'out' : 'in'),
    category: r.category ?? null,
    partyId: r.party_id,
    partyName: r.party_name,
    invoiceId: r.invoice_id,
    purchaseInvoiceId: r.purchase_invoice_id,
    amount: Number(r.amount) || 0,
    method: r.method,
    reference: r.reference,
    date: toDateString(r.date),
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    returnedInvoiceId: r.returned_invoice_id ?? null,
    allocations: [],
  };
}

interface AllocationRow {
  payment_id: string;
  invoice_id: string | null;
  purchase_invoice_id: string | null;
  amount: string;
}

async function loadAllocations(paymentIds: string[]): Promise<Map<string, PaymentAllocation[]>> {
  const map = new Map<string, PaymentAllocation[]>();
  if (paymentIds.length === 0) return map;
  const res = await txQuery<AllocationRow>(
    `SELECT payment_id, invoice_id, purchase_invoice_id, amount::text
     FROM public.payment_allocations WHERE payment_id = ANY($1::text[])
     ORDER BY created_at, COALESCE(invoice_id, purchase_invoice_id)`,
    [paymentIds]
  );
  for (const r of res.rows) {
    const list = map.get(r.payment_id) ?? [];
    list.push({ invoiceId: r.invoice_id, purchaseInvoiceId: r.purchase_invoice_id, amount: round3(Number(r.amount) || 0) });
    map.set(r.payment_id, list);
  }
  return map;
}

async function withAllocations(views: PaymentView[]): Promise<PaymentView[]> {
  const map = await loadAllocations(views.map((v) => v.id));
  for (const v of views) v.allocations = map.get(v.id) ?? [];
  return views;
}

/**
 * Settles a party's open invoices with the unused credit of its "spread" vouchers (auto_apply_credit), both
 * oldest first. Runs when such a voucher is issued, when invoices are saved and when a voucher is deleted,
 * so credit kept from an overpayment pays invoices created later. Returns how much was allocated.
 */
export async function applyStoredCreditInTx(
  tenantId: string,
  partyType: 'customer' | 'supplier',
  party: { id: string; name: string }
): Promise<number> {
  const credits = await txQuery<{ id: string; amount: string }>(
    `SELECT id, amount::text FROM public.payments
     WHERE party_type = $1 AND auto_apply_credit
       AND (party_id = $2 OR (party_id IS NULL AND btrim(party_name) = btrim($3)))
     ORDER BY date, created_at, id
     FOR UPDATE`,
    [partyType, party.id, party.name]
  );
  if (credits.rows.length === 0) return 0;
  const used = await loadAllocations(credits.rows.map((c) => c.id));
  const free = credits.rows
    .map((c) => ({
      id: c.id,
      left: round3((Number(c.amount) || 0) - (used.get(c.id) ?? []).reduce((sum, a) => sum + a.amount, 0)),
    }))
    .filter((c) => c.left > 0.0005);
  if (free.length === 0) return 0;

  const open = await txQuery<{ id: string; net_total: string; paid_amount: string }>(
    partyType === 'customer'
      ? `SELECT id, net_total::text, paid_amount::text FROM public.invoices
         WHERE type = $1 AND (customer_id = $2 OR (customer_id IS NULL AND btrim(customer_name) = btrim($3)))
           AND net_total - paid_amount > 0.0005
         ORDER BY date NULLS LAST, created_at, id
         FOR UPDATE`
      : `SELECT id, net_total::text, paid_amount::text FROM public.purchase_invoices
         WHERE COALESCE(status, 'completed') <> $1
           AND (supplier_id = $2 OR (supplier_id IS NULL AND btrim(supplier_name) = btrim($3)))
           AND net_total - paid_amount > 0.0005
         ORDER BY date NULLS LAST, created_at, id
         FOR UPDATE`,
    [partyType === 'customer' ? RECEIVABLE_INVOICE_TYPE : 'draft', party.id, party.name]
  );

  let applied = 0;
  let ci = 0;
  for (const doc of open.rows) {
    let remaining = round3((Number(doc.net_total) || 0) - (Number(doc.paid_amount) || 0));
    while (remaining > 0.0005 && ci < free.length) {
      const credit = free[ci];
      const share = round3(Math.min(remaining, credit.left));
      await txQuery(
        `INSERT INTO public.payment_allocations (tenant_id, payment_id, invoice_id, purchase_invoice_id, amount)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tenant_id, payment_id, COALESCE(invoice_id, ''), COALESCE(purchase_invoice_id, ''))
         DO UPDATE SET amount = public.payment_allocations.amount + EXCLUDED.amount`,
        [tenantId, credit.id, partyType === 'customer' ? doc.id : null, partyType === 'supplier' ? doc.id : null, share]
      );
      applied = round3(applied + share);
      remaining = round3(remaining - share);
      credit.left = round3(credit.left - share);
      if (credit.left <= 0.0005) ci += 1;
    }
    if (ci >= free.length) break;
  }
  return applied;
}

/** Resolves the parties of saved invoices (by id, or by exact name) and applies their stored credit. */
export async function applyStoredCreditForDocumentsInTx(
  tenantId: string,
  table: 'invoices' | 'purchase_invoices',
  items: Array<Record<string, unknown>>
): Promise<void> {
  const docIds = items.map((item) => (item?.id === undefined || item?.id === null ? '' : String(item.id))).filter(Boolean);
  const released = await reconcileDocumentAllocationsInTx(table, docIds);
  const partyType = table === 'invoices' ? 'customer' : 'supplier';
  const idKey = table === 'invoices' ? 'customerId' : 'supplierId';
  const nameKey = table === 'invoices' ? 'customerName' : 'supplierName';
  const seen = new Set<string>();
  for (const item of items) {
    const rawId = typeof item?.[idKey] === 'string' ? String(item[idKey]).trim() : '';
    const rawName = typeof item?.[nameKey] === 'string' ? String(item[nameKey]).trim() : '';
    const partyId = rawId || (await findPartyIdByName(partyType, rawName));
    if (!partyId || seen.has(partyId)) continue;
    seen.add(partyId);
    const party = await loadParty(partyType, partyId).catch(() => null);
    if (party) await applyStoredCreditInTx(tenantId, partyType, party);
  }
  // Credit taken back from edited invoices (party changed, total lowered) settles that party's other invoices.
  await reapplyForPartiesInTx(
    tenantId,
    released,
    new Set(Array.from(seen, (id) => `${partyType}:${id}`))
  );
}

type StatementDocTable = 'invoices' | 'purchase_invoices';

/** Parties whose spread vouchers hold allocations on the given documents. */
async function allocatingPartiesInTx(table: StatementDocTable, ids: string[]) {
  const col = table === 'invoices' ? 'invoice_id' : 'purchase_invoice_id';
  const res = await txQuery<{ party_type: string; party_id: string | null; party_name: string | null }>(
    `SELECT DISTINCT p.party_type, p.party_id, p.party_name
     FROM public.payment_allocations a
     JOIN public.payments p ON p.tenant_id = a.tenant_id AND p.id = a.payment_id
     WHERE a.${col} = ANY($1::text[])`,
    [ids]
  );
  return res.rows;
}

async function reapplyForPartiesInTx(
  tenantId: string,
  rows: Array<{ party_type: string; party_id: string | null; party_name: string | null }>,
  seen: Set<string>
): Promise<void> {
  for (const r of rows) {
    if (r.party_type !== 'customer' && r.party_type !== 'supplier') continue;
    const partyType = r.party_type;
    const partyId = r.party_id || (await findPartyIdByName(partyType, r.party_name));
    if (!partyId || seen.has(`${partyType}:${partyId}`)) continue;
    seen.add(`${partyType}:${partyId}`);
    const party = await loadParty(partyType, partyId).catch(() => null);
    if (party) await applyStoredCreditInTx(tenantId, partyType, party);
  }
}

/**
 * Deleted invoices give their allocated shares back to the vouchers, which then settle the party's other
 * open invoices. Without this the credit would stay tied to a document that no longer exists.
 */
export async function releaseDocumentAllocationsInTx(
  tenantId: string,
  table: StatementDocTable,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  const col = table === 'invoices' ? 'invoice_id' : 'purchase_invoice_id';
  const parties = await allocatingPartiesInTx(table, ids);
  if (parties.length === 0) return;
  await txQuery(`DELETE FROM public.payment_allocations WHERE ${col} = ANY($1::text[])`, [ids]);
  await reapplyForPartiesInTx(tenantId, parties, new Set());
}

/**
 * Keeps allocations valid after invoices are edited: shares from another party's vouchers (the invoice
 * moved to a different customer/supplier) or on documents that are no longer payable are released, and
 * shares above the new total are trimmed, newest voucher first. Returns the parties whose credit came back.
 */
async function reconcileDocumentAllocationsInTx(table: StatementDocTable, ids: string[]) {
  if (ids.length === 0) return [];
  const parties = await allocatingPartiesInTx(table, ids);
  if (parties.length === 0) return [];
  if (table === 'invoices') {
    await txQuery(
      `DELETE FROM public.payment_allocations a
       USING public.payments p, public.invoices d
       WHERE p.tenant_id = a.tenant_id AND p.id = a.payment_id
         AND d.tenant_id = a.tenant_id AND d.id = a.invoice_id
         AND a.invoice_id = ANY($1::text[])
         AND (d.type <> $2
              OR p.party_type <> 'customer'
              OR NOT (CASE WHEN d.customer_id IS NOT NULL THEN p.party_id = d.customer_id
                           ELSE btrim(p.party_name) = btrim(d.customer_name) END))`,
      [ids, RECEIVABLE_INVOICE_TYPE]
    );
  } else {
    await txQuery(
      `DELETE FROM public.payment_allocations a
       USING public.payments p, public.purchase_invoices d
       WHERE p.tenant_id = a.tenant_id AND p.id = a.payment_id
         AND d.tenant_id = a.tenant_id AND d.id = a.purchase_invoice_id
         AND a.purchase_invoice_id = ANY($1::text[])
         AND (COALESCE(d.status, 'completed') = 'draft'
              OR p.party_type <> 'supplier'
              OR NOT (CASE WHEN d.supplier_id IS NOT NULL THEN p.party_id = d.supplier_id
                           ELSE btrim(p.party_name) = btrim(d.supplier_name) END))`,
      [ids]
    );
  }
  const col = table === 'invoices' ? 'invoice_id' : 'purchase_invoice_id';
  const over = await txQuery<{ id: string; excess: string }>(
    `SELECT id, (paid_amount - net_total)::text AS excess FROM public.${table}
     WHERE id = ANY($1::text[]) AND paid_amount - net_total > 0.0005`,
    [ids]
  );
  for (const doc of over.rows) {
    let excess = round3(Number(doc.excess) || 0);
    const shares = await txQuery<{ payment_id: string; amount: string }>(
      `SELECT a.payment_id, a.amount::text FROM public.payment_allocations a
       JOIN public.payments p ON p.tenant_id = a.tenant_id AND p.id = a.payment_id
       WHERE a.${col} = $1
       ORDER BY p.date DESC, p.created_at DESC, p.id DESC`,
      [doc.id]
    );
    for (const share of shares.rows) {
      if (excess <= 0.0005) break;
      const amount = round3(Number(share.amount) || 0);
      if (amount <= excess + 0.0005) {
        await txQuery(`DELETE FROM public.payment_allocations WHERE payment_id = $1 AND ${col} = $2`, [share.payment_id, doc.id]);
        excess = round3(excess - amount);
      } else {
        await txQuery(
          `UPDATE public.payment_allocations SET amount = $3 WHERE payment_id = $1 AND ${col} = $2`,
          [share.payment_id, doc.id, round3(amount - excess)]
        );
        excess = 0;
      }
    }
  }
  return parties;
}

interface PartyRow {
  id: string;
  name: string;
  opening_balance: string;
  /** Customers only: the walk-in cash customer (migration 047). */
  is_cash?: boolean;
}

/** `is_cash` exists on customers only. */
const cashColumn = (partyType: PartyType) => (partyType === 'customer' ? ', is_cash' : '');

const PARTY_TABLES: Record<PartyType, string> = {
  customer: 'customers',
  supplier: 'suppliers',
  account: 'general_accounts',
};

const PARTY_NOT_FOUND_AR: Record<PartyType, string> = {
  customer: 'لم يتم العثور على العميل المحدد.',
  supplier: 'لم يتم العثور على المورد المحدد.',
  account: 'لم يتم العثور على الحساب المحدد.',
};

const isStatementParty = (t: VoucherPartyType): t is PartyType => t !== 'other';

async function loadParty(partyType: PartyType, partyId: string): Promise<PartyRow> {
  const table = PARTY_TABLES[partyType];
  const res = await txQuery<PartyRow>(
    `SELECT id, name, opening_balance::text${cashColumn(partyType)} FROM public.${table} WHERE id = $1 LIMIT 1`,
    [partyId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new PaymentServiceError(404, 'PARTY_NOT_FOUND', PARTY_NOT_FOUND_AR[partyType]);
  }
  return row;
}

/**
 * Sales invoices often carry only the customer's name (no customer_id). Resolve such a name to the party's id
 * so payments against those invoices still land on the right account statement.
 */
async function findPartyIdByName(partyType: PartyType, name: string | null | undefined): Promise<string | null> {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const table = PARTY_TABLES[partyType];
  // An older customer may share the cash customer's name; walk-in sales always belong to the cash one.
  const res = await txQuery<{ id: string; is_cash?: boolean }>(
    `SELECT id${cashColumn(partyType)} FROM public.${table} WHERE btrim(name) = $1
     ORDER BY ${partyType === 'customer' ? 'is_cash DESC, ' : ''}id LIMIT 2`,
    [trimmed]
  );
  return res.rows.length === 1 || res.rows[0]?.is_cash ? res.rows[0].id : null;
}

async function nextPaymentId(tenantId: string, direction: PaymentDirection, date: string): Promise<string> {
  const key = direction === 'in' ? 'payment_receipt' : 'payment_voucher';
  const res = await txQuery<{ current_value: string }>(
    `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
     VALUES ($1, $2, 1, NOW())
     ON CONFLICT (tenant_id, counter_key)
     DO UPDATE SET current_value = public.tenant_counters.current_value + 1, updated_at = NOW()
     RETURNING current_value::text`,
    [tenantId, key]
  );
  const seq = Number(res.rows[0]?.current_value) || 1;
  const year = /^\d{4}/.test(date) ? date.slice(0, 4) : String(new Date().getFullYear());
  return `${direction === 'in' ? 'RCV' : 'PAY'}-${year}-${String(seq).padStart(5, '0')}`;
}

export interface CreatePaymentInput {
  tenantId: string;
  partyType: VoucherPartyType;
  /** Required for 'other' vouchers; implied for customers ('in') and suppliers ('out'). */
  direction?: PaymentDirection | null;
  category?: string | null;
  /** Free-text name for 'other' vouchers (payee / payer). */
  partyName?: string | null;
  partyId?: string | null;
  invoiceId?: string | null;
  purchaseInvoiceId?: string | null;
  amount: number;
  method: PaymentMethod;
  reference?: string | null;
  date?: string | null;
  notes?: string | null;
  createdBy: string;
  /**
   * Ignored: customer/supplier vouchers not tied to one invoice are always spread over the party's open
   * invoices, oldest first, and any excess stays on the account as a credit.
   */
  autoAllocate?: boolean;
  /**
   * Receipt taken on an open work order (deposit, progress payment): kept on the order and never spread
   * over the customer's other invoices. Closing the order moves it onto the final invoice.
   */
  openWorkOrderId?: string | null;
}

/**
 * Records a customer receipt or supplier payment. When allocated to an invoice, the party comes from the
 * invoice and the amount may not exceed its remaining balance (no silent overpayment).
 */
export async function createPaymentInTx(input: CreatePaymentInput): Promise<PaymentView> {
  const amount = round3(input.amount);
  if (!(amount > 0)) {
    throw new PaymentServiceError(400, 'INVALID_AMOUNT', 'مبلغ الدفعة يجب أن يكون أكبر من صفر.');
  }
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : toDateString(new Date());

  let partyId = input.partyId?.trim() || null;
  let partyName = '';
  let invoiceId: string | null = null;
  let purchaseInvoiceId: string | null = null;
  const direction: PaymentDirection =
    input.partyType === 'customer' ? 'in' : input.partyType === 'supplier' ? 'out' : (input.direction ?? 'out');
  const category = input.category?.trim() || null;

  if (input.partyType === 'other') {
    if (input.direction !== 'in' && input.direction !== 'out') {
      throw new PaymentServiceError(400, 'DIRECTION_REQUIRED', 'يرجى تحديد نوع السند (قبض أو صرف).');
    }
    if (input.invoiceId || input.purchaseInvoiceId) {
      throw new PaymentServiceError(400, 'INVALID_ALLOCATION', 'السندات العامة لا ترتبط بالفواتير.');
    }
    partyName = input.partyName?.trim() || '';
    if (!partyName) {
      throw new PaymentServiceError(400, 'PARTY_NAME_REQUIRED', direction === 'in' ? 'يرجى إدخال اسم الدافع.' : 'يرجى إدخال اسم المستفيد.');
    }
    if (!category) {
      throw new PaymentServiceError(400, 'CATEGORY_REQUIRED', 'يرجى اختيار بند السند.');
    }
    partyId = null;
  } else if (input.partyType === 'account') {
    if (input.direction !== 'in' && input.direction !== 'out') {
      throw new PaymentServiceError(400, 'DIRECTION_REQUIRED', 'يرجى تحديد نوع السند (قبض أو صرف).');
    }
    if (input.invoiceId || input.purchaseInvoiceId) {
      throw new PaymentServiceError(400, 'INVALID_ALLOCATION', 'سندات الحسابات العامة لا ترتبط بالفواتير.');
    }
    if (!partyId) {
      throw new PaymentServiceError(400, 'PARTY_REQUIRED', 'يرجى اختيار الحساب العام.');
    }
  } else if (input.partyType === 'customer' && input.invoiceId) {
    const res = await txQuery<{ id: string; type: string; customer_id: string | null; customer_name: string | null; net_total: string; paid_amount: string }>(
      `SELECT id, type, customer_id, customer_name, net_total::text, paid_amount::text
       FROM public.invoices WHERE id = $1 FOR UPDATE`,
      [input.invoiceId]
    );
    const inv = res.rows[0];
    if (!inv) throw new PaymentServiceError(404, 'INVOICE_NOT_FOUND', 'لم يتم العثور على الفاتورة.');
    if (inv.type !== RECEIVABLE_INVOICE_TYPE) {
      throw new PaymentServiceError(400, 'INVOICE_NOT_PAYABLE', 'يمكن تسجيل الدفعات على الفواتير النهائية فقط.');
    }
    const remaining = round3((Number(inv.net_total) || 0) - (Number(inv.paid_amount) || 0));
    if (amount > remaining + 0.0005) {
      throw new PaymentServiceError(409, 'PAYMENT_EXCEEDS_BALANCE', `المبلغ يتجاوز المتبقي على الفاتورة (${remaining.toFixed(3)}).`);
    }
    invoiceId = inv.id;
    partyId = inv.customer_id || partyId || (await findPartyIdByName('customer', inv.customer_name));
    partyName = inv.customer_name || '';
  } else if (input.partyType === 'supplier' && input.purchaseInvoiceId) {
    const res = await txQuery<{ id: string; supplier_id: string | null; supplier_name: string | null; status: string | null; net_total: string; paid_amount: string }>(
      `SELECT id, supplier_id, supplier_name, status, net_total::text, paid_amount::text
       FROM public.purchase_invoices WHERE id = $1 FOR UPDATE`,
      [input.purchaseInvoiceId]
    );
    const inv = res.rows[0];
    if (!inv) throw new PaymentServiceError(404, 'INVOICE_NOT_FOUND', 'لم يتم العثور على فاتورة المشتريات.');
    if (inv.status === 'draft') {
      throw new PaymentServiceError(400, 'INVOICE_NOT_PAYABLE', 'لا يمكن تسجيل دفعة على مسودة فاتورة مشتريات.');
    }
    const remaining = round3((Number(inv.net_total) || 0) - (Number(inv.paid_amount) || 0));
    if (amount > remaining + 0.0005) {
      throw new PaymentServiceError(409, 'PAYMENT_EXCEEDS_BALANCE', `المبلغ يتجاوز المتبقي على الفاتورة (${remaining.toFixed(3)}).`);
    }
    purchaseInvoiceId = inv.id;
    partyId = inv.supplier_id || partyId || (await findPartyIdByName('supplier', inv.supplier_name));
    partyName = inv.supplier_name || '';
  } else {
    if (!partyId) {
      throw new PaymentServiceError(400, 'PARTY_REQUIRED', 'يرجى تحديد العميل أو المورد أو الفاتورة.');
    }
  }

  let party: PartyRow | null = null;
  if (partyId && isStatementParty(input.partyType)) {
    party = await loadParty(input.partyType, partyId).catch((err: unknown) => {
      // An invoice may reference a customer that was later deleted; keep the invoice's name in that case.
      if (invoiceId || purchaseInvoiceId) return null;
      throw err;
    });
    if (party) partyName = party.name;
  }

  // A customer/supplier voucher not tied to one invoice always settles the party's open invoices (oldest
  // first) and keeps any excess as credit for invoices saved later, so the invoices archive and the account
  // statement never disagree. `autoAllocate` is kept in the input for older clients but no longer opts out.
  const openWorkOrderId = input.openWorkOrderId?.trim() || null;
  if (openWorkOrderId && (input.partyType !== 'customer' || invoiceId || !party)) {
    throw new PaymentServiceError(400, 'INVALID_ALLOCATION', 'دفعة أمر العمل تُسجّل على عميل الأمر فقط.');
  }
  const spread =
    party !== null &&
    !openWorkOrderId &&
    !invoiceId &&
    !purchaseInvoiceId &&
    (input.partyType === 'customer' || input.partyType === 'supplier');

  // The cash customer never holds credit: money is taken for a sale, or to settle what its account still shows.
  if (party?.is_cash && !invoiceId && !openWorkOrderId) {
    const { closingBalance } = await getPartyStatementInTx({ partyType: 'customer', partyId: party.id });
    if (amount > closingBalance + 0.0005) {
      throw new PaymentServiceError(400, 'CASH_CUSTOMER_NO_CREDIT', 'العميل النقدي لا يُحفظ له رصيد دائن. اختر عميلاً مسجلاً.');
    }
  }

  const id = await nextPaymentId(input.tenantId, direction, date);
  const res = await txQuery<PaymentRow>(
    `INSERT INTO public.payments (
       tenant_id, id, party_type, direction, category, party_id, party_name, invoice_id, purchase_invoice_id,
       amount, method, reference, date, notes, created_by, auto_apply_credit, open_work_order_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
     RETURNING *`,
    [
      input.tenantId, id, input.partyType, direction, category, partyId, partyName, invoiceId, purchaseInvoiceId,
      amount, input.method, input.reference?.trim() || null, date, input.notes?.trim() || null, input.createdBy,
      spread, openWorkOrderId,
    ]
  );
  const view = mapPayment(res.rows[0]);
  if (spread && party && (input.partyType === 'customer' || input.partyType === 'supplier')) {
    // Older stored credit is used first, then this voucher, so invoices are always settled in date order.
    await applyStoredCreditInTx(input.tenantId, input.partyType, party);
    view.allocations = (await loadAllocations([id])).get(id) ?? [];
  }
  return view;
}

/**
 * Pays a returned invoice back to its customer (or the walk-in cash customer): a voucher out of the till
 * that shows on the customer's statement and cancels what they had paid on that invoice.
 */
export async function createSalesRefundInTx(input: {
  tenantId: string;
  returnedInvoiceId: string;
  customerId: string | null;
  customerName: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  createdBy: string;
}): Promise<PaymentView> {
  const amount = round3(input.amount);
  if (!(amount > 0)) throw new PaymentServiceError(400, 'INVALID_AMOUNT', 'مبلغ الردّ يجب أن يكون أكبر من صفر.');
  const id = await nextPaymentId(input.tenantId, 'out', input.date);
  const res = await txQuery<PaymentRow>(
    `INSERT INTO public.payments (
       tenant_id, id, party_type, direction, category, party_id, party_name, invoice_id, purchase_invoice_id,
       amount, method, reference, date, notes, created_by, auto_apply_credit, returned_invoice_id
     ) VALUES ($1, $2, 'customer', 'out', $3, $4, $5, NULL, NULL, $6, $7, NULL, $8, $9, $10, false, $11)
     RETURNING *`,
    [
      input.tenantId, id, SALES_RETURN_CATEGORY, input.customerId, input.customerName, amount, input.method,
      input.date, `ردّ قيمة الفاتورة المسترجعة ${input.returnedInvoiceId}`, input.createdBy, input.returnedInvoiceId,
    ]
  );
  return mapPayment(res.rows[0]);
}

export async function listPaymentsInTx(filters: {
  partyType?: VoucherPartyType;
  direction?: PaymentDirection;
  partyId?: string;
  invoiceId?: string;
  purchaseInvoiceId?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<PaymentView[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, val: unknown) => {
    params.push(val);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (filters.partyType) add('party_type = ?', filters.partyType);
  if (filters.direction) add('direction = ?', filters.direction);
  if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) add('date >= ?', filters.from);
  if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) add('date <= ?', filters.to);
  if (filters.partyId) add('party_id = ?', filters.partyId);
  if (filters.invoiceId) add('invoice_id = ?', filters.invoiceId);
  if (filters.purchaseInvoiceId) add('purchase_invoice_id = ?', filters.purchaseInvoiceId);
  params.push(Math.max(1, Math.min(filters.limit ?? 1000, 5000)));
  const res = await txQuery<PaymentRow>(
    `SELECT * FROM public.payments
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY date DESC, created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return withAllocations(res.rows.map(mapPayment));
}

/** Deleting a voucher also removes its allocations (FK cascade), which re-opens the invoices it settled. */
export async function deletePaymentInTx(id: string): Promise<PaymentView> {
  // A return settled its invoice's money once: its refund, and the receipts that refund cancels, stay.
  const locked = await txQuery<{ ref: string }>(
    `SELECT COALESCE(p.returned_invoice_id, d.id) AS ref
     FROM public.payments p
     LEFT JOIN public.payment_allocations a ON a.tenant_id = p.tenant_id AND a.payment_id = p.id
     LEFT JOIN public.deleted_invoices d ON d.tenant_id = p.tenant_id AND d.archive_reason = 'returned'
       AND d.id IN (p.invoice_id, a.invoice_id)
     WHERE p.id = $1 AND ((p.direction = 'out' AND p.returned_invoice_id IS NOT NULL) OR d.id IS NOT NULL)
     LIMIT 1`,
    [id]
  );
  if (locked.rows[0]) {
    throw new PaymentServiceError(
      409,
      'PAYMENT_OF_RETURNED_INVOICE',
      `لا يمكن حذف هذا السند لأنه جزء من استرجاع الفاتورة ${locked.rows[0].ref}.`
    );
  }
  const allocations = (await loadAllocations([id])).get(id) ?? [];
  const res = await txQuery<PaymentRow & { tenant_id: string }>('DELETE FROM public.payments WHERE id = $1 RETURNING *', [id]);
  const row = res.rows[0];
  if (!row) {
    throw new PaymentServiceError(404, 'PAYMENT_NOT_FOUND', 'لم يتم العثور على الدفعة.');
  }
  const view = mapPayment(row);
  view.allocations = allocations;
  // Invoices this voucher settled are open again: other stored credit of the party may now cover them.
  if (allocations.length > 0 && (view.partyType === 'customer' || view.partyType === 'supplier')) {
    const partyId = view.partyId || (await findPartyIdByName(view.partyType, view.partyName));
    const party = partyId ? await loadParty(view.partyType, partyId).catch(() => null) : null;
    if (party) await applyStoredCreditInTx(row.tenant_id, view.partyType, party);
  }
  return view;
}

/** Paid on a document by vouchers recorded before the given one (direct payments + allocated shares). */
async function paidBeforeOnDocument(
  isSales: boolean,
  docId: string,
  before: { createdAt: string | Date; id: string }
): Promise<number> {
  const col = isSales ? 'invoice_id' : 'purchase_invoice_id';
  const res = await txQuery<{ total: string | null }>(
    `SELECT (
       COALESCE((SELECT SUM(amount) FROM public.payments
                 WHERE ${col} = $1 AND (created_at, id) < ($2::timestamptz, $3)), 0)
       + COALESCE((SELECT SUM(a.amount) FROM public.payment_allocations a
                   JOIN public.payments p ON p.tenant_id = a.tenant_id AND p.id = a.payment_id
                   WHERE a.${col} = $1 AND (p.created_at, p.id) < ($2::timestamptz, $3)), 0)
     )::text AS total`,
    [docId, before.createdAt, before.id]
  );
  return round3(Number(res.rows[0]?.total) || 0);
}

/** Everything a printed receipt needs: the voucher, the document it settles and the balances around it. */
export interface PaymentReceiptView {
  payment: PaymentView;
  partyPhone: string | null;
  /** Present when the payment is allocated to a sales or purchase invoice. */
  document: {
    kind: 'invoice' | 'purchase_invoice';
    id: string;
    externalNumber: string | null;
    date: string;
    netTotal: number;
    /** Paid on the document before this payment. */
    paidBefore: number;
    /** Remaining on the document right after this payment. */
    remainingAfter: number;
  } | null;
  /** Invoices a spread voucher settled, oldest first (each with its own before/after amounts). */
  allocations: Array<{
    kind: 'invoice' | 'purchase_invoice';
    id: string;
    externalNumber: string | null;
    date: string;
    netTotal: number;
    paidBefore: number;
    amount: number;
    remainingAfter: number;
  }>;
  /** Part of a spread voucher left on the account as a credit (0 when fully allocated). */
  unallocated: number;
  /** Account balance (customers/suppliers) including every movement up to the payment date. */
  accountBalance: number | null;
}

export async function getPaymentReceiptInTx(id: string): Promise<PaymentReceiptView> {
  const res = await txQuery<PaymentRow>('SELECT * FROM public.payments WHERE id = $1', [id]);
  const row = res.rows[0];
  if (!row) throw new PaymentServiceError(404, 'PAYMENT_NOT_FOUND', 'لم يتم العثور على الدفعة.');
  const [payment] = await withAllocations([mapPayment(row)]);

  let document: PaymentReceiptView['document'] = null;
  const docId = payment.invoiceId || payment.purchaseInvoiceId;
  if (docId) {
    const isSales = Boolean(payment.invoiceId);
    const docRes = await txQuery<{ id: string; date: string | Date; net_total: string; ext: string | null }>(
      isSales
        ? 'SELECT id, date, net_total::text, NULL::text AS ext FROM public.invoices WHERE id = $1'
        : 'SELECT id, date, net_total::text, invoice_number AS ext FROM public.purchase_invoices WHERE id = $1',
      [docId]
    );
    const doc = docRes.rows[0];
    if (doc) {
      const netTotal = round3(Number(doc.net_total) || 0);
      const paidBefore = await paidBeforeOnDocument(isSales, docId, { createdAt: row.created_at, id: row.id });
      document = {
        kind: isSales ? 'invoice' : 'purchase_invoice',
        id: doc.id,
        externalNumber: doc.ext,
        date: toDateString(doc.date),
        netTotal,
        paidBefore,
        remainingAfter: Math.max(0, round3(netTotal - paidBefore - payment.amount)),
      };
    }
  }

  const allocations: PaymentReceiptView['allocations'] = [];
  for (const a of payment.allocations) {
    const isSales = Boolean(a.invoiceId);
    const docId = (a.invoiceId || a.purchaseInvoiceId) as string;
    const docRes = await txQuery<{ id: string; date: string | Date; net_total: string; ext: string | null }>(
      isSales
        ? 'SELECT id, date, net_total::text, NULL::text AS ext FROM public.invoices WHERE id = $1'
        : 'SELECT id, date, net_total::text, invoice_number AS ext FROM public.purchase_invoices WHERE id = $1',
      [docId]
    );
    const doc = docRes.rows[0];
    const netTotal = round3(Number(doc?.net_total) || 0);
    const paidBefore = await paidBeforeOnDocument(isSales, docId, { createdAt: row.created_at, id: row.id });
    allocations.push({
      kind: isSales ? 'invoice' : 'purchase_invoice',
      id: docId,
      externalNumber: doc?.ext ?? null,
      date: toDateString(doc?.date ?? null),
      netTotal,
      paidBefore,
      amount: a.amount,
      remainingAfter: Math.max(0, round3(netTotal - paidBefore - a.amount)),
    });
  }
  const allocatedTotal = round3(payment.allocations.reduce((sum, a) => sum + a.amount, 0));
  const unallocated = payment.allocations.length > 0 ? Math.max(0, round3(payment.amount - allocatedTotal)) : 0;

  let partyPhone: string | null = null;
  let accountBalance: number | null = null;
  const receiptPartyId = isStatementParty(payment.partyType)
    ? payment.partyId || (await findPartyIdByName(payment.partyType, payment.partyName))
    : null;
  if (receiptPartyId && isStatementParty(payment.partyType)) {
    const table = PARTY_TABLES[payment.partyType];
    const phoneRes = await txQuery<{ phone: string | null }>(`SELECT phone FROM public.${table} WHERE id = $1`, [receiptPartyId]);
    partyPhone = phoneRes.rows[0]?.phone || null;
    if (phoneRes.rows[0]) {
      const statement = await getPartyStatementInTx({ partyType: payment.partyType, partyId: receiptPartyId, to: payment.date });
      accountBalance = statement.closingBalance;
    }
  }
  return { payment, partyPhone, document, allocations, unallocated, accountBalance };
}

// ─── Statements & balances ──────────────────────────────────────────────────

export interface StatementLine {
  date: string;
  kind: 'invoice' | 'payment';
  ref: string;
  description: string;
  /** Increases the balance: an invoice to a customer, or a payment made to a supplier is a decrease. */
  debit: number;
  credit: number;
  balance: number;
}

export interface PartyStatement {
  partyType: PartyType;
  partyId: string;
  partyName: string;
  from: string | null;
  to: string | null;
  openingBalance: number;
  /** Balance before `from` (opening balance + earlier movements). */
  broughtForward: number;
  lines: StatementLine[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  /** The walk-in cash customer: shown one line per day. */
  isCash: boolean;
}

interface Movement {
  date: string;
  kind: 'invoice' | 'payment';
  ref: string;
  description: string;
  /** Positive amounts raise what the party owes us (customer) / what we owe them (supplier). */
  amount: number;
  /** When it was entered (ms): orders the movements of one day. */
  enteredAt: number;
}

/** By date, then time of entry. An invoice and its receipt saved in one step share the time: invoice first. */
export function compareMovements(
  a: Pick<Movement, 'date' | 'kind' | 'ref' | 'enteredAt'>,
  b: Pick<Movement, 'date' | 'kind' | 'ref' | 'enteredAt'>
): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.enteredAt !== b.enteredAt) return a.enteredAt - b.enteredAt;
  if (a.kind !== b.kind) return a.kind === 'invoice' ? -1 : 1;
  return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0;
}

const METHOD_LABELS_AR: Record<string, string> = {
  cash: 'نقداً',
  bank_transfer: 'تحويل مصرفي',
  cheque: 'صك',
  card: 'بطاقة',
  other: 'أخرى',
};

interface DocRow {
  id: string;
  party_id: string | null;
  party_name: string | null;
  invoice_number: string | null;
  date: string | Date | null;
  net_total: string;
  created_at: string | Date;
}

/** Receivable/payable documents, optionally restricted to one party (matched by id, or by name when unlinked). */
async function loadDocuments(partyType: PartyType, party?: PartyRow): Promise<DocRow[]> {
  if (partyType === 'account') return [];
  const partyFilter = party
    ? partyType === 'customer'
      ? 'AND (customer_id = $2 OR (customer_id IS NULL AND btrim(customer_name) = btrim($3)))'
      : 'AND (supplier_id = $2 OR (supplier_id IS NULL AND btrim(supplier_name) = btrim($3)))'
    : '';
  if (partyType === 'customer') {
    const res = await txQuery<DocRow>(
      `SELECT id, customer_id AS party_id, customer_name AS party_name, NULL::text AS invoice_number,
              date, net_total::text, created_at
       FROM public.invoices WHERE type = $1 ${partyFilter}`,
      party ? [RECEIVABLE_INVOICE_TYPE, party.id, party.name] : [RECEIVABLE_INVOICE_TYPE]
    );
    return res.rows;
  }
  const res = await txQuery<DocRow>(
    `SELECT id, supplier_id AS party_id, supplier_name AS party_name, invoice_number,
            date, net_total::text, created_at
     FROM public.purchase_invoices WHERE COALESCE(status, 'completed') <> $1 ${partyFilter}`,
    party ? ['draft', party.id, party.name] : ['draft']
  );
  return res.rows;
}

/** Payments of one party: linked by id, or (older rows / unlinked invoices) by the party's exact name. */
async function loadPayments(partyType: PartyType, party?: PartyRow): Promise<PaymentRow[]> {
  const res = await txQuery<PaymentRow>(
    `SELECT * FROM public.payments WHERE party_type = $1 ${
      party ? 'AND (party_id = $2 OR (party_id IS NULL AND btrim(party_name) = btrim($3)))' : ''
    }`,
    party ? [partyType, party.id, party.name] : [partyType]
  );
  return res.rows;
}

function buildMovements(
  partyType: PartyType,
  docs: DocRow[],
  payments: PaymentRow[],
  allocationsByPayment: Map<string, PaymentAllocation[]> = new Map()
): Movement[] {
  const movements: Movement[] = [];
  for (const r of docs) {
    const date = toDateString(r.date) || toDateString(r.created_at as Date);
    const description =
      partyType === 'customer'
        ? 'فاتورة مبيعات'
        : r.invoice_number
          ? `فاتورة مشتريات رقم ${r.invoice_number}`
          : 'فاتورة مشتريات';
    movements.push({ date, kind: 'invoice', ref: r.id, description, amount: Number(r.net_total) || 0, enteredAt: new Date(r.created_at).getTime() });
  }
  for (const r of payments) {
    const p = mapPayment(r);
    const linked = p.invoiceId || p.purchaseInvoiceId;
    const method = METHOD_LABELS_AR[p.method] ?? p.method;
    if (partyType === 'account') {
      // General accounts: money paid out increases the balance (debit), money received decreases it.
      const detail = p.category || p.notes;
      movements.push({
        date: p.date,
        kind: 'payment',
        ref: p.id,
        description: `${p.direction === 'in' ? 'سند قبض' : 'سند صرف'} - ${method}${detail ? ` (${detail})` : ''}`,
        amount: p.direction === 'in' ? -p.amount : p.amount,
        enteredAt: new Date(p.createdAt).getTime(),
      });
      continue;
    }
    if (partyType === 'customer' && p.direction === 'out') {
      // A refund of a returned invoice: money paid back raises the balance again.
      movements.push({
        date: p.date,
        kind: 'payment',
        ref: p.id,
        description: `سند صرف - ${method} (ردّ قيمة الفاتورة المسترجعة ${p.returnedInvoiceId || ''})`,
        amount: p.amount,
        enteredAt: new Date(p.createdAt).getTime(),
      });
      continue;
    }
    const base = partyType === 'customer' ? 'سند قبض' : 'سند صرف';
    const spread = allocationsByPayment.get(p.id) ?? [];
    let target = linked ? ` (عن ${linked})` : ' (على الحساب)';
    if (spread.length > 0) {
      const ids = spread.map((a) => a.invoiceId || a.purchaseInvoiceId).join('، ');
      const left = round3(p.amount - spread.reduce((sum, a) => sum + a.amount, 0));
      target = ` (عن ${ids}${left > 0.0005 ? ` + ${left.toFixed(3)} على الحساب` : ''})`;
    }
    movements.push({
      date: p.date,
      kind: 'payment',
      ref: p.id,
      description: `${base} - ${method}${target}`,
      amount: -p.amount,
      enteredAt: new Date(p.createdAt).getTime(),
    });
  }
  movements.sort(compareMovements);
  return movements;
}

async function loadPartyMovements(partyType: PartyType, party: PartyRow): Promise<Movement[]> {
  const [docs, payments] = await Promise.all([loadDocuments(partyType, party), loadPayments(partyType, party)]);
  const allocations = await loadAllocations(payments.map((p) => p.id));
  return buildMovements(partyType, docs, payments, allocations);
}

export async function getPartyStatementInTx(opts: {
  partyType: PartyType;
  partyId: string;
  from?: string | null;
  to?: string | null;
}): Promise<PartyStatement> {
  const party = await loadParty(opts.partyType, opts.partyId);
  const movements = await loadPartyMovements(opts.partyType, party);
  const from = opts.from && /^\d{4}-\d{2}-\d{2}$/.test(opts.from) ? opts.from : null;
  const to = opts.to && /^\d{4}-\d{2}-\d{2}$/.test(opts.to) ? opts.to : null;
  const openingBalance = round3(Number(party.opening_balance) || 0);

  let running = openingBalance;
  const lines: StatementLine[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  for (const m of movements) {
    if (from && m.date < from) {
      running = round3(running + m.amount);
      continue;
    }
    if (to && m.date > to) continue;
    const debit = m.amount > 0 ? m.amount : 0;
    const credit = m.amount < 0 ? -m.amount : 0;
    totalDebit = round3(totalDebit + debit);
    totalCredit = round3(totalCredit + credit);
    lines.push({ date: m.date, kind: m.kind, ref: m.ref, description: m.description, debit, credit, balance: 0 });
  }
  const broughtForward = running;
  for (const line of lines) {
    running = round3(running + line.debit - line.credit);
    line.balance = running;
  }
  return {
    partyType: opts.partyType,
    partyId: party.id,
    partyName: party.name,
    from,
    to,
    openingBalance,
    broughtForward,
    lines,
    totalDebit,
    totalCredit,
    closingBalance: running,
    isCash: Boolean(party.is_cash),
  };
}

export type { AgingBuckets };

export interface PartyBalance {
  partyId: string;
  partyName: string;
  openingBalance: number;
  invoiced: number;
  paid: number;
  balance: number;
  aging: AgingBuckets;
  isCash: boolean;
}


export { computeAging };

/** Balances (and receivable/payable aging) for every customer or supplier with activity. */
export async function listPartyBalancesInTx(partyType: PartyType, asOf?: string): Promise<PartyBalance[]> {
  const table = PARTY_TABLES[partyType];
  const today = asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? asOf : toDateString(new Date());
  // The cash customer comes last, so it owns its name in the map below.
  const parties = await txQuery<PartyRow>(
    `SELECT id, name, opening_balance::text${cashColumn(partyType)} FROM public.${table}
     ORDER BY ${partyType === 'customer' ? 'is_cash, ' : ''}name`
  );
  // Two queries for all parties instead of two per party.
  const [allDocs, allPayments] = await Promise.all([loadDocuments(partyType), loadPayments(partyType)]);
  const idByName = new Map(parties.rows.map((p) => [p.name.trim(), p.id]));
  const docsByParty = new Map<string, DocRow[]>();
  for (const d of allDocs) {
    const owner = d.party_id || (d.party_name ? idByName.get(d.party_name.trim()) : undefined);
    if (!owner) continue;
    const list = docsByParty.get(owner);
    if (list) list.push(d);
    else docsByParty.set(owner, [d]);
  }
  const paymentsByParty = new Map<string, PaymentRow[]>();
  for (const p of allPayments) {
    const owner = p.party_id || (p.party_name ? idByName.get(p.party_name.trim()) : undefined);
    if (!owner) continue;
    const list = paymentsByParty.get(owner);
    if (list) list.push(p);
    else paymentsByParty.set(owner, [p]);
  }
  const result: PartyBalance[] = [];
  for (const party of parties.rows) {
    const movements = buildMovements(partyType, docsByParty.get(party.id) ?? [], paymentsByParty.get(party.id) ?? []);
    const opening = round3(Number(party.opening_balance) || 0);
    const docs = movements.filter((m) => m.kind === 'invoice').map((m) => ({ date: m.date, amount: m.amount }));
    const invoiced = round3(docs.reduce((s, d) => s + d.amount, 0));
    const paid = round3(movements.filter((m) => m.kind === 'payment').reduce((s, m) => s - m.amount, 0));
    const balance = round3(opening + invoiced - paid);
    if (!party.is_cash && opening === 0 && invoiced === 0 && paid === 0) continue;
    result.push({
      partyId: party.id,
      partyName: party.name,
      openingBalance: opening,
      invoiced,
      paid,
      balance,
      aging: computeAging(opening, docs, paid, today),
      isCash: Boolean(party.is_cash),
    });
  }
  return result.sort((a, b) => b.balance - a.balance);
}
