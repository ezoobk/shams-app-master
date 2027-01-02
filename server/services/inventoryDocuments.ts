import { explodeComposite, isKitKind, normalizeMaterialId } from '../../src/config/compositeMaterials';
import { purchaseLineCosts } from '../../src/config/purchaseCosts';
import { EPS, roundQty, spreadIssue, stockUnitFactor, type AltUnit, type StockDocType } from '../../src/config/inventory';
import { batchQtyOf, isBatchLine, readyQtyOf } from '../../src/config/productionBatch';
import { localDateISO } from '../../src/utils/localDate';
import { invoiceItemQty } from '../../src/utils/invoiceItemQty';
import type { PurchaseItem } from '../../src/types';
import { txQuery } from '../db/tenantContext';
import { assertWarehouseInTx, InventoryError, loadStockItemsInTx, lockStockInTx, reconcileInTx, type DesiredStock, type StockSettings } from './inventoryLedger';

/**
 * What each document moves in stock. Every function reads the document as saved, so it gives the same result
 * whichever way it was saved, and does nothing while the company has stock switched off.
 */

type Row = Record<string, unknown>;

export interface MaterialRow {
  id: string;
  name: string;
  unit: string | null;
  kind: string;
  components: unknown;
  yieldQty: number;
  altUnits: AltUnit[] | null;
}

export async function loadMaterialsInTx(): Promise<Map<string, MaterialRow>> {
  const res = await txQuery<MaterialRow>(
    `SELECT regexp_replace(id, '\\.0$', '') AS id, name, unit, kind, components, yield_qty::float8 AS "yieldQty", alt_units AS "altUnits" FROM public.master_materials`
  );
  return new Map(res.rows.map((r) => [r.id, r]));
}

type Kits = Record<string, Record<string, number>>;
/** Among the kits: factors of the alternative units a document used, by «material|unit». */
const UNITS = '@units';

/**
 * Quantities of stocked materials behind each line. A composite is expanded with its parts as they were when
 * this document first used it, so editing the composite later does not change earlier documents. The same
 * goes for the units of the material.
 */
export class StockExpander {
  private readonly kits: Kits = {};

  private constructor(
    private readonly docType: StockDocType,
    private readonly docId: string,
    private readonly saved: Kits,
    readonly materials: Map<string, MaterialRow>
  ) {}

  static async open(docType: StockDocType, docId: string, materials?: Map<string, MaterialRow>): Promise<StockExpander> {
    const res = await txQuery<{ kits: Kits }>('SELECT kits FROM public.stock_documents WHERE doc_type = $1 AND doc_id = $2', [docType, docId]);
    return new StockExpander(docType, docId, res.rows[0]?.kits ?? {}, materials ?? (await loadMaterialsInTx()));
  }

  /** `unit` other than the material's own must convert to it (`lenient`: counted as its own when it does not). */
  parts(materialId: unknown, qty: number, unit?: string | null, lenient = false): Array<{ materialId: string; qty: number }> {
    const id = normalizeMaterialId(materialId);
    const material = this.materials.get(id);
    if (!material) return [];
    const unitKey = `${id}|${unit?.trim() ?? ''}`;
    const factor = this.saved[UNITS]?.[unitKey] ?? stockUnitFactor(unit, material) ?? (lenient ? 1 : null);
    if (factor === null) {
      throw new InventoryError(
        422,
        'STOCK_UNIT_MISMATCH',
        `وحدة البند «${material.name}» هي «${unit}»، ووحدة المادة في المخزون «${material.unit}». اكتب الكمية بوحدة المادة.`
      );
    }
    if (factor !== 1) this.kits[UNITS] = { ...this.saved[UNITS], ...this.kits[UNITS], [unitKey]: factor };
    const base = qty * factor;
    if (!isKitKind(material.kind)) return [{ materialId: id, qty: roundQty(base) }];
    const kit =
      this.saved[id] ??
      Object.fromEntries([...explodeComposite([...this.materials.values()], id, 1000)].map(([part, q]) => [part, q / 1000]));
    this.kits[id] = kit;
    return Object.entries(kit).map(([part, per]) => ({ materialId: part, qty: roundQty(per * base) }));
  }

  async save(): Promise<void> {
    if (Object.keys(this.kits).length === 0) return;
    await txQuery(
      `INSERT INTO public.stock_documents (tenant_id, doc_type, doc_id, kits)
       VALUES (NULLIF(current_setting('app.current_tenant', true), '')::uuid, $1, $2, $3::jsonb)
       ON CONFLICT (tenant_id, doc_type, doc_id) DO UPDATE SET kits = public.stock_documents.kits || EXCLUDED.kits, updated_at = NOW()`,
      [this.docType, this.docId, JSON.stringify(this.kits)]
    );
  }
}

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const rowsOf = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

/** Documents as they were before a save: whether each already counted, and the products of work orders. */
export interface StockBefore {
  counted: Set<string>;
  products: Map<string, Row>;
}

const COUNTS_SQL: Record<string, string> = {
  invoices: `type = 'نهائية'`,
  purchase_invoices: `COALESCE(status, 'completed') <> 'draft'`,
};

export async function readStockBeforeInTx(table: string, ids: unknown[]): Promise<StockBefore | null> {
  if (!['invoices', 'purchase_invoices', 'work_orders'].includes(table)) return null;
  const settings = await txQuery('SELECT 1 FROM public.inventory_settings WHERE enabled');
  if (!settings.rowCount) return null;
  const before: StockBefore = { counted: new Set(), products: new Map() };
  const docIds = ids.map(String);
  if (table === 'work_orders') {
    const res = await txQuery<{ items: unknown }>('SELECT items FROM public.work_orders WHERE id = ANY($1::text[]) FOR UPDATE', [docIds]);
    for (const item of res.rows.flatMap((r) => rowsOf(r.items))) before.products.set(String(item.serialNumber ?? ''), item);
  } else {
    const res = await txQuery<{ id: string }>(
      `SELECT id FROM public.${table} WHERE id = ANY($1::text[]) AND ${COUNTS_SQL[table]} FOR UPDATE`,
      [docIds]
    );
    for (const r of res.rows) before.counted.add(r.id);
  }
  return before;
}

/** After a save or a delete of invoices, purchases or work orders. True when stock changed. */
export async function syncStockAfterInTx(table: string, ids: unknown[], before: StockBefore | null, by: string): Promise<boolean> {
  if (!before) return false;
  const settings = await lockStockInTx();
  if (!settings) return false;
  let changed = false;
  const docIds = [...new Set(ids.map(String))];
  if (table === 'work_orders') return syncWorkOrdersInTx(docIds, before.products, settings, by);
  for (const id of docIds) {
    const sync = table === 'invoices' ? syncInvoiceInTx : syncPurchaseInTx;
    changed = (await sync({ id, wasCounted: before.counted.has(id), settings, by })) || changed;
  }
  return changed;
}

interface SyncDoc {
  id: string;
  /** It counted before this save; then only what it already moved, or a document saved after the count, may move. */
  wasCounted: boolean;
  settings: StockSettings;
  by: string;
  returned?: boolean;
}

const countsFor =
  (date: string, createdAt: Date | null, wasCounted: boolean) =>
  (item: { startsOn: string; startsAt: Date }): boolean =>
    date >= item.startsOn && (!wasCounted || (createdAt !== null && createdAt >= item.startsAt));

/**
 * Which followed materials this document may move: the ones it moved before, and those counted before it.
 * Other lines are left alone whatever their unit is, so editing an old document is never refused.
 */
async function movableInTx(
  docType: StockDocType,
  docId: string,
  materials: Map<string, MaterialRow>,
  counts: (item: { startsOn: string; startsAt: Date }) => boolean
): Promise<Map<string, unknown>> {
  const items = await loadStockItemsInTx(materials.keys());
  const moved = await txQuery<{ material_id: string }>('SELECT DISTINCT material_id FROM public.stock_movements WHERE doc_type = $1 AND doc_id = $2', [
    docType,
    docId,
  ]);
  const before = new Set(moved.rows.map((r) => r.material_id));
  return new Map([...items].filter(([id, item]) => before.has(id) || counts(item)));
}

/**
 * The warehouse a document moves: the one chosen on it; else the one it already moved (so another main
 * warehouse later does not move old documents); else the main one. A stopped one stays on what already used it.
 */
async function documentWarehouseInTx(docType: StockDocType, docId: string, chosen: string | null | undefined, settings: StockSettings): Promise<string> {
  if (chosen === settings.defaultWarehouseId) return chosen;
  const res = await txQuery<{ warehouse_id: string }>(
    `SELECT warehouse_id FROM (
       SELECT warehouse_id, material_id, SUM(qty) AS qty FROM public.stock_movements
       WHERE doc_type = $1 AND doc_id = $2 AND kind <> 'variance' GROUP BY warehouse_id, material_id HAVING SUM(qty) <> 0
     ) v GROUP BY warehouse_id ORDER BY SUM(ABS(qty)) DESC, warehouse_id`,
    [docType, docId]
  );
  if (!chosen) {
    const used = res.rows[0]?.warehouse_id ?? settings.defaultWarehouseId;
    // Written on the document, so its page shows where it really went.
    const table = { invoice: 'invoices', purchase: 'purchase_invoices', open_order: 'open_work_orders' }[docType as string];
    if (table) await txQuery(`UPDATE public.${table} SET warehouse_id = $2 WHERE id = $1`, [docId, used]);
    return used;
  }
  if (!res.rows.some((r) => r.warehouse_id === chosen)) await assertWarehouseInTx(chosen);
  return chosen;
}

const inWarehouse = async (
  desired: Array<Omit<DesiredStock, 'warehouseId'>>,
  ...from: Parameters<typeof documentWarehouseInTx>
): Promise<DesiredStock[]> => {
  if (desired.length === 0) return [];
  const warehouseId = await documentWarehouseInTx(...from);
  return desired.map((d) => ({ ...d, warehouseId }));
};

/** A final invoice (quick sales included) takes its material lines out. Products were taken out when made. */
export async function syncInvoiceInTx({ id, wasCounted, settings, by, returned }: SyncDoc): Promise<boolean> {
  const res = await txQuery<{ date: string; type: string; items: unknown; warehouse_id: string | null; created_at: Date }>(
    `SELECT to_char(date, 'YYYY-MM-DD') AS date, type, items, warehouse_id, created_at FROM public.invoices WHERE id = $1`,
    [id]
  );
  const inv = res.rows[0];
  const date = inv?.date ?? '';
  const counts = countsFor(date, inv?.created_at ?? null, wasCounted);
  const lines = inv?.type === 'نهائية' ? rowsOf(inv.items).filter((l) => l.isMaterial && l.materialId != null) : [];
  const desired: Array<Omit<DesiredStock, 'warehouseId'>> = [];
  if (lines.length > 0) {
    const expander = await StockExpander.open('invoice', id);
    const movable = await movableInTx('invoice', id, expander.materials, counts);
    for (const line of lines) {
      const material = expander.materials.get(normalizeMaterialId(line.materialId));
      if (!material || !movesStock(material, movable, expander.materials)) continue;
      for (const part of expander.parts(material.id, invoiceItemQty(line), line.unit as string)) {
        desired.push({ ...part, qty: -part.qty });
      }
    }
    await expander.save();
  }
  return reconcileInTx({
    docType: 'invoice',
    docId: id,
    desired: await inWarehouse(desired, 'invoice', id, inv?.warehouse_id, settings),
    date,
    kind: 'sale',
    undoKind: returned ? 'sale_return' : 'sale',
    note: returned ? null : wasCounted ? (inv ? 'تعديل الفاتورة' : 'حذف الفاتورة') : null,
    by,
    counts,
  });
}

/** A finished purchase brings its linked lines in at what they cost (`purchaseLineCosts`). */
export async function syncPurchaseInTx({ id, wasCounted, settings, by, returned }: SyncDoc): Promise<boolean> {
  const res = await txQuery<{ date: string; status: string | null; items: unknown; net: number; costs: Array<{ amount: number }>; warehouse_id: string | null; created_at: Date }>(
    `SELECT to_char(date, 'YYYY-MM-DD') AS date, status, items, net_total::float8 AS net, extra_costs AS costs, warehouse_id, created_at
     FROM public.purchase_invoices WHERE id = $1`,
    [id]
  );
  const inv = res.rows[0];
  const date = inv?.date ?? '';
  const counts = countsFor(date, inv?.created_at ?? null, wasCounted);
  const all = inv && inv.status !== 'draft' ? rowsOf(inv.items) : [];
  const desired: Array<Omit<DesiredStock, 'warehouseId'>> = [];
  if (all.some((l) => l.materialId != null)) {
    const expander = await StockExpander.open('purchase', id);
    const movable = await movableInTx('purchase', id, expander.materials, counts);
    const costs = purchaseLineCosts({ items: all as unknown as PurchaseItem[], netTotal: inv.net, extraCosts: inv.costs });
    for (const [index, line] of all.entries()) {
      const qty = Number(line.qty) || 0;
      const material = expander.materials.get(normalizeMaterialId(line.materialId));
      if (!material || qty <= 0 || !movesStock(material, movable, expander.materials)) continue;
      for (const part of expander.parts(line.materialId, qty, line.unit as string)) {
        desired.push({ ...part, value: costs.get(index) ?? 0 });
      }
    }
    await expander.save();
  }
  const changed = await reconcileInTx({
    docType: 'purchase',
    docId: id,
    desired: await inWarehouse(desired, 'purchase', id, inv?.warehouse_id, settings),
    date,
    kind: 'purchase',
    undoKind: returned ? 'purchase_return' : 'purchase',
    note: returned ? 'مرتجع إلى المورد' : wasCounted ? (inv ? 'تعديل الفاتورة' : 'حذف الفاتورة') : null,
    by,
    counts,
  });
  if (changed) {
    for (const d of desired) {
      if (d.qty <= 0) continue;
      await txQuery(
        `UPDATE public.stock_items SET last_cost = $2, last_purchase_on = $3::date
         WHERE material_id = $1 AND (last_purchase_on IS NULL OR last_purchase_on <= $3::date)`,
        [d.materialId, (d.value ?? 0) / d.qty, date]
      );
    }
  }
  return changed;
}

/**
 * An open work order takes out the lines whose material was picked from the list; lines written by hand are
 * its costs only. Each line stands apart: one dated before the count, or on its day but written before it
 * (`before`: the lines as they were until this save), was already used up in it.
 */
export async function syncOpenOrderInTx(id: string, by: string, before?: unknown): Promise<boolean> {
  const settings = await lockStockInTx();
  if (!settings) return false;
  const res = await txQuery<{ lines: unknown; warehouse_id: string | null }>('SELECT lines, warehouse_id FROM public.open_work_orders WHERE id = $1', [id]);
  const lineKey = (l: Row) => `${String(l.id)}|${normalizeMaterialId(l.materialId)}`;
  const written = new Set(rowsOf(before).filter((l) => l.materialId != null && Number(l.qty) > 0).map(lineKey));
  const lines = rowsOf(res.rows[0]?.lines).filter((l) => l.materialId != null && Number(l.qty) > 0);
  const moved = await txQuery<{ line_key: string }>(`SELECT DISTINCT line_key FROM public.stock_movements WHERE doc_type = 'open_order' AND doc_id = $1`, [id]);
  const keys = new Set([...moved.rows.map((r) => r.line_key), ...lines.map((l) => String(l.id))]);
  if (keys.size === 0) return false;
  const expander = await StockExpander.open('open_order', id);
  const tracked = await loadStockItemsInTx(expander.materials.keys());
  const today = localDateISO();
  const warehouseId = lines.length > 0 ? await documentWarehouseInTx('open_order', id, res.rows[0]?.warehouse_id, settings) : '';
  let changed = false;
  for (const key of keys) {
    const line = lines.find((l) => String(l.id) === key);
    const material = line && expander.materials.get(normalizeMaterialId(line.materialId));
    const parts = material && movesStock(material, tracked, expander.materials) ? expander.parts(material.id, Number(line.qty), line.unit as string) : [];
    const date = String(line?.date || today);
    changed =
      (await reconcileInTx({
        docType: 'open_order',
        docId: id,
        lineKey: key,
        desired: parts.map((p) => ({ ...p, qty: -p.qty, warehouseId })),
        date,
        kind: 'open_order',
        note: res.rows[0] ? null : 'حذف أمر العمل',
        by,
        counts: (item) => date >= item.startsOn && !(line && written.has(lineKey(line))),
      })) || changed;
  }
  await expander.save();
  return changed;
}

// ── Production ────────────────────────────────────────────────────────────────

export interface PlannedLine {
  key: string;
  materialId: string | null;
  name: string;
  unit: string | null;
  qty: number;
  sectionId: string;
}

/** The estimate lines of a product (for a batch: of all its pieces), each with a key that stays the same while the product is edited. */
export function plannedLines(product: Row): PlannedLine[] {
  const seen = new Map<string, number>();
  const pieces = batchQtyOf(product);
  return rowsOf(product.materials).flatMap((m) => {
    const id = String(m.id ?? '');
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    const qty = (Number(m.qty) || 0) * pieces;
    const name = String(m.name ?? '').trim();
    if (!name && m.masterId == null) return [];
    return [
      {
        key: n > 1 ? `${id}#${n}` : id,
        materialId: normalizeMaterialId(m.masterId) || null,
        name,
        unit: typeof m.unit === 'string' ? m.unit : null,
        qty,
        sectionId: String(m.worksOf ?? ''),
      },
    ];
  });
}

export const isReady = (product: Row | undefined): boolean =>
  product?.mfgStatus ? product.mfgStatus === 'جاهز' : product?.status === 'جاهز' || product?.status === 'مباع';

/** Finished pieces: all or nothing for a product with its own number, counted for a batch. */
export const readyPieces = (product: Row | undefined): number =>
  product && isBatchLine(product) ? readyQtyOf(product) : isReady(product) ? 1 : 0;

/** What a line still has to issue for `ready` of the product's pieces to be covered by the estimate. */
export const dueFor = (line: StockLine, product: Row, ready: number): number =>
  line.pending === 0 ? 0 : Math.max(0, roundQty((line.planned * ready) / batchQtyOf(product) - (line.issue?.issuedQty ?? 0)));

export interface IssueRow {
  lineKey: string;
  materialId: string;
  plannedQty: number;
  issuedQty: number;
  autoQty: number;
  settled: boolean;
}

export async function loadIssuesInTx(serial: string): Promise<Map<string, IssueRow>> {
  const res = await txQuery<IssueRow>(
    `SELECT line_key AS "lineKey", material_id AS "materialId", planned_qty::float8 AS "plannedQty",
            issued_qty::float8 AS "issuedQty", auto_qty::float8 AS "autoQty", settled
     FROM public.production_issues WHERE serial_number = $1`,
    [serial]
  );
  return new Map(res.rows.map((r) => [r.lineKey, r]));
}

export interface StockLine extends PlannedLine {
  issue: IssueRow | undefined;
  /** What it takes from stock: the issued material, or the estimate's. */
  material: MaterialRow | undefined;
  /** The estimate's quantity in the material's stock unit. */
  planned: number;
  /** What «ready» still has to issue: nothing once the quantity was confirmed by hand. */
  pending: number;
  /** Why it cannot be issued by itself. */
  problem: 'unlinked' | 'untracked' | 'unit' | null;
}

/** The product's estimate lines next to what was issued for them. `tracked`: the materials stock may move. */
export function stockLines(
  product: Row,
  issues: ReadonlyMap<string, IssueRow>,
  materials: Map<string, MaterialRow>,
  tracked: ReadonlyMap<string, unknown>
): StockLine[] {
  return plannedLines(product).map((line) => {
    const issue = issues.get(line.key);
    const material = materials.get(issue?.materialId ?? line.materialId ?? '');
    const factor = material ? stockUnitFactor(line.unit, material) : null;
    const planned = roundQty(line.qty * (factor ?? 1));
    const problem = !material ? 'unlinked' : !movesStock(material, tracked, materials) ? 'untracked' : factor === null ? 'unit' : null;
    const pending = problem || issue?.settled ? 0 : Math.max(0, roundQty(planned - (issue?.issuedQty ?? 0)));
    return { ...line, issue, material, planned, pending, problem };
  });
}

/** Tracked materials, leaving out those counted after `since`: an older order may have used them already. */
export async function trackedSinceInTx(materials: Map<string, MaterialRow>, since: Date | null): Promise<Map<string, unknown>> {
  const items = await loadStockItemsInTx(materials.keys());
  if (since) for (const [id, item] of items) if (since < item.startsAt) items.delete(id);
  return items;
}

/** Sets the quantity a line has taken so far and moves the difference. */
export async function setIssuedQtyInTx(params: {
  serial: string;
  workOrderId: string;
  lineKey: string;
  materialId: string;
  plannedQty: number;
  issuedQty: number;
  autoQty: number;
  settled: boolean;
  settings: StockSettings;
  /** Where more is taken from, and where less goes back first; the main one when not given. */
  warehouseId?: string | null;
  date: string;
  note?: string;
  by: string;
  materials?: Map<string, MaterialRow>;
  /** For what «ready» issues: materials counted after the order was made were already used up in it. */
  counts?: (item: { startsOn: string; startsAt: Date }) => boolean;
}): Promise<void> {
  const { serial, lineKey, materialId, by } = params;
  // Kits are remembered per line: a product's lines may use the same composite at different times.
  const expander = await StockExpander.open('production', `${serial}/${lineKey}`, params.materials);
  const parts = expander.parts(materialId, params.issuedQty);
  await expander.save();
  // The line may have been issued from several warehouses: what each gave stays where it was.
  const given = await txQuery<{ material_id: string; warehouse_id: string; qty: number }>(
    `SELECT material_id, warehouse_id, -SUM(qty)::float8 AS qty FROM public.stock_movements
     WHERE doc_type = 'production' AND doc_id = $1 AND line_key = $2 AND kind <> 'variance' GROUP BY material_id, warehouse_id ORDER BY 3 DESC`,
    [serial, lineKey]
  );
  const warehouseId = params.warehouseId || params.settings.defaultWarehouseId;
  await reconcileInTx({
    docType: 'production',
    docId: serial,
    lineKey,
    desired: parts.flatMap((p) => {
      const from = new Map(given.rows.filter((r) => r.material_id === p.materialId).map((r) => [r.warehouse_id, r.qty]));
      return [...spreadIssue(from, p.qty, warehouseId)].map(([wh, qty]) => ({ materialId: p.materialId, warehouseId: wh, qty: -qty }));
    }),
    date: params.date,
    kind: 'production',
    undoKind: 'production_return',
    note: params.note,
    by,
    counts: params.counts,
  });
  await txQuery(
    `INSERT INTO public.production_issues
       (tenant_id, serial_number, line_key, work_order_id, material_id, planned_qty, issued_qty, auto_qty, settled, updated_by)
     VALUES (NULLIF(current_setting('app.current_tenant', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (tenant_id, serial_number, line_key) DO UPDATE SET
       work_order_id = EXCLUDED.work_order_id, material_id = EXCLUDED.material_id, planned_qty = EXCLUDED.planned_qty,
       issued_qty = EXCLUDED.issued_qty, auto_qty = EXCLUDED.auto_qty, settled = EXCLUDED.settled,
       updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [serial, lineKey, params.workOrderId, materialId, params.plannedQty, params.issuedQty, params.autoQty, params.settled, by]
  );
}

/**
 * Work orders were saved: a product that became ready takes what was not issued yet by the estimate (a batch:
 * up to the share of its ready pieces); one that went back gives back what «ready» took by itself; one that no longer exists gives back everything.
 */
async function syncWorkOrdersInTx(orderIds: string[], before: Map<string, Row>, settings: StockSettings, by: string): Promise<boolean> {
  const res = await txQuery<{ id: string; items: unknown; created_at: Date }>(
    'SELECT id, items, created_at FROM public.work_orders WHERE id = ANY($1::text[])',
    [orderIds]
  );
  const today = localDateISO();
  let materials: Map<string, MaterialRow> | undefined;
  let changed = false;
  const present = new Set<string>();
  for (const order of res.rows) {
    for (const product of rowsOf(order.items)) {
      const serial = String(product.serialNumber ?? '').trim();
      if (!serial) continue;
      present.add(serial);
      const was = readyPieces(before.get(serial));
      const now = readyPieces(product);
      if (was === now) continue;
      const issues = await loadIssuesInTx(serial);
      materials ??= await loadMaterialsInTx();
      const common = { serial, workOrderId: order.id, settings, date: today, by, materials };
      if (now > was) {
        const tracked = await trackedSinceInTx(materials, order.created_at);
        for (const line of stockLines(product, issues, materials, tracked)) {
          const { issue, material } = line;
          const qty = dueFor(line, product, now);
          if (!material || line.problem || qty < EPS) continue;
          await setIssuedQtyInTx({
            ...common,
            lineKey: line.key,
            materialId: material.id,
            plannedQty: line.planned,
            issuedQty: roundQty((issue?.issuedQty ?? 0) + qty),
            autoQty: roundQty((issue?.autoQty ?? 0) + qty),
            settled: false,
            note: isBatchLine(product) ? `الجاهز ${now} من ${batchQtyOf(product)}` : 'عند التغيير إلى جاهز',
            counts: (item) => order.created_at >= item.startsAt,
          });
          changed = true;
        }
      } else {
        for (const issue of issues.values()) {
          const keep = (issue.plannedQty * now) / batchQtyOf(product);
          const back = Math.min(issue.autoQty, Math.max(0, roundQty(issue.issuedQty - keep)));
          if (back < EPS) continue;
          await setIssuedQtyInTx({
            ...common,
            lineKey: issue.lineKey,
            materialId: issue.materialId,
            plannedQty: issue.plannedQty,
            issuedQty: roundQty(issue.issuedQty - back),
            autoQty: now === 0 ? 0 : roundQty(issue.autoQty - back),
            settled: issue.settled,
            note: isBatchLine(product) ? `الجاهز ${now} من ${batchQtyOf(product)}` : 'الرجوع إلى قيد التصنيع',
          });
          changed = true;
        }
      }
    }
  }
  for (const [serial] of before) {
    if (!serial || present.has(serial)) continue;
    for (const issue of (await loadIssuesInTx(serial)).values()) {
      if (issue.issuedQty < EPS) continue;
      materials ??= await loadMaterialsInTx();
      await setIssuedQtyInTx({
        serial,
        workOrderId: '',
        lineKey: issue.lineKey,
        materialId: issue.materialId,
        plannedQty: issue.plannedQty,
        issuedQty: 0,
        autoQty: 0,
        settled: false,
        settings,
        date: today,
        note: 'حُذف المنتج من أمر التصنيع',
        by,
        materials,
      });
      changed = true;
    }
  }
  return changed;
}

/** A tracked material, or a kit with a tracked part. */
export function movesStock(material: MaterialRow, tracked: ReadonlyMap<string, unknown>, materials: Map<string, MaterialRow>): boolean {
  if (!isKitKind(material.kind)) return tracked.has(material.id);
  return [...explodeComposite([...materials.values()], material.id, 1).keys()].some((part) => tracked.has(part));
}
