import { batchQtyOf } from '../../src/config/productionBatch';
import { isKitKind, normalizeMaterialId } from '../../src/config/compositeMaterials';
import { EPS, isTimeUnit, roundQty, type InventoryState, type MovementKind, type StockDocType, type StockItem, type StockMovement, type Warehouse } from '../../src/config/inventory';
import { sameUnit } from '../../src/config/materialDetails';
import { localDateISO } from '../../src/utils/localDate';
import { txQuery } from '../db/tenantContext';
import { assertWarehouseInTx, InventoryError, loadStockItemsInTx, lockStockInTx, MAIN_WAREHOUSE_ID, postMovesInTx, type StockMove } from './inventoryLedger';
import { dueFor, isReady, loadIssuesInTx, loadMaterialsInTx, movesStock, setIssuedQtyInTx, stockLines, trackedSinceInTx } from './inventoryDocuments';

/** Reading stock, switching it on, and what users enter in it by hand: counts, adjustments, production issues. */

export const TENANT = `NULLIF(current_setting('app.current_tenant', true), '')::uuid`;

export async function getInventoryStateInTx(costsVisible: boolean): Promise<InventoryState> {
  const settings = await txQuery<{ enabled: boolean; start_date: string; track_new: boolean }>(
    `SELECT enabled, to_char(start_date, 'YYYY-MM-DD') AS start_date, track_new FROM public.inventory_settings`
  );
  const row = settings.rows[0];
  if (!row) return { enabled: false, everEnabled: false, startDate: null, trackNew: true, warehouses: [], items: [], costsVisible };
  const warehouses = await txQuery<Warehouse>(
    `SELECT id, name, is_default AS "isDefault", is_active AS "isActive" FROM public.warehouses ORDER BY is_default DESC, created_at, id`
  );
  const items = await txQuery<StockItem & { avgCost: number | null; value: number; lastCost: number | null }>(
    `SELECT s.material_id AS "materialId", s.tracked, to_char(s.starts_on, 'YYYY-MM-DD') AS "startsOn", s.qty::float8 AS qty,
            s.reorder_level::float8 AS "reorderLevel", s.avg_cost::float8 AS "avgCost", s.value::float8 AS value,
            s.last_cost::float8 AS "lastCost", to_char(s.last_purchase_on, 'YYYY-MM-DD') AS "lastPurchaseOn",
            COALESCE((SELECT jsonb_object_agg(b.warehouse_id, b.qty::float8) FROM public.stock_balances b
                      WHERE b.material_id = s.material_id AND b.qty <> 0), '{}'::jsonb) AS "byWarehouse"
     FROM public.stock_items s ORDER BY s.material_id`
  );
  return {
    enabled: row.enabled,
    everEnabled: true,
    startDate: row.start_date,
    trackNew: row.track_new,
    warehouses: warehouses.rows,
    costsVisible,
    items: costsVisible
      ? items.rows
      : items.rows.map(({ avgCost: _a, value: _v, lastCost: _l, ...rest }) => rest),
  };
}

export interface CountedLine {
  materialId: string;
  /** Counted quantity ('set'), or a signed difference ('add'). */
  qty: number;
  unitCost?: number | null;
}

async function insertAdjustment(params: {
  kind: 'opening' | 'count' | 'adjust';
  mode: 'set' | 'add';
  lines: CountedLine[];
  reason: string;
  warehouseId: string;
  /** A count of everything there is, wherever it is: other warehouses are emptied into this one. */
  everywhere?: boolean;
  by: string;
}): Promise<{ id: string; changed: number }> {
  const { kind, mode, by, warehouseId } = params;
  const merged = new Map<string, CountedLine>();
  for (const line of params.lines) {
    const materialId = normalizeMaterialId(line.materialId);
    if (merged.has(materialId)) throw new InventoryError(400, 'DUPLICATE_MATERIAL', 'المادة نفسها مكررة في القائمة.');
    merged.set(materialId, { ...line, materialId });
  }
  const items = await loadStockItemsInTx(merged.keys());
  const missing = [...merged.keys()].find((id) => !items.has(id));
  if (missing !== undefined) throw new InventoryError(409, 'MATERIAL_NOT_TRACKED', 'إحدى المواد غير متابَعة في المخزون. حدّث الصفحة.');
  const balances = await txQuery<{ material_id: string; warehouse_id: string; qty: number }>(
    `SELECT material_id, warehouse_id, qty::float8 AS qty FROM public.stock_balances
     WHERE material_id = ANY($1::text[]) AND qty <> 0 ORDER BY warehouse_id`,
    [[...merged.keys()]]
  );
  const onHand = new Map(balances.rows.filter((r) => r.warehouse_id === warehouseId).map((r) => [r.material_id, r.qty]));
  const elsewhere = params.everywhere ? balances.rows.filter((r) => r.warehouse_id !== warehouseId) : [];
  const seq = await txQuery<{ n: number }>('SELECT COUNT(*)::int AS n FROM public.stock_adjustments');
  const id = `ADJ-${String(seq.rows[0].n + 1).padStart(4, '0')}`;
  const date = localDateISO();
  const moves: StockMove[] = [];
  const saved: Array<Record<string, unknown>> = [];
  for (const line of merged.values()) {
    const here = onHand.get(line.materialId) ?? 0;
    const others = elsewhere.filter((r) => r.material_id === line.materialId);
    const before = roundQty(others.reduce((s, r) => s + r.qty, here));
    const delta = roundQty(mode === 'set' ? line.qty - here : line.qty);
    const base = { materialId: line.materialId, kind: kind as MovementKind, date, docType: 'adjustment' as StockDocType, docId: id, note: params.reason };
    for (const o of others) moves.push({ ...base, warehouseId: o.warehouse_id, qty: -o.qty });
    const cost = line.unitCost != null && delta > 0 ? line.unitCost : null;
    const after = roundQty(here + delta);
    saved.push({ materialId: line.materialId, before, after, delta: roundQty(after - before), ...(cost === null ? {} : { unitCost: cost }) });
    moves.push({ ...base, warehouseId, qty: delta, value: cost === null ? null : roundQty(cost * delta) });
    if (cost !== null && kind === 'opening') {
      await txQuery('UPDATE public.stock_items SET last_cost = COALESCE(last_cost, $2) WHERE material_id = $1', [line.materialId, cost]);
    }
  }
  await txQuery(
    `INSERT INTO public.stock_adjustments (tenant_id, id, kind, date, warehouse_id, reason, lines, created_by)
     VALUES (${TENANT}, $1, $2, $3::date, $4, $5, $6::jsonb, $7)`,
    [id, kind, date, warehouseId, params.reason, JSON.stringify(saved), by]
  );
  await postMovesInTx(moves, by, items);
  return { id, changed: saved.filter((l) => Math.abs(Number(l.delta)) >= EPS).length };
}

/** Starts (or restarts) following these materials from now: what they hold is what was just counted. */
async function trackFromNow(materialIds: string[], startsOn: string): Promise<void> {
  await txQuery(
    `INSERT INTO public.stock_items (tenant_id, material_id, tracked, starts_on, starts_at)
     SELECT ${TENANT}, m, TRUE, $2::date, clock_timestamp() FROM unnest($1::text[]) m
     ON CONFLICT (tenant_id, material_id) DO UPDATE SET tracked = TRUE, starts_on = EXCLUDED.starts_on,
       starts_at = EXCLUDED.starts_at, updated_at = NOW()`,
    [materialIds, startsOn]
  );
}

async function assertSimpleMaterials(ids: string[]): Promise<void> {
  const materials = await loadMaterialsInTx();
  for (const id of ids) {
    const material = materials.get(id);
    if (!material) throw new InventoryError(404, 'MATERIAL_NOT_FOUND', 'إحدى المواد لم تعد موجودة. حدّث الصفحة.');
    if (isKitKind(material.kind)) {
      throw new InventoryError(422, 'COMPOSITE_NOT_TRACKED', `«${material.name}» مادة مركبة، ورصيدها من مكوناتها. تابع المكونات.`);
    }
  }
}

/**
 * Switches stock on. The given materials start with the quantity counted now; documents dated before today,
 * or saved before this moment, are already in that count and never move it. Switching on again after a pause
 * is a new count of the same kind, because nothing was recorded in between.
 */
export async function activateInventoryInTx(params: { lines: CountedLine[]; trackNew: boolean; by: string }): Promise<void> {
  const today = localDateISO();
  const existing = await txQuery<{ enabled: boolean }>('SELECT enabled FROM public.inventory_settings FOR UPDATE');
  if (existing.rows[0]?.enabled) throw new InventoryError(409, 'ALREADY_ACTIVE', 'المخزون مفعّل بالفعل. حدّث الصفحة.');
  const again = existing.rows.length > 0;
  await txQuery(
    `INSERT INTO public.inventory_settings (tenant_id, enabled, start_date, activated_at, activated_by, track_new)
     VALUES (${TENANT}, TRUE, $1::date, clock_timestamp(), $2, $3)
     ON CONFLICT (tenant_id) DO UPDATE SET enabled = TRUE, start_date = EXCLUDED.start_date, activated_at = EXCLUDED.activated_at,
       activated_by = EXCLUDED.activated_by, track_new = EXCLUDED.track_new, updated_at = NOW()`,
    [today, params.by, params.trackNew]
  );
  await txQuery(
    `INSERT INTO public.warehouses (tenant_id, id, name, is_default)
     SELECT ${TENANT}, $1, 'المخزن الرئيسي', TRUE WHERE NOT EXISTS (SELECT 1 FROM public.warehouses)`,
    [MAIN_WAREHOUSE_ID]
  );
  const settings = await lockStockInTx();
  const ids = params.lines.map((l) => normalizeMaterialId(l.materialId));
  await assertSimpleMaterials(ids);
  // Only what was counted now is followed: a balance from before the pause would be wrong.
  await txQuery('UPDATE public.stock_items SET tracked = FALSE, updated_at = NOW() WHERE NOT (material_id = ANY($1::text[]))', [ids]);
  await trackFromNow(ids, today);
  if (params.lines.length > 0 && settings) {
    await insertAdjustment({
      kind: again ? 'count' : 'opening',
      mode: 'set',
      lines: params.lines,
      reason: again ? 'جرد عند إعادة تفعيل المخزون' : 'رصيد افتتاحي عند تفعيل المخزون',
      warehouseId: settings.defaultWarehouseId,
      everywhere: true,
      by: params.by,
    });
  }
}

export async function updateInventorySettingsInTx(patch: { enabled?: false; trackNew?: boolean }): Promise<void> {
  await activeStock();
  await txQuery('UPDATE public.inventory_settings SET enabled = COALESCE($1, enabled), track_new = COALESCE($2, track_new), updated_at = NOW()', [
    patch.enabled ?? null,
    patch.trackNew ?? null,
  ]);
}

const notActive = () => new InventoryError(409, 'INVENTORY_OFF', 'المخزون غير مفعّل.');

export async function activeStock() {
  const settings = await lockStockInTx();
  if (!settings) throw notActive();
  return settings;
}

export async function adjustStockInTx(params: {
  mode: 'set' | 'add';
  lines: CountedLine[];
  reason: string;
  warehouseId?: string | null;
  by: string;
}): Promise<{ id: string; changed: number }> {
  const settings = await activeStock();
  const warehouseId = params.warehouseId || settings.defaultWarehouseId;
  await assertWarehouseInTx(warehouseId);
  return insertAdjustment({ ...params, warehouseId, kind: params.mode === 'set' ? 'count' : 'adjust' });
}

/** Follows a material or stops following it, and its reorder level. A newly followed one needs its count. */
export async function updateStockItemInTx(
  materialId: string,
  patch: { tracked?: boolean; reorderLevel?: number | null; qty?: number; unitCost?: number | null },
  by: string
): Promise<void> {
  const settings = await activeStock();
  const id = normalizeMaterialId(materialId);
  const items = await loadStockItemsInTx([id]);
  if (patch.tracked && !items.has(id)) {
    await assertSimpleMaterials([id]);
    const seen = await txQuery('SELECT 1 FROM public.stock_items WHERE material_id = $1', [id]);
    await trackFromNow([id], localDateISO());
    await insertAdjustment({
      kind: seen.rowCount ? 'count' : 'opening',
      mode: 'set',
      lines: [{ materialId: id, qty: patch.qty ?? 0, unitCost: patch.unitCost }],
      reason: seen.rowCount ? 'جرد عند إعادة متابعة المادة' : 'رصيد افتتاحي',
      warehouseId: settings.defaultWarehouseId,
      everywhere: true,
      by,
    });
  } else if (patch.tracked === false) {
    await txQuery('UPDATE public.stock_items SET tracked = FALSE, updated_at = NOW() WHERE material_id = $1', [id]);
  }
  if (patch.reorderLevel !== undefined) {
    await txQuery('UPDATE public.stock_items SET reorder_level = $2, updated_at = NOW() WHERE material_id = $1', [id, patch.reorderLevel]);
  }
}

/** Materials added while stock is on are followed from zero, unless the company chose otherwise. */
export async function trackNewMaterialsInTx(items: Array<Record<string, unknown>>): Promise<boolean> {
  const ids = items.filter((m) => !isKitKind(m.kind) && !isTimeUnit(m.unit as string)).map((m) => normalizeMaterialId(m.id));
  if (ids.length === 0) return false;
  // Nothing of it was counted, so every document since stock was switched on may move it.
  const res = await txQuery(
    `INSERT INTO public.stock_items (tenant_id, material_id, tracked, starts_on, starts_at)
     SELECT s.tenant_id, m, TRUE, s.start_date, s.activated_at FROM public.inventory_settings s, unnest($1::text[]) m
     WHERE s.enabled AND s.track_new
     ON CONFLICT (tenant_id, material_id) DO NOTHING`,
    [ids]
  );
  return (res.rowCount ?? 0) > 0;
}

/** Before materials are saved: a material with stock history keeps its unit and stays a simple material. */
export async function assertStockedMaterialsKeepUnitInTx(items: Array<Record<string, unknown>>): Promise<void> {
  const ids = items.map((m) => normalizeMaterialId(m.id));
  const res = await txQuery<{ id: string; name: string; unit: string | null }>(
    `SELECT regexp_replace(m.id, '\\.0$', '') AS id, m.name, m.unit FROM public.master_materials m
     WHERE regexp_replace(m.id, '\\.0$', '') = ANY($1::text[])
       AND EXISTS (SELECT 1 FROM public.stock_movements v WHERE v.material_id = regexp_replace(m.id, '\\.0$', ''))`,
    [ids]
  );
  const stocked = new Map(res.rows.map((r) => [r.id, r]));
  for (const item of items) {
    const was = stocked.get(normalizeMaterialId(item.id));
    if (!was) continue;
    if (isKitKind(item.kind)) {
      throw new InventoryError(409, 'STOCKED_MATERIAL', `«${was.name}» لها حركات في المخزون، فلا تتحول إلى مادة مركبة. أضف مادة مركبة جديدة.`);
    }
    if (!sameUnit(item.unit as string, was.unit)) {
      throw new InventoryError(
        409,
        'STOCKED_UNIT',
        `وحدة «${was.name}» هي «${was.unit || 'بدون وحدة'}» ولها حركات في المخزون بهذه الوحدة، فلا تتغير. أضف مادة جديدة بالوحدة الأخرى.`
      );
    }
  }
}

export async function assertMaterialsHaveNoStockInTx(ids: unknown[]): Promise<void> {
  const res = await txQuery<{ name: string }>(
    `SELECT m.name FROM public.master_materials m
     WHERE regexp_replace(m.id, '\\.0$', '') = ANY($1::text[])
       AND EXISTS (SELECT 1 FROM public.stock_movements v WHERE v.material_id = regexp_replace(m.id, '\\.0$', '')) LIMIT 1`,
    [ids.map(normalizeMaterialId)]
  );
  if (res.rows[0]) {
    throw new InventoryError(409, 'STOCKED_MATERIAL', `«${res.rows[0].name}» لها حركات في المخزون فلا تُحذف. أوقفها من بيانات المادة.`);
  }
}

export interface MovementQuery {
  materialId?: string;
  from?: string;
  to?: string;
  kind?: string;
  before?: number;
  limit: number;
}

/** Newest first, each with the material's quantity after it. */
export async function listMovementsInTx(q: MovementQuery, costs: boolean): Promise<{ rows: StockMovement[]; more: boolean }> {
  const res = await txQuery<StockMovement & { unitCost: number; value: number }>(
    `SELECT * FROM (
       SELECT id::text AS id, id AS n, material_id AS "materialId", warehouse_id AS "warehouseId", to_char(date, 'YYYY-MM-DD') AS date, kind,
              qty::float8 AS qty, SUM(qty) OVER (PARTITION BY material_id ORDER BY id)::float8 AS balance,
              unit_cost::float8 AS "unitCost", value::float8 AS value, estimated, doc_type AS "docType", doc_id AS "docId", note,
              created_by AS "createdBy", created_at AS "createdAt"
       FROM public.stock_movements WHERE ($1::text IS NULL OR material_id = $1)
     ) v
     WHERE ($2::text IS NULL OR date >= $2) AND ($3::text IS NULL OR date <= $3) AND ($4::text IS NULL OR kind = $4)
       AND ($5::bigint IS NULL OR n < $5)
     ORDER BY n DESC LIMIT $6`,
    [q.materialId ? normalizeMaterialId(q.materialId) : null, q.from ?? null, q.to ?? null, q.kind ?? null, q.before ?? null, q.limit + 1]
  );
  const rows = res.rows.slice(0, q.limit).map((r) => {
    const { n: _n, unitCost, value, ...rest } = r as typeof r & { n: unknown };
    return costs ? { ...rest, unitCost, value } : rest;
  });
  return { rows, more: res.rows.length > q.limit };
}

export async function listAdjustmentsInTx(costs: boolean): Promise<unknown[]> {
  const res = await txQuery<{ lines: Array<Record<string, unknown>> }>(
    `SELECT id, kind, to_char(date, 'YYYY-MM-DD') AS date, warehouse_id AS "warehouseId", reason, lines,
            created_by AS "createdBy", created_at AS "createdAt"
     FROM public.stock_adjustments ORDER BY created_at DESC LIMIT 200`
  );
  if (costs) return res.rows;
  return res.rows.map((r) => ({ ...r, lines: r.lines.map(({ unitCost: _c, ...line }) => line) }));
}

// ── Production ────────────────────────────────────────────────────────────────

async function findProduct(serial: string) {
  const res = await txQuery<{ id: string; items: Array<Record<string, unknown>>; created_at: Date }>(
    'SELECT id, items, created_at FROM public.work_orders WHERE items @> $1::jsonb LIMIT 1',
    [JSON.stringify([{ serialNumber: serial }])]
  );
  const order = res.rows[0];
  const product = order?.items.find((i) => String(i.serialNumber ?? '') === serial);
  if (!order || !product) throw new InventoryError(404, 'PRODUCT_NOT_FOUND', 'لم يتم العثور على المنتج.');
  return { order, product };
}

/** The materials of a product: estimated, issued, and what «ready» (or `readyQty` pieces of a batch) would issue. */
export async function getProductionStockInTx(serial: string, costs: boolean, readyQty?: number) {
  const enabled = (await txQuery('SELECT 1 FROM public.inventory_settings WHERE enabled')).rowCount;
  if (!enabled) return { enabled: false, lines: [], removed: [] };
  const { order, product } = await findProduct(serial);
  const materials = await loadMaterialsInTx();
  const issues = await loadIssuesInTx(serial);
  const all = await trackedSinceInTx(materials, null);
  const auto = await trackedSinceInTx(materials, order.created_at);
  const onHand = await txQuery<{ material_id: string; qty: number }>('SELECT material_id, qty::float8 AS qty FROM public.stock_items WHERE tracked');
  const qtyOf = new Map(onHand.rows.map((r) => [r.material_id, r.qty]));
  const cost = await txQuery<{ line_key: string; value: number }>(
    `SELECT line_key, -SUM(value)::float8 AS value FROM public.stock_movements
     WHERE doc_type = 'production' AND doc_id = $1 AND kind <> 'variance' GROUP BY line_key`,
    [serial]
  );
  const costOf = new Map(cost.rows.map((r) => [r.line_key, r.value]));
  const lines = stockLines(product, issues, materials, all);
  const known = new Set(lines.map((l) => l.key));
  const total = batchQtyOf(product);
  const pieces = readyQty === undefined ? total : Math.min(total, Math.max(0, readyQty));
  return {
    enabled: true,
    ready: isReady(product),
    lines: lines.map((l) => {
      const byReady = l.material && movesStock(l.material, auto, materials) ? dueFor(l, product, pieces) : 0;
      return {
        key: l.key,
        name: l.material?.name ?? l.name,
        unit: l.material?.unit ?? l.unit,
        sectionId: l.sectionId,
        materialId: l.material?.id ?? null,
        planned: l.planned,
        issued: l.issue?.issuedQty ?? 0,
        pending: l.pending,
        /** What changing to «ready» issues; 0 for a material counted after the order was made. */
        onReady: byReady,
        settled: l.issue?.settled ?? false,
        problem: l.problem,
        available: l.material ? (qtyOf.get(l.material.id) ?? null) : null,
        ...(costs ? { cost: costOf.get(l.key) ?? 0 } : {}),
      };
    }),
    // Issued for lines the product no longer has: the quantity can still be returned.
    removed: [...issues.values()]
      .filter((i) => !known.has(i.lineKey) && i.issuedQty > EPS)
      .map((i) => ({ key: i.lineKey, name: materials.get(i.materialId)?.name ?? i.materialId, unit: materials.get(i.materialId)?.unit ?? '', issued: i.issuedQty })),
  };
}

export interface IssueInput {
  key: string;
  /** Total this line has taken after this save, so repeating the request changes nothing. */
  issued: number;
  /** The rest will be issued later (by hand, or when the product becomes ready). */
  later: boolean;
  /** For a line the estimate wrote by hand: the material it takes. */
  materialId?: string | null;
}

export async function issueProductionInTx(serial: string, inputs: IssueInput[], by: string, warehouseId?: string | null): Promise<void> {
  const { order, product } = await findProduct(serial);
  const settings = await activeStock();
  if (warehouseId) await assertWarehouseInTx(warehouseId);
  const materials = await loadMaterialsInTx();
  const issues = await loadIssuesInTx(serial);
  const tracked = await trackedSinceInTx(materials, null);
  const lines = new Map(stockLines(product, issues, materials, tracked).map((l) => [l.key, l]));
  for (const input of inputs) {
    const line = lines.get(input.key);
    const issue = issues.get(input.key);
    if (!line && !issue) throw new InventoryError(404, 'LINE_NOT_FOUND', 'تغيّرت بنود المنتج. حدّث الصفحة.');
    const chosen = issue && issue.issuedQty > EPS ? issue.materialId : (input.materialId ?? line?.material?.id ?? issue?.materialId);
    const material = materials.get(normalizeMaterialId(chosen));
    if (!material) throw new InventoryError(422, 'LINE_NOT_LINKED', `اربط البند «${line?.name ?? ''}» بمادة قبل صرفه.`);
    if (!movesStock(material, tracked, materials)) {
      throw new InventoryError(422, 'MATERIAL_NOT_TRACKED', `«${material.name}» غير متابَعة في المخزون، فلا تُصرف.`);
    }
    await setIssuedQtyInTx({
      serial,
      workOrderId: order.id,
      lineKey: input.key,
      materialId: material.id,
      plannedQty: line?.planned ?? issue?.plannedQty ?? 0,
      issuedQty: roundQty(input.issued),
      // Confirmed by hand: going back from «ready» leaves it as the user set it.
      autoQty: 0,
      settled: !input.later,
      settings,
      warehouseId,
      date: localDateISO(),
      by,
      materials,
    });
  }
}
