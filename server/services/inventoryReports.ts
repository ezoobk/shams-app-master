import { batchQtyOf, isBatchLine } from '../../src/config/productionBatch';
import { isKitKind, normalizeMaterialId } from '../../src/config/compositeMaterials';
import { EPS, roundQty, type InventoryReport, type ReportProduct } from '../../src/config/inventory';
import { invoiceItemQty } from '../../src/utils/invoiceItemQty';
import { txQuery } from '../db/tenantContext';
import { loadMaterialsInTx, plannedLines, StockExpander } from './inventoryDocuments';

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v) || 0;
const rowsOf = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => typeof x === 'object' && x !== null) : []);

const serialsOf = (line: Row): string[] => [
  ...new Set([line.serialNumber, ...(Array.isArray(line.serialNumbers) ? line.serialNumbers : [])].map((s) => String(s ?? '').trim()).filter(Boolean)),
];

/**
 * What products cost: the materials really issued at their stock cost, and for lines nothing was issued for
 * (labour, materials stock does not follow) the estimate's price. Of a batch, only the pieces sold in the
 * period (`soldQty`), at what one piece cost: issued materials are shared by the pieces they were issued for.
 */
async function productCostsInTx(serials: string[], soldQty: ReadonlyMap<string, number>): Promise<Map<string, ReportProduct>> {
  const costs = new Map<string, ReportProduct>();
  if (serials.length === 0) return costs;
  const orders = await txQuery<{ items: unknown }>(
    `SELECT items FROM public.work_orders w
     WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(w.items) e WHERE e->>'serialNumber' = ANY($1::text[]))`,
    [serials]
  );
  const moved = await txQuery<{ doc_id: string; line_key: string; value: number }>(
    `SELECT doc_id, line_key, -SUM(value)::float8 AS value FROM public.stock_movements
     WHERE doc_type = 'production' AND kind <> 'variance' AND doc_id = ANY($1::text[]) GROUP BY doc_id, line_key`,
    [serials]
  );
  const issues = await txQuery<{ serial_number: string; line_key: string; planned: number; issued: number; settled: boolean }>(
    `SELECT serial_number, line_key, planned_qty::float8 AS planned, issued_qty::float8 AS issued, settled FROM public.production_issues WHERE serial_number = ANY($1::text[]) AND (settled OR issued_qty > 0)`,
    [serials]
  );
  const issued = new Map(issues.rows.map((r) => [`${r.serial_number}\u0000${r.line_key}`, r]));
  const wanted = new Set(serials);
  for (const product of orders.rows.flatMap((o) => rowsOf(o.items))) {
    const serial = String(product.serialNumber ?? '').trim();
    if (!wanted.has(serial)) continue;
    const priceOf = new Map<string, number>();
    const lines = plannedLines(product);
    // Keys repeat the order of the product's own material rows.
    rowsOf(product.materials)
      .filter((m) => String(m.name ?? '').trim() || m.masterId != null)
      .forEach((m, i) => lines[i] && priceOf.set(lines[i].key, num(m.price)));
    const lineCost = (l: (typeof lines)[number]) => l.qty * (priceOf.get(l.key) ?? 0);
    const rest = lines.filter((l) => !issued.has(`${serial}\u0000${l.key}`)).reduce((s, l) => s + lineCost(l), 0);
    const values = moved.rows.filter((r) => r.doc_id === serial);
    const real = values.reduce((s, r) => s + r.value, 0);
    const pieces = batchQtyOf(product);
    const sold = isBatchLine(product) ? soldQty.get(serial) : undefined;
    // The whole batch at the rate of what was issued so far; a line issued for some of the pieces covers those only.
    const whole = !isBatchLine(product)
      ? real
      : values.reduce((s, r) => {
          const issue = issued.get(`${serial}\u0000${r.line_key}`);
          const covered = !issue || issue.settled || issue.planned < EPS ? 1 : Math.min(1, issue.issued / issue.planned);
          return s + (covered > 0 ? r.value / covered : r.value);
        }, 0);
    const share = sold === undefined ? 1 : sold / pieces;
    costs.set(serial, {
      serial,
      name: `${String(product.desc ?? '')}${isBatchLine(product) ? (sold === undefined ? ` (دفعة ${pieces})` : ` (${sold} من ${pieces})`) : ''}`,
      estimated: roundQty(lines.reduce((s, l) => s + lineCost(l), 0) * share),
      actual: roundQty((whole + rest) * share),
      issued: roundQty(real),
      revenue: null,
      invoiceId: null,
    });
  }
  return costs;
}

export async function getInventoryReportInTx(from: string, to: string): Promise<InventoryReport> {
  const materials = await loadMaterialsInTx();
  const invoices = await txQuery<{ id: string; items: unknown; net: number }>(
    `SELECT id, items, net_total::float8 AS net FROM public.invoices
     WHERE type = 'نهائية' AND date >= $1::date AND date <= $2::date ORDER BY date, id`,
    [from, to]
  );
  const ids = invoices.rows.map((i) => i.id);
  const moved = await txQuery<{ doc_id: string; material_id: string; qty: number; value: number }>(
    `SELECT doc_id, material_id, SUM(qty)::float8 AS qty, SUM(value)::float8 AS value FROM public.stock_movements
     WHERE doc_type = 'invoice' AND kind <> 'variance' AND doc_id = ANY($1::text[]) GROUP BY doc_id, material_id`,
    [ids]
  );
  const unitCost = new Map<string, number>();
  for (const r of moved.rows) if (Math.abs(r.qty) > EPS) unitCost.set(`${r.doc_id}\u0000${r.material_id}`, r.value / r.qty);

  const sold = new Map<string, InventoryReport['materials'][number]>();
  // A batch may be sold by several invoices.
  const soldProducts = new Map<string, { revenue: number; invoiceIds: string[]; qty: number }>();
  let uncosted = 0;
  for (const inv of invoices.rows) {
    const lines = rowsOf(inv.items);
    const amount = (l: Row) => invoiceItemQty(l) * num(l.sellPrice);
    const gross = lines.reduce((s, l) => s + amount(l), 0);
    const share = gross > 0 ? inv.net / gross : 1;
    const expander = await StockExpander.open('invoice', inv.id, materials);
    for (const line of lines) {
      const revenue = amount(line) * share;
      const serials = serialsOf(line);
      if (serials.length > 0) {
        for (const serial of serials) {
          const sale = soldProducts.get(serial) ?? { revenue: 0, invoiceIds: [], qty: 0 };
          sale.revenue += revenue / serials.length;
          sale.qty += invoiceItemQty(line) / serials.length;
          if (!sale.invoiceIds.includes(inv.id)) sale.invoiceIds.push(inv.id);
          soldProducts.set(serial, sale);
        }
        continue;
      }
      const material = line.isMaterial ? materials.get(normalizeMaterialId(line.materialId)) : undefined;
      const parts = material ? expander.parts(material.id, invoiceItemQty(line), line.unit as string, true) : [];
      const costed = parts.filter((p) => unitCost.has(`${inv.id}\u0000${p.materialId}`));
      if (!material || costed.length === 0) {
        uncosted += revenue;
        continue;
      }
      const row = sold.get(material.id) ?? { id: material.id, name: material.name, unit: material.unit ?? '', qty: 0, revenue: 0, cost: 0 };
      row.qty += isKitKind(material.kind) ? invoiceItemQty(line) : parts[0].qty;
      row.revenue += revenue;
      row.cost += costed.reduce((s, p) => s + p.qty * unitCost.get(`${inv.id}\u0000${p.materialId}`)!, 0);
      sold.set(material.id, row);
    }
  }

  const made = await txQuery<{ doc_id: string }>(
    `SELECT DISTINCT doc_id FROM public.stock_movements WHERE doc_type = 'production' AND date >= $1::date AND date <= $2::date`,
    [from, to]
  );
  const products = await productCostsInTx([...new Set([...soldProducts.keys(), ...made.rows.map((r) => r.doc_id)])], new Map([...soldProducts].map(([serial, sale]) => [serial, sale.qty])));
  for (const [serial, sale] of soldProducts) {
    const product = products.get(serial);
    if (product) Object.assign(product, { revenue: roundQty(sale.revenue), invoiceId: sale.invoiceIds.join('، ') });
    else uncosted += sale.revenue;
  }

  const idle = await txQuery<InventoryReport['idle'][number]>(
    `SELECT s.material_id AS id, m.name, COALESCE(m.unit, '') AS unit, s.qty::float8 AS qty, s.value::float8 AS value,
            to_char(o.last_out, 'YYYY-MM-DD') AS "lastOut", (CURRENT_DATE - COALESCE(o.last_out, s.starts_on))::int AS days
     FROM public.stock_items s
     JOIN public.master_materials m ON m.tenant_id = s.tenant_id AND regexp_replace(m.id, '\\.0$', '') = s.material_id
     LEFT JOIN LATERAL (SELECT MAX(v.date) AS last_out FROM public.stock_movements v
                        WHERE v.tenant_id = s.tenant_id AND v.material_id = s.material_id AND v.qty < 0
                          AND v.kind IN ('sale', 'production', 'open_order', 'assembly_out')) o ON TRUE
     WHERE s.tracked AND s.qty > 0 ORDER BY days DESC, value DESC`
  );
  return {
    materials: [...sold.values()].map((r) => ({ ...r, qty: roundQty(r.qty), revenue: roundQty(r.revenue), cost: roundQty(r.cost) })).sort((a, b) => b.revenue - a.revenue),
    products: [...products.values()].sort((a, b) => a.serial.localeCompare(b.serial)),
    uncosted: roundQty(uncosted),
    idle: idle.rows,
  };
}
