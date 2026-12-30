import {
  computeOpenOrderTotals,
  lineUnit,
  normalizeMarkupPercent,
  OPEN_ORDER_LINE_KINDS,
  round3,
  type OpenOrderLine,
  type OpenOrderTotals,
} from '../../src/config/openWorkOrder';
import { normalizeMaterialId } from '../../src/config/compositeMaterials';
import { syncOpenOrderInTx } from './inventoryDocuments';
import { generateNextIdInTx } from '../db/repos/idGeneratorRepo';
import { upsertCollection } from '../db/repos/collectionRepo';
import { txQuery } from '../db/tenantContext';
import {
  applyStoredCreditForDocumentsInTx,
  createPaymentInTx,
  RECEIVABLE_INVOICE_TYPE,
  type PaymentMethod,
  type PaymentView,
} from './paymentService';

/** Open work orders (أمر عمل مفتوح): see migration 041. Every function runs inside the tenant transaction. */

export class OpenWorkOrderError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'OpenWorkOrderError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface OpenWorkOrderPayment {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

export interface OpenWorkOrderView {
  id: string;
  title: string;
  customerId: string;
  customerName: string;
  site: string;
  startDate: string | null;
  deliveryDate: string | null;
  notes: string;
  markupPercent: number;
  budget: number | null;
  /** Where its materials leave from; null is the main warehouse. */
  warehouseId: string | null;
  lines: OpenOrderLine[];
  status: 'open' | 'closed';
  invoiceId: string | null;
  closedAt: string | null;
  closedBy: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  totals: OpenOrderTotals;
  payments: OpenWorkOrderPayment[];
}

export interface OpenWorkOrderInput {
  title: string;
  customerId: string;
  site?: string | null;
  startDate?: string | null;
  deliveryDate?: string | null;
  notes?: string | null;
  markupPercent?: number | null;
  budget?: number | null;
  /** Not sent by a page opened before warehouses: the stored one stays. */
  warehouseId?: string | null;
  lines?: OpenOrderLine[];
}

interface Changed {
  order: OpenWorkOrderView;
  stockChanged: boolean;
}

interface OrderRow {
  id: string;
  title: string;
  customer_id: string;
  customer_name: string;
  site: string;
  start_date: string | Date | null;
  delivery_date: string | Date | null;
  notes: string;
  markup_percent: string;
  budget: string | null;
  warehouse_id: string | null;
  lines: unknown;
  status: 'open' | 'closed';
  invoice_id: string | null;
  closed_at: string | Date | null;
  closed_by: string | null;
  created_by: string;
  created_at: string | Date;
  updated_at: string | Date;
}

interface PaymentRow {
  id: string;
  open_work_order_id: string;
  date: string | Date;
  amount: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateOnly = (v: string | Date | null | undefined): string | null => {
  if (!v) return null;
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  return String(v).slice(0, 10);
};
const isoTime = (v: string | Date | null | undefined): string | null =>
  !v ? null : v instanceof Date ? v.toISOString() : String(v);
/** The server's day, as receipts use (the UTC date is yesterday after midnight in Libya). */
const localDay = (): string => dateOnly(new Date()) as string;

function cleanLines(raw: unknown): OpenOrderLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((l, i) => {
    const r = (l ?? {}) as Record<string, unknown>;
    const kind = OPEN_ORDER_LINE_KINDS.includes(r.kind as OpenOrderLine['kind']) ? (r.kind as OpenOrderLine['kind']) : 'other';
    return {
      id: typeof r.id === 'string' && r.id ? r.id : `L${i + 1}`,
      date: typeof r.date === 'string' ? r.date.slice(0, 10) : '',
      kind,
      desc: typeof r.desc === 'string' ? r.desc : '',
      ...(normalizeMaterialId(r.materialId) ? { materialId: normalizeMaterialId(r.materialId) } : {}),
      qty: Number(r.qty) || 0,
      unit: lineUnit(r.unit),
      unitCost: round3(Number(r.unitCost) || 0),
    };
  });
}

function mapPayment(r: PaymentRow): OpenWorkOrderPayment {
  return {
    id: r.id,
    date: dateOnly(r.date) ?? '',
    amount: Number(r.amount) || 0,
    method: r.method,
    reference: r.reference,
    notes: r.notes,
  };
}

function mapOrder(r: OrderRow, payments: OpenWorkOrderPayment[]): OpenWorkOrderView {
  const lines = cleanLines(r.lines);
  const markupPercent = normalizeMarkupPercent(r.markup_percent);
  const paid = payments.reduce((s, p) => round3(s + p.amount), 0);
  return {
    id: r.id,
    title: r.title,
    customerId: r.customer_id,
    customerName: r.customer_name,
    site: r.site,
    startDate: dateOnly(r.start_date),
    deliveryDate: dateOnly(r.delivery_date),
    notes: r.notes,
    markupPercent,
    budget: r.budget === null ? null : Number(r.budget),
    warehouseId: r.warehouse_id,
    lines,
    status: r.status,
    invoiceId: r.invoice_id,
    closedAt: isoTime(r.closed_at),
    closedBy: r.closed_by,
    createdBy: r.created_by,
    createdAt: isoTime(r.created_at) ?? '',
    updatedAt: isoTime(r.updated_at) ?? '',
    totals: computeOpenOrderTotals(lines, markupPercent, paid),
    payments,
  };
}

async function loadPayments(ids: string[]): Promise<Map<string, OpenWorkOrderPayment[]>> {
  const map = new Map<string, OpenWorkOrderPayment[]>();
  if (ids.length === 0) return map;
  const res = await txQuery<PaymentRow>(
    `SELECT id, open_work_order_id, date, amount::text, method, reference, notes
     FROM public.payments WHERE open_work_order_id = ANY($1::text[]) AND direction = 'in'
     ORDER BY date, created_at, id`,
    [ids]
  );
  for (const row of res.rows) {
    const list = map.get(row.open_work_order_id) ?? [];
    list.push(mapPayment(row));
    map.set(row.open_work_order_id, list);
  }
  return map;
}

async function loadOrderRow(id: string, lock = false): Promise<OrderRow> {
  const res = await txQuery<OrderRow>(
    `SELECT * FROM public.open_work_orders WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [id]
  );
  const row = res.rows[0];
  if (!row) throw new OpenWorkOrderError(404, 'OPEN_ORDER_NOT_FOUND', 'لم يتم العثور على أمر العمل.');
  return row;
}

async function loadOpenOrderForChange(id: string): Promise<OrderRow> {
  const row = await loadOrderRow(id, true);
  if (row.status !== 'open') {
    throw new OpenWorkOrderError(409, 'OPEN_ORDER_CLOSED', 'أمر العمل مغلق ولا يمكن تعديله.');
  }
  return row;
}

async function loadCustomer(id: string): Promise<{ id: string; name: string }> {
  const res = await txQuery<{ id: string; name: string }>('SELECT id, name FROM public.customers WHERE id = $1', [id]);
  const row = res.rows[0];
  if (!row) throw new OpenWorkOrderError(400, 'CUSTOMER_NOT_FOUND', 'يرجى اختيار عميل مسجل.');
  return row;
}

async function nextOrderId(tenantId: string): Promise<string> {
  const res = await txQuery<{ current_value: string }>(
    `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
     VALUES ($1, 'open_work_order', 1, NOW())
     ON CONFLICT (tenant_id, counter_key)
     DO UPDATE SET current_value = public.tenant_counters.current_value + 1, updated_at = NOW()
     RETURNING current_value::text`,
    [tenantId]
  );
  const seq = Number(res.rows[0]?.current_value) || 1;
  return `OWO-${localDay().slice(0, 4)}-${String(seq).padStart(4, '0')}`;
}

export async function getOpenWorkOrderInTx(id: string): Promise<OpenWorkOrderView> {
  const row = await loadOrderRow(id);
  const payments = await loadPayments([row.id]);
  return mapOrder(row, payments.get(row.id) ?? []);
}

export async function listOpenWorkOrdersInTx(): Promise<OpenWorkOrderView[]> {
  const res = await txQuery<OrderRow>(
    `SELECT * FROM public.open_work_orders ORDER BY (status = 'open') DESC, created_at DESC, id DESC LIMIT 1000`
  );
  const payments = await loadPayments(res.rows.map((r) => r.id));
  return res.rows.map((r) => mapOrder(r, payments.get(r.id) ?? []));
}

export async function createOpenWorkOrderInTx(input: {
  tenantId: string;
  createdBy: string;
  order: OpenWorkOrderInput;
}): Promise<Changed> {
  const customer = await loadCustomer(input.order.customerId);
  const id = await nextOrderId(input.tenantId);
  const lines = cleanLines(input.order.lines ?? []);
  await txQuery(
    `INSERT INTO public.open_work_orders (
       tenant_id, id, title, customer_id, customer_name, site, start_date, delivery_date, notes,
       markup_percent, lines, created_by, budget, warehouse_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14)`,
    [
      input.tenantId, id, input.order.title.trim(), customer.id, customer.name, input.order.site?.trim() || '',
      input.order.startDate || null, input.order.deliveryDate || null, input.order.notes?.trim() || '',
      normalizeMarkupPercent(input.order.markupPercent ?? 20), JSON.stringify(lines), input.createdBy,
      input.order.budget ?? null, input.order.warehouseId || null,
    ]
  );
  const stockChanged = await syncOpenOrderInTx(id, input.createdBy);
  return { order: await getOpenWorkOrderInTx(id), stockChanged };
}

export async function updateOpenWorkOrderInTx(id: string, order: OpenWorkOrderInput, by: string): Promise<Changed> {
  const row = await loadOpenOrderForChange(id);
  let customer = { id: row.customer_id, name: row.customer_name };
  if (order.customerId !== row.customer_id) {
    // Receipts already taken belong to the first customer's account: the order cannot move to someone else.
    const taken = await loadPayments([id]);
    if ((taken.get(id) ?? []).length > 0) {
      throw new OpenWorkOrderError(409, 'CUSTOMER_LOCKED', 'لا يمكن تغيير العميل بعد تسجيل دفعات على الأمر.');
    }
    customer = await loadCustomer(order.customerId);
  }
  const lines = cleanLines(order.lines ?? []);
  await txQuery(
    `UPDATE public.open_work_orders SET
       title = $2, customer_id = $3, customer_name = $4, site = $5, start_date = $6, delivery_date = $7,
       notes = $8, markup_percent = $9, lines = $10::jsonb, budget = $11, warehouse_id = $12, updated_at = NOW()
     WHERE id = $1`,
    [
      id, order.title.trim(), customer.id, customer.name, order.site?.trim() || '', order.startDate || null,
      order.deliveryDate || null, order.notes?.trim() || '', normalizeMarkupPercent(order.markupPercent ?? 20),
      JSON.stringify(lines), order.budget ?? null,
      order.warehouseId === undefined ? row.warehouse_id : order.warehouseId || null,
    ]
  );
  const stockChanged = await syncOpenOrderInTx(id, by, row.lines);
  return { order: await getOpenWorkOrderInTx(id), stockChanged };
}

/** True when it gave materials back to stock. */
export async function deleteOpenWorkOrderInTx(id: string, by: string): Promise<boolean> {
  await loadOpenOrderForChange(id);
  const taken = await loadPayments([id]);
  if ((taken.get(id) ?? []).length > 0) {
    throw new OpenWorkOrderError(409, 'OPEN_ORDER_HAS_PAYMENTS', 'احذف دفعات الأمر من صفحة الدفعات أولاً، ثم احذف الأمر.');
  }
  const production = await txQuery('SELECT 1 FROM public.invoices WHERE open_work_order_id = $1 LIMIT 1', [id]);
  if (production.rows.length > 0) {
    throw new OpenWorkOrderError(409, 'OPEN_ORDER_HAS_PRODUCTION_INVOICES', 'احذف فواتير الإنتاجية المرتبطة بالأمر أو فك ربطها أولاً.');
  }
  await txQuery('DELETE FROM public.open_work_orders WHERE id = $1', [id]);
  return syncOpenOrderInTx(id, by);
}

export async function addOpenWorkOrderPaymentInTx(input: {
  tenantId: string;
  orderId: string;
  createdBy: string;
  amount: number;
  method: PaymentMethod;
  reference?: string | null;
  date?: string | null;
  notes?: string | null;
}): Promise<{ order: OpenWorkOrderView; payment: PaymentView }> {
  const row = await loadOpenOrderForChange(input.orderId);
  const payment = await createPaymentInTx({
    tenantId: input.tenantId,
    partyType: 'customer',
    partyId: row.customer_id,
    amount: input.amount,
    method: input.method,
    reference: input.reference ?? null,
    date: input.date ?? localDay(),
    notes: [`أمر عمل ${row.id}`, input.notes?.trim() || ''].filter(Boolean).join(' — '),
    createdBy: input.createdBy,
    openWorkOrderId: row.id,
  });
  return { order: await getOpenWorkOrderInTx(row.id), payment };
}

/**
 * Issues the order's final invoice (one line: the job and its final value), moves its receipts onto that invoice
 * and locks the order. Receipts above the amount due are refused: the user deletes or lowers one first.
 */
export async function closeOpenWorkOrderInTx(input: {
  tenantId: string;
  orderId: string;
  closedBy: { id: string; name: string };
}): Promise<{ order: OpenWorkOrderView; invoiceId: string }> {
  const row = await loadOpenOrderForChange(input.orderId);
  const current = mapOrder(row, (await loadPayments([row.id])).get(row.id) ?? []);
  if (current.totals.due <= 0) {
    throw new OpenWorkOrderError(400, 'OPEN_ORDER_EMPTY', 'أضف بنود التكلفة قبل إغلاق الأمر.');
  }
  if (current.totals.paid > current.totals.due + 0.0005) {
    throw new OpenWorkOrderError(
      409,
      'OPEN_ORDER_OVERPAID',
      `المدفوع (${current.totals.paid.toFixed(3)}) أكبر من قيمة الأمر (${current.totals.due.toFixed(3)}).`
    );
  }

  const invoiceDate = localDay();
  const { id: invoiceId } = await generateNextIdInTx({ type: 'invF', customerName: row.customer_name });
  const due = current.totals.due;
  // The customer's invoice names the job and its final value; the cost lines stay on the order.
  const items = [
    {
      id: `${row.id}-1`,
      desc: row.title,
      isCustom: true,
      unit: 'بند',
      qty: 1,
      // The invoice screen and its print read the quantity from here.
      requestedQty: 1,
      unitPrice: due,
      sellPrice: due,
      total: due,
    },
  ];
  const notes = [`أمر عمل مفتوح ${row.id}`, row.site ? `الموقع: ${row.site}` : '', row.notes].filter(Boolean).join('\n');
  await upsertCollection('invoices', [
    {
      id: invoiceId,
      date: invoiceDate,
      customerName: row.customer_name,
      customerId: row.customer_id,
      type: RECEIVABLE_INVOICE_TYPE,
      items,
      total: due,
      discount: 0,
      discountType: 'fixed',
      discountValue: 0,
      netTotal: due,
      notes,
      terms: null,
      createdBy: { id: input.closedBy.id, name: input.closedBy.name, displayName: input.closedBy.name },
      attachments: [],
      sourceProformaId: null,
      convertedTo: [],
      source: 'open_work_order',
    },
  ]);

  // The trigger on payments recomputes the invoice's paid amount from these rows.
  await txQuery(
    `UPDATE public.payments SET invoice_id = $2, updated_at = NOW()
     WHERE open_work_order_id = $1 AND invoice_id IS NULL AND direction = 'in'`,
    [row.id, invoiceId]
  );
  // Anything still owed is settled by stored credit of the customer, as for an invoice saved in the editor.
  await applyStoredCreditForDocumentsInTx(input.tenantId, 'invoices', [
    { id: invoiceId, customerId: row.customer_id, customerName: row.customer_name },
  ]);

  await txQuery(
    `UPDATE public.open_work_orders
     SET status = 'closed', invoice_id = $2, closed_at = NOW(), closed_by = $3, updated_at = NOW()
     WHERE id = $1`,
    [row.id, invoiceId, input.closedBy.name]
  );
  return { order: await getOpenWorkOrderInTx(row.id), invoiceId };
}
