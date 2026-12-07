import { txQuery } from '../db/tenantContext';
import { computeAging, type AgingBuckets } from '../../src/config/payments';

/** Parties with an account statement. */
export type PartyType = 'customer' | 'supplier';
/** Any voucher party: 'other' covers expenses and other income with a free-text name. */
export type VoucherPartyType = PartyType | 'other';
export type PaymentDirection = 'in' | 'out';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'card' | 'other';

/** Sales invoices that create a receivable. Proforma and technician invoices never do. */
export const RECEIVABLE_INVOICE_TYPE = 'نهائية';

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
  };
}

interface PartyRow {
  id: string;
  name: string;
  opening_balance: string;
}

async function loadParty(partyType: PartyType, partyId: string): Promise<PartyRow> {
  const table = partyType === 'customer' ? 'customers' : 'suppliers';
  const res = await txQuery<PartyRow>(
    `SELECT id, name, opening_balance::text FROM public.${table} WHERE id = $1 LIMIT 1`,
    [partyId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new PaymentServiceError(
      404,
      'PARTY_NOT_FOUND',
      partyType === 'customer' ? 'لم يتم العثور على العميل المحدد.' : 'لم يتم العثور على المورد المحدد.'
    );
  }
  return row;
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
    partyId = inv.customer_id || partyId;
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
    partyId = inv.supplier_id || partyId;
    partyName = inv.supplier_name || '';
  } else {
    if (!partyId) {
      throw new PaymentServiceError(400, 'PARTY_REQUIRED', 'يرجى تحديد العميل أو المورد أو الفاتورة.');
    }
  }

  if (partyId && input.partyType !== 'other') {
    const party = await loadParty(input.partyType, partyId).catch((err: unknown) => {
      // An invoice may reference a customer that was later deleted; keep the invoice's name in that case.
      if (invoiceId || purchaseInvoiceId) return null;
      throw err;
    });
    if (party) partyName = party.name;
  }

  const id = await nextPaymentId(input.tenantId, direction, date);
  const res = await txQuery<PaymentRow>(
    `INSERT INTO public.payments (
       tenant_id, id, party_type, direction, category, party_id, party_name, invoice_id, purchase_invoice_id,
       amount, method, reference, date, notes, created_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     RETURNING *`,
    [
      input.tenantId, id, input.partyType, direction, category, partyId, partyName, invoiceId, purchaseInvoiceId,
      amount, input.method, input.reference?.trim() || null, date, input.notes?.trim() || null, input.createdBy,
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
  return res.rows.map(mapPayment);
}

export async function deletePaymentInTx(id: string): Promise<PaymentView> {
  const res = await txQuery<PaymentRow>('DELETE FROM public.payments WHERE id = $1 RETURNING *', [id]);
  if (!res.rows[0]) {
    throw new PaymentServiceError(404, 'PAYMENT_NOT_FOUND', 'لم يتم العثور على الدفعة.');
  }
  return mapPayment(res.rows[0]);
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
  /** Account balance (customers/suppliers) including every movement up to the payment date. */
  accountBalance: number | null;
}

export async function getPaymentReceiptInTx(id: string): Promise<PaymentReceiptView> {
  const res = await txQuery<PaymentRow>('SELECT * FROM public.payments WHERE id = $1', [id]);
  const row = res.rows[0];
  if (!row) throw new PaymentServiceError(404, 'PAYMENT_NOT_FOUND', 'لم يتم العثور على الدفعة.');
  const payment = mapPayment(row);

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
    const prior = await txQuery<{ total: string | null }>(
      `SELECT SUM(amount)::text AS total FROM public.payments
       WHERE ${isSales ? 'invoice_id' : 'purchase_invoice_id'} = $1
         AND (created_at, id) < ($2::timestamptz, $3)`,
      [docId, row.created_at, row.id]
    );
    const doc = docRes.rows[0];
    if (doc) {
      const netTotal = round3(Number(doc.net_total) || 0);
      const paidBefore = round3(Number(prior.rows[0]?.total) || 0);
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

  let partyPhone: string | null = null;
  let accountBalance: number | null = null;
  if (payment.partyId && (payment.partyType === 'customer' || payment.partyType === 'supplier')) {
    const table = payment.partyType === 'customer' ? 'customers' : 'suppliers';
    const phoneRes = await txQuery<{ phone: string | null }>(`SELECT phone FROM public.${table} WHERE id = $1`, [payment.partyId]);
    partyPhone = phoneRes.rows[0]?.phone || null;
    if (phoneRes.rows[0]) {
      const statement = await getPartyStatementInTx({ partyType: payment.partyType, partyId: payment.partyId, to: payment.date });
      accountBalance = statement.closingBalance;
    }
  }
  return { payment, partyPhone, document, accountBalance };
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
}

interface Movement {
  date: string;
  kind: 'invoice' | 'payment';
  ref: string;
  description: string;
  /** Positive amounts raise what the party owes us (customer) / what we owe them (supplier). */
  amount: number;
  sortKey: string;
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
  const partyFilter = party
    ? partyType === 'customer'
      ? 'AND (customer_id = $2 OR (customer_id IS NULL AND customer_name = $3))'
      : 'AND (supplier_id = $2 OR (supplier_id IS NULL AND supplier_name = $3))'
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

async function loadPayments(partyType: PartyType, partyId?: string): Promise<PaymentRow[]> {
  const res = await txQuery<PaymentRow>(
    `SELECT * FROM public.payments WHERE party_type = $1 ${partyId ? 'AND party_id = $2' : ''}`,
    partyId ? [partyType, partyId] : [partyType]
  );
  return res.rows;
}

function buildMovements(partyType: PartyType, docs: DocRow[], payments: PaymentRow[]): Movement[] {
  const movements: Movement[] = [];
  for (const r of docs) {
    const date = toDateString(r.date) || toDateString(r.created_at as Date);
    const description =
      partyType === 'customer'
        ? 'فاتورة مبيعات'
        : r.invoice_number
          ? `فاتورة مشتريات رقم ${r.invoice_number}`
          : 'فاتورة مشتريات';
    movements.push({ date, kind: 'invoice', ref: r.id, description, amount: Number(r.net_total) || 0, sortKey: `${date}|0|${r.id}` });
  }
  for (const r of payments) {
    const p = mapPayment(r);
    const linked = p.invoiceId || p.purchaseInvoiceId;
    const base = partyType === 'customer' ? 'سند قبض' : 'سند صرف';
    movements.push({
      date: p.date,
      kind: 'payment',
      ref: p.id,
      description: `${base} - ${METHOD_LABELS_AR[p.method] ?? p.method}${linked ? ` (عن ${linked})` : ' (على الحساب)'}`,
      amount: -p.amount,
      sortKey: `${p.date}|1|${p.createdAt}`,
    });
  }
  movements.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  return movements;
}

async function loadPartyMovements(partyType: PartyType, party: PartyRow): Promise<Movement[]> {
  const [docs, payments] = await Promise.all([loadDocuments(partyType, party), loadPayments(partyType, party.id)]);
  return buildMovements(partyType, docs, payments);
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
}


export { computeAging };

/** Balances (and receivable/payable aging) for every customer or supplier with activity. */
export async function listPartyBalancesInTx(partyType: PartyType, asOf?: string): Promise<PartyBalance[]> {
  const table = partyType === 'customer' ? 'customers' : 'suppliers';
  const today = asOf && /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? asOf : toDateString(new Date());
  const parties = await txQuery<PartyRow>(`SELECT id, name, opening_balance::text FROM public.${table} ORDER BY name`);
  // Two queries for all parties instead of two per party.
  const [allDocs, allPayments] = await Promise.all([loadDocuments(partyType), loadPayments(partyType)]);
  const idByName = new Map(parties.rows.map((p) => [p.name, p.id]));
  const docsByParty = new Map<string, DocRow[]>();
  for (const d of allDocs) {
    const owner = d.party_id || (d.party_name ? idByName.get(d.party_name) : undefined);
    if (!owner) continue;
    const list = docsByParty.get(owner);
    if (list) list.push(d);
    else docsByParty.set(owner, [d]);
  }
  const paymentsByParty = new Map<string, PaymentRow[]>();
  for (const p of allPayments) {
    if (!p.party_id) continue;
    const list = paymentsByParty.get(p.party_id);
    if (list) list.push(p);
    else paymentsByParty.set(p.party_id, [p]);
  }
  const result: PartyBalance[] = [];
  for (const party of parties.rows) {
    const movements = buildMovements(partyType, docsByParty.get(party.id) ?? [], paymentsByParty.get(party.id) ?? []);
    const opening = round3(Number(party.opening_balance) || 0);
    const docs = movements.filter((m) => m.kind === 'invoice').map((m) => ({ date: m.date, amount: m.amount }));
    const invoiced = round3(docs.reduce((s, d) => s + d.amount, 0));
    const paid = round3(movements.filter((m) => m.kind === 'payment').reduce((s, m) => s - m.amount, 0));
    const balance = round3(opening + invoiced - paid);
    if (opening === 0 && invoiced === 0 && paid === 0) continue;
    result.push({
      partyId: party.id,
      partyName: party.name,
      openingBalance: opening,
      invoiced,
      paid,
      balance,
      aging: computeAging(opening, docs, paid, today),
    });
  }
  return result.sort((a, b) => b.balance - a.balance);
}
