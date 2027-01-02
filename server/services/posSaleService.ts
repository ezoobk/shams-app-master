import { isBatchLine, readyQtyOf, soldProductName } from '../../src/config/productionBatch';
import { soldPiecesInTx } from './batchLimits';
import { normalizePriceTiers } from '../../src/config/linePricing';
import {
  checkPosSaleRules,
  computePosTotals,
  normalizePosSettings,
  POS_CASH_CUSTOMER_NAME,
  POS_INVOICE_SOURCE,
  resolvePosLayoutForUser,
  type PosDaySummary,
  type PosSaleInput,
  type PosSaleLine,
  type PosPaymentMethod,
  type PosSalePermissions,
} from '../../src/config/posSale';
import { generateNextIdInTx } from '../db/repos/idGeneratorRepo';
import { upsertCollection } from '../db/repos/collectionRepo';
import { txQuery } from '../db/tenantContext';
import { syncInvoiceInTx } from './inventoryDocuments';
import { lockStockInTx } from './inventoryLedger';
import {
  applyStoredCreditForDocumentsInTx,
  createPaymentInTx,
  listPaymentsInTx,
  type PaymentView,
} from './paymentService';

/**
 * Quick sale (`POST /api/pos/sales`): one transaction makes the final invoice, a receipt voucher per
 * payment method allocated to it, and marks sold serial numbers, so a failure leaves nothing half-done.
 * Design: docs/design/quick-sale-pos.md
 */

export class PosSaleError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'PosSaleError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface PosSeller {
  id: string;
  name: string;
  permissions: PosSalePermissions;
}

export interface PosSaleResult {
  /** True when this clientSaleId was already sold: the first invoice is returned, nothing new is made. */
  duplicate: boolean;
  invoice: Record<string, unknown>;
  payments: PaymentView[];
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Notes of the voucher that keeps a registered customer's excess; the day summary counts it in the till. */
const POS_EXCESS_NOTE = 'البيع السريع: زيادة على الفاتورة';

function localTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface MaterialRow {
  id: string;
  name: string;
  default_price: string | null;
  unit: string | null;
  unit_code: string | null;
  price_tiers: unknown;
}

interface WorkOrderItemJson {
  serialNumber?: string;
  status?: string;
  mfgStatus?: string;
  sellPrice?: number | string;
  desc?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  [key: string]: unknown;
}

async function loadInvoice(id: string): Promise<Record<string, unknown> | null> {
  const res = await txQuery<Record<string, unknown>>(
    `SELECT id, date, customer_name AS "customerName", customer_id AS "customerId", type, items,
            total::float8 AS total, discount::float8 AS discount, discount_type AS "discountType",
            discount_value::float8 AS "discountValue", net_total::float8 AS "netTotal",
            paid_amount::float8 AS "paidAmount", notes, created_by AS "createdBy", source
     FROM public.invoices WHERE id = $1`,
    [id]
  );
  return res.rows[0] ?? null;
}

async function loadSettingsFor(userId: string) {
  const res = await txQuery<{ id: string; is_default: boolean; assigned_user_ids: unknown; order_index: number; settings: unknown }>(
    'SELECT id, is_default, assigned_user_ids, order_index, settings FROM public.pos_layouts'
  );
  const layout = resolvePosLayoutForUser(
    res.rows.map((r) => ({
      id: r.id,
      isDefault: r.is_default,
      assignedUserIds: Array.isArray(r.assigned_user_ids) ? r.assigned_user_ids.map(String) : [],
      orderIndex: r.order_index,
      settings: r.settings,
    })),
    userId
  );
  return normalizePosSettings(layout?.settings);
}

/** Locks the work orders holding the given serial numbers and checks each is ready and unsold. */
async function loadSellableProducts(wanted: ReadonlyMap<string, number>) {
  const found = new Map<string, { woId: string; item: WorkOrderItemJson }>();
  const orders = new Map<string, WorkOrderItemJson[]>();
  for (const [sn, qty] of wanted) {
    const res = await txQuery<{ id: string; items: WorkOrderItemJson[] }>(
      `SELECT id, items FROM public.work_orders WHERE items @> $1::jsonb FOR UPDATE`,
      [JSON.stringify([{ serialNumber: sn }])]
    );
    const row = res.rows[0];
    const item = row?.items?.find((it) => String(it?.serialNumber ?? '') === sn);
    if (!row || !item) throw new PosSaleError(404, 'PRODUCT_NOT_FOUND', `لم يتم العثور على المنتج ${sn}.`);
    if (isBatchLine(item)) {
      // Counted behind the order's lock, so two cashiers cannot sell the same pieces.
      const left = Math.max(0, readyQtyOf(item) - ((await soldPiecesInTx([sn])).get(sn) ?? 0));
      if (!Number.isInteger(qty) || qty < 1) throw new PosSaleError(400, 'INVALID_QTY', `كمية المنتج ${sn} يجب أن تكون عدداً صحيحاً.`);
      if (qty > left) throw new PosSaleError(409, 'PRODUCT_NOT_READY', `المتاح للبيع من الدفعة ${sn} الآن ${left} فقط.`);
      found.set(sn, { woId: row.id, item });
      continue;
    }
    const ready = item.mfgStatus === 'جاهز' || item.status === 'جاهز';
    if (item.status === 'مباع') throw new PosSaleError(409, 'PRODUCT_SOLD', `المنتج ${sn} مباع.`);
    if (!ready) throw new PosSaleError(409, 'PRODUCT_NOT_READY', `المنتج ${sn} لم يكتمل تصنيعه.`);
    const invoiced = await txQuery(
      `SELECT 1 FROM public.invoices
       WHERE type = 'نهائية' AND (items @> $1::jsonb OR items @> $2::jsonb) LIMIT 1`,
      [JSON.stringify([{ serialNumber: sn }]), JSON.stringify([{ serialNumbers: [sn] }])]
    );
    if ((invoiced.rowCount ?? 0) > 0) throw new PosSaleError(409, 'PRODUCT_SOLD', `المنتج ${sn} في فاتورة نهائية أخرى.`);
    found.set(sn, { woId: row.id, item });
    orders.set(row.id, orders.get(row.id) ?? row.items);
  }
  return { found, orders };
}

/** The price a line has before any edit: the material's tier or default price, the product's sell price. */
function catalogPriceOf(
  line: PosSaleLine,
  materials: Map<string, MaterialRow>,
  products: Map<string, { item: WorkOrderItemJson }>
): number | null {
  if (line.kind === 'material') {
    const mat = materials.get(String(line.materialId ?? ''));
    if (!mat) return null;
    const tiers = normalizePriceTiers(mat.price_tiers);
    const tier = line.priceTier ? tiers.find((t) => t.name === line.priceTier) : undefined;
    return tier ? tier.price : Number(mat.default_price) || 0;
  }
  if (line.kind === 'product') {
    const p = products.get(String(line.serialNumber ?? ''));
    return p ? Number(p.item.sellPrice) || 0 : null;
  }
  return null;
}

export async function createPosSaleInTx(params: {
  tenantId: string;
  seller: PosSeller;
  input: PosSaleInput;
}): Promise<PosSaleResult> {
  const { tenantId, seller } = params;
  let input = params.input;

  // Idempotency: claim the browser's sale id first; a repeat gets the invoice the first attempt made.
  const claim = await txQuery(
    `INSERT INTO public.pos_sales (tenant_id, client_sale_id, created_by) VALUES ($1, $2, $3)
     ON CONFLICT (tenant_id, client_sale_id) DO NOTHING`,
    [tenantId, input.clientSaleId, seller.name]
  );
  if ((claim.rowCount ?? 0) === 0) {
    const prior = await txQuery<{ invoice_id: string | null }>(
      'SELECT invoice_id FROM public.pos_sales WHERE client_sale_id = $1',
      [input.clientSaleId]
    );
    const invoiceId = prior.rows[0]?.invoice_id;
    const invoice = invoiceId ? await loadInvoice(invoiceId) : null;
    if (!invoice) throw new PosSaleError(409, 'SALE_IN_PROGRESS', 'هذا البيع قيد الحفظ. انتظر لحظة ثم تحقق من سجل الصادر.');
    return { duplicate: true, invoice, payments: await listPaymentsInTx({ invoiceId: invoiceId ?? undefined }) };
  }

  // Customer: a registered one, or a cash sale with an optional name/phone for the receipt only.
  let customerId: string | null = null;
  let customerName = POS_CASH_CUSTOMER_NAME;
  if (input.customer.id) {
    const res = await txQuery<{ id: string; name: string; is_cash: boolean }>(
      'SELECT id, name, is_cash FROM public.customers WHERE id = $1',
      [input.customer.id]
    );
    if (!res.rows[0]) throw new PosSaleError(404, 'CUSTOMER_NOT_FOUND', 'لم يتم العثور على العميل.');
    // Picking the cash customer is a cash sale: paid in full, nothing on account.
    if (res.rows[0].is_cash) {
      input = { ...input, customer: { ...input.customer, id: null } };
    } else {
      customerId = res.rows[0].id;
      customerName = res.rows[0].name;
    }
  }

  const materialIds = [...new Set(input.lines.filter((l) => l.kind === 'material').map((l) => String(l.materialId ?? '')))];
  const matRes = materialIds.length
    ? await txQuery<MaterialRow>(
        'SELECT id, name, default_price::text, unit, unit_code, price_tiers FROM public.master_materials WHERE id = ANY($1::text[])',
        [materialIds]
      )
    : { rows: [] as MaterialRow[] };
  const materials = new Map(matRes.rows.map((m) => [m.id, m]));
  const missing = materialIds.find((id) => !materials.has(id));
  if (missing !== undefined) throw new PosSaleError(404, 'MATERIAL_NOT_FOUND', 'إحدى المواد لم تعد موجودة. حدّث الصفحة.');

  const serials = input.lines.filter((l) => l.kind === 'product').map((l) => String(l.serialNumber ?? '').trim());
  if (serials.some((sn) => !sn)) throw new PosSaleError(400, 'SERIAL_REQUIRED', 'المنتج الجاهز يحتاج رقماً تسلسلياً.');
  if (new Set(serials).size !== serials.length) throw new PosSaleError(400, 'DUPLICATE_SERIAL', 'المنتج نفسه مكرر في السلة.');
  const { found: products, orders } = await loadSellableProducts(
    new Map(input.lines.filter((l) => l.kind === 'product').map((l) => [String(l.serialNumber ?? '').trim(), Number(l.qty)]))
  );

  const totals = computePosTotals(input.lines, input.discountType, input.discountValue);
  const violation = checkPosSaleRules({
    input,
    totals,
    settings: await loadSettingsFor(seller.id),
    can: seller.permissions,
    catalogPrices: input.lines.map((l) => catalogPriceOf(l, materials, products)),
    batchLines: input.lines.map((l) => isBatchLine(products.get(String(l.serialNumber ?? '').trim())?.item)),
  });
  if (violation) throw new PosSaleError(violation.code.endsWith('_DENIED') ? 403 : 400, violation.code, violation.message);

  const items = input.lines.map((line) => {
    const qty = Number(line.qty);
    const price = round3(Number(line.unitPrice));
    const base = {
      desc: line.desc.trim(),
      notes: line.notes?.trim() || '',
      requestedQty: qty,
      sellPrice: price,
      total: round3(qty * price),
    };
    if (line.kind === 'material') {
      const mat = materials.get(String(line.materialId))!;
      return {
        ...base,
        isMaterial: true,
        materialId: mat.id,
        unit: line.unit || mat.unit || 'قطعة',
        unitCode: line.unitCode ?? mat.unit_code ?? null,
        ...(line.priceTier ? { priceTier: line.priceTier } : {}),
        ...(Array.isArray(line.dimensions) && line.dimensions.length > 0 ? { dimensions: line.dimensions } : {}),
      };
    }
    if (line.kind === 'product') {
      const { woId, item } = products.get(String(line.serialNumber))!;
      return {
        ...base,
        desc: base.desc || String(item.desc ?? ''),
        serialNumber: String(line.serialNumber),
        woId,
        chassis: item.chassis,
        length: item.length,
        width: item.width,
        height: item.height,
        unit: 'قطعة',
        ...(isBatchLine(item) ? { batchQty: item.batchQty } : {}),
      };
    }
    return { ...base, isCustom: true, unit: line.unit || 'بند' };
  });

  // A cash sale's typed name and phone go on the invoice notes (and receipt), never into a customer record.
  const receiptFor = !customerId
    ? [input.customer.name?.trim(), input.customer.phone?.trim()].filter(Boolean).join(' — ')
    : '';
  const notes = [receiptFor ? `الزبون: ${receiptFor}` : '', input.notes?.trim() || ''].filter(Boolean).join('\n');

  // The server's day, as receipt vouchers use: the UTC date would put a sale after midnight on the day before.
  const saleDate = localDay();
  const { id: invoiceId } = await generateNextIdInTx({ type: 'invF', customerName });
  const invoice = {
    id: invoiceId,
    date: saleDate,
    customerName,
    customerId,
    type: 'نهائية',
    items,
    total: totals.subtotal,
    discount: totals.discount,
    discountType: input.discountType,
    discountValue: Number(input.discountValue) || 0,
    netTotal: totals.netTotal,
    notes: notes || null,
    terms: null,
    createdBy: { id: seller.id, name: seller.name, displayName: seller.name },
    attachments: [],
    sourceProformaId: null,
    warehouseId: input.warehouseId || null,
    convertedTo: [],
    source: POS_INVOICE_SOURCE,
  };
  await upsertCollection('invoices', [invoice]);
  const stock = await lockStockInTx();
  if (stock) await syncInvoiceInTx({ id: invoiceId, wasCounted: false, settings: stock, by: seller.name });

  // Each payment goes to the invoice up to its net total. Only a registered customer may hand more (the rules
  // refuse it for a cash sale): the excess is a voucher on their account, which settles their older invoices
  // and keeps the rest as credit, so it shows in the account statement.
  const payments: PaymentView[] = [];
  const excess: Array<{ method: (typeof input.payments)[number]['method']; reference: string | null; amount: number }> = [];
  let left = totals.netTotal;
  for (const p of input.payments) {
    const amount = round3(Number(p.amount));
    const toInvoice = round3(Math.min(amount, Math.max(0, left)));
    left = round3(left - toInvoice);
    if (toInvoice > 0.0005) {
      payments.push(
        await createPaymentInTx({
          tenantId,
          partyType: 'customer',
          invoiceId,
          amount: toInvoice,
          method: p.method,
          reference: p.reference ?? null,
          date: saleDate,
          notes: 'البيع السريع',
          createdBy: seller.name,
        })
      );
    }
    if (amount - toInvoice > 0.0005) excess.push({ method: p.method, reference: p.reference ?? null, amount: round3(amount - toInvoice) });
  }
  if (excess.length > 0 && !customerId) {
    throw new PosSaleError(400, 'OVERPAID', 'لا يُستلم من الزبون النقدي أكثر من قيمة الفاتورة.');
  }
  for (const e of excess) {
    payments.push(
      await createPaymentInTx({
        tenantId,
        partyType: 'customer',
        partyId: customerId,
        amount: e.amount,
        method: e.method,
        reference: e.reference,
        date: saleDate,
        notes: `${POS_EXCESS_NOTE} ${invoiceId}`,
        createdBy: seller.name,
      })
    );
  }
  // A registered customer's earlier credit settles whatever this sale left unpaid.
  if (customerId) await applyStoredCreditForDocumentsInTx(tenantId, 'invoices', [invoice]);

  for (const [woId, woItems] of orders) {
    const next = woItems.map((it) =>
      products.has(String(it?.serialNumber ?? '')) && !isBatchLine(it)
        ? { ...it, status: 'مباع', mfgStatus: it.mfgStatus || 'جاهز' }
        : it
    );
    await txQuery('UPDATE public.work_orders SET items = $2::jsonb WHERE id = $1', [woId, JSON.stringify(next)]);
  }

  await txQuery('UPDATE public.pos_sales SET invoice_id = $2 WHERE client_sale_id = $1', [input.clientSaleId, invoiceId]);
  return { duplicate: false, invoice: (await loadInvoice(invoiceId)) ?? invoice, payments };
}

/** A day's quick sales (today unless given) from the invoices themselves and the vouchers made with them; nothing is stored. */
export async function getPosDaySummaryInTx(date = localDay()): Promise<PosDaySummary> {
  const params = [POS_INVOICE_SOURCE, date];
  const totals = await txQuery<{ count: number; net: number; on_account: number }>(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(net_total), 0)::float8 AS net,
            COALESCE(SUM(GREATEST(net_total - paid_amount, 0)), 0)::float8 AS on_account
     FROM public.invoices WHERE source = $1 AND date = $2::date`,
    params
  );
  // Only vouchers of the same day: a later receipt on one of these invoices belongs to another day's till.
  // A registered customer's excess at the till is its own voucher on their account, counted here too.
  // Money taken for a sale returned later still came into the till that day; a refund paid out today
  // for a returned quick sale leaves it, so each method is what the drawer should hold.
  const methods = await txQuery<{ method: PosPaymentMethod; amount: number }>(
    `SELECT method, SUM(amount)::float8 AS amount FROM (
       SELECT p.method, p.amount
       FROM public.payments p JOIN public.invoices i ON i.tenant_id = p.tenant_id AND i.id = p.invoice_id
       WHERE i.source = $1 AND i.date = $2::date AND p.date = $2::date
       UNION ALL
       SELECT p.method, p.amount
       FROM public.payments p JOIN public.deleted_invoices d ON d.tenant_id = p.tenant_id AND d.id = p.invoice_id
       WHERE d.archive_reason = 'returned' AND d.source = $1 AND d.date = $2::date AND p.date = $2::date
       UNION ALL
       SELECT p.method, p.amount
       FROM public.payments p JOIN public.deleted_invoices d ON d.tenant_id = p.tenant_id AND d.id = p.returned_invoice_id
       WHERE p.direction = 'in' AND p.invoice_id IS NULL AND d.source = $1 AND d.date = $2::date AND p.date = $2::date
       UNION ALL
       SELECT p.method, p.amount FROM public.payments p
       WHERE p.invoice_id IS NULL AND p.direction = 'in' AND p.date = $2::date AND p.notes LIKE $3
       UNION ALL
       SELECT p.method, -p.amount
       FROM public.payments p JOIN public.deleted_invoices d ON d.tenant_id = p.tenant_id AND d.id = p.returned_invoice_id
       WHERE p.direction = 'out' AND d.source = $1 AND p.date = $2::date
     ) t
     GROUP BY method HAVING ABS(SUM(amount)) > 0.0005 ORDER BY SUM(amount) DESC`,
    [...params, `${POS_EXCESS_NOTE} %`]
  );
  const returns = await txQuery<{ count: number; net: number; refunded: number }>(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(d.net_total), 0)::float8 AS net,
            COALESCE(SUM((SELECT SUM(p.amount) FROM public.payments p
                          WHERE p.returned_invoice_id = d.id AND p.direction = 'out' AND p.date = $2::date)), 0)::float8 AS refunded
     FROM public.deleted_invoices d
     WHERE d.archive_reason = 'returned' AND d.source = $1 AND d.returned_on = $2::date`,
    params
  );
  const sales = await txQuery<{
    id: string;
    created_at: Date;
    customer_name: string;
    customer_id: string | null;
    net: number;
    paid: number;
    items: Array<{ desc?: string; serialNumber?: string | null }> | null;
  }>(
    `SELECT id, created_at, customer_name, customer_id, net_total::float8 AS net, paid_amount::float8 AS paid, items
     FROM public.invoices WHERE source = $1 AND date = $2::date
     ORDER BY created_at DESC, id DESC LIMIT 200`,
    params
  );
  const cashiers = await txQuery<{ name: string; count: number; net: number }>(
    `SELECT MAX(COALESCE(created_by->>'name', '')) AS name, COUNT(*)::int AS count, SUM(net_total)::float8 AS net
     FROM public.invoices WHERE source = $1 AND date = $2::date
     GROUP BY COALESCE(created_by->>'id', '') ORDER BY SUM(net_total) DESC`,
    params
  );
  const t = totals.rows[0];
  return {
    date,
    count: t?.count ?? 0,
    netTotal: round3(t?.net ?? 0),
    paid: round3(methods.rows.reduce((s, m) => s + m.amount, 0)),
    onAccount: round3(t?.on_account ?? 0),
    byMethod: methods.rows.map((m) => ({ method: m.method, amount: round3(m.amount) })),
    byCashier: cashiers.rows.map((c) => ({ name: c.name || '—', count: c.count, netTotal: round3(c.net) })),
    sales: sales.rows.map((s) => ({
      id: s.id,
      time: localTime(new Date(s.created_at)),
      customerName: s.customer_name,
      customerId: s.customer_id,
      netTotal: round3(s.net),
      paid: round3(s.paid),
      products: (s.items ?? [])
        .filter((it) => String(it?.serialNumber ?? '').trim())
        .map((it) => ({ desc: soldProductName(it), serialNumber: String(it.serialNumber).trim() })),
    })),
    returns: {
      count: returns.rows[0]?.count ?? 0,
      netTotal: round3(returns.rows[0]?.net ?? 0),
      refunded: round3(returns.rows[0]?.refunded ?? 0),
    },
  };
}
