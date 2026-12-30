import { isKitKind, normalizeMaterialId } from '../../src/config/compositeMaterials';
import { EPS, roundQty, type StockAssembly, type StockTransfer } from '../../src/config/inventory';
import { localDateISO } from '../../src/utils/localDate';
import { txQuery } from '../db/tenantContext';
import { loadMaterialsInTx } from './inventoryDocuments';
import { assertWarehouseInTx, InventoryError, loadStockItemsInTx, postMovesInTx, postTransferInTx, type StockMove } from './inventoryLedger';
import { activeStock, TENANT } from './inventoryService';

/** Warehouses, transfers between them, and semi-finished materials made ahead (migration 055). */

async function assertNameFree(name: string, exceptId?: string): Promise<void> {
  const res = await txQuery('SELECT 1 FROM public.warehouses WHERE lower(btrim(name)) = lower(btrim($1)) AND id <> $2', [name, exceptId ?? '']);
  if (res.rowCount) throw new InventoryError(409, 'WAREHOUSE_NAME_TAKEN', 'يوجد مخزن آخر بهذا الاسم.');
}

export async function createWarehouseInTx(name: string): Promise<{ id: string }> {
  await activeStock();
  await assertNameFree(name);
  // Warehouses are never deleted, so counting them gives a free number.
  const res = await txQuery<{ id: string }>(
    `INSERT INTO public.warehouses (tenant_id, id, name)
     SELECT ${TENANT}, 'WH' || (COUNT(*) + 1), $1 FROM public.warehouses RETURNING id`,
    [name]
  );
  return res.rows[0];
}

export async function updateWarehouseInTx(id: string, patch: { name?: string; isDefault?: true; isActive?: boolean }): Promise<void> {
  await activeStock();
  const res = await txQuery<{ is_default: boolean; is_active: boolean }>('SELECT is_default, is_active FROM public.warehouses WHERE id = $1', [id]);
  const row = res.rows[0];
  if (!row) throw new InventoryError(404, 'WAREHOUSE_NOT_FOUND', 'المخزن غير موجود. حدّث الصفحة.');
  if (patch.name) {
    await assertNameFree(patch.name, id);
    await txQuery('UPDATE public.warehouses SET name = $2 WHERE id = $1', [id, patch.name]);
  }
  if (patch.isActive === false && row.is_active) {
    if (row.is_default) throw new InventoryError(409, 'WAREHOUSE_IS_DEFAULT', 'هذا هو المخزن الرئيسي. اجعل مخزناً آخر رئيسياً ثم أوقفه.');
    const left = await txQuery('SELECT 1 FROM public.stock_balances WHERE warehouse_id = $1 AND qty <> 0 LIMIT 1', [id]);
    if (left.rowCount) throw new InventoryError(409, 'WAREHOUSE_NOT_EMPTY', 'في هذا المخزن كميات. حوّلها إلى مخزن آخر أو سوِّها ثم أوقفه.');
  }
  if (patch.isActive !== undefined) await txQuery('UPDATE public.warehouses SET is_active = $2 WHERE id = $1', [id, patch.isActive]);
  if (patch.isDefault && !row.is_default) {
    await assertWarehouseInTx(id);
    await txQuery('UPDATE public.warehouses SET is_default = FALSE WHERE is_default');
    await txQuery('UPDATE public.warehouses SET is_default = TRUE WHERE id = $1', [id]);
  }
}

export interface StockQtyLine {
  materialId: string;
  qty: number;
}

function mergeLines(lines: StockQtyLine[]): StockQtyLine[] {
  const merged = new Map<string, number>();
  for (const l of lines) {
    const id = normalizeMaterialId(l.materialId);
    merged.set(id, roundQty((merged.get(id) ?? 0) + l.qty));
  }
  return [...merged].map(([materialId, qty]) => ({ materialId, qty })).filter((l) => l.qty >= EPS);
}

export async function transferStockInTx(params: {
  from: string;
  to: string;
  lines: StockQtyLine[];
  note?: string | null;
  by: string;
}): Promise<{ id: string }> {
  await activeStock();
  if (params.from === params.to) throw new InventoryError(422, 'SAME_WAREHOUSE', 'اختر مخزنين مختلفين.');
  // Out of a stopped one is allowed: a return may have brought something back to it.
  await assertWarehouseInTx(params.to);
  const lines = mergeLines(params.lines);
  if (lines.length === 0) throw new InventoryError(422, 'NOTHING_TO_TRANSFER', 'اكتب كمية مادة واحدة على الأقل.');
  const there = await txQuery<{ material_id: string; qty: number }>(
    'SELECT material_id, qty::float8 AS qty FROM public.stock_balances WHERE warehouse_id = $1 AND material_id = ANY($2::text[])',
    [params.from, lines.map((l) => l.materialId)]
  );
  const onHand = new Map(there.rows.map((r) => [r.material_id, r.qty]));
  const short = lines.find((l) => l.qty > (onHand.get(l.materialId) ?? 0) + EPS);
  if (short) {
    const name = (await loadMaterialsInTx()).get(short.materialId)?.name ?? short.materialId;
    throw new InventoryError(409, 'TRANSFER_ABOVE_STOCK', `الموجود من «${name}» في المخزن المحوَّل منه ${roundQty(onHand.get(short.materialId) ?? 0)} فقط.`);
  }
  const seq = await txQuery<{ n: number }>('SELECT COUNT(*)::int AS n FROM public.stock_transfers');
  const id = `TRF-${String(seq.rows[0].n + 1).padStart(4, '0')}`;
  const date = localDateISO();
  await txQuery(
    `INSERT INTO public.stock_transfers (tenant_id, id, date, from_warehouse_id, to_warehouse_id, lines, note, created_by)
     VALUES (${TENANT}, $1, $2::date, $3, $4, $5::jsonb, $6, $7)`,
    [id, date, params.from, params.to, JSON.stringify(lines), params.note || null, params.by]
  );
  await postTransferInTx({ id, date, from: params.from, to: params.to, note: params.note, by: params.by }, lines);
  return { id };
}

export async function listTransfersInTx(): Promise<StockTransfer[]> {
  const res = await txQuery<StockTransfer>(
    `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, from_warehouse_id AS "fromId", to_warehouse_id AS "toId", lines, note,
            created_by AS "createdBy" FROM public.stock_transfers ORDER BY created_at DESC LIMIT 200`
  );
  return res.rows;
}

/**
 * Makes a semi-finished material ahead of its use: its parts leave stock at the average and it enters at what
 * they cost. Labour and materials stock does not follow count at the price on their card.
 */
export async function assembleInTx(params: {
  materialId: string;
  qty: number;
  parts: StockQtyLine[];
  warehouseId?: string | null;
  note?: string | null;
  by: string;
}): Promise<{ id: string }> {
  const settings = await activeStock();
  const warehouseId = params.warehouseId || settings.defaultWarehouseId;
  await assertWarehouseInTx(warehouseId);
  const materials = await loadMaterialsInTx();
  const materialId = normalizeMaterialId(params.materialId);
  const material = materials.get(materialId);
  const qty = roundQty(params.qty);
  if (material?.kind !== 'semi') throw new InventoryError(422, 'NOT_SEMI_FINISHED', 'اختر مادة شبه مصنّعة.');
  if (qty < EPS) throw new InventoryError(422, 'INVALID_QTY', 'اكتب الكمية المصنوعة.');
  const parts = mergeLines(params.parts);
  if (parts.length === 0) throw new InventoryError(422, 'NO_PARTS', 'اكتب ما استُعمل من مكوّن واحد على الأقل.');
  if (parts.some((p) => p.materialId === materialId)) throw new InventoryError(422, 'INVALID_PART', 'لا تُصنع المادة من نفسها.');
  const items = await loadStockItemsInTx([materialId, ...parts.map((p) => p.materialId)]);
  if (!items.has(materialId)) {
    throw new InventoryError(422, 'MATERIAL_NOT_TRACKED', `«${material.name}» غير متابَعة في المخزون. ابدأ متابعتها من قائمة الأرصدة أولاً.`);
  }
  const prices = await txQuery<{ id: string; price: number }>(
    `SELECT regexp_replace(id, '\\.0$', '') AS id, default_price::float8 AS price FROM public.master_materials`
  );
  const priceOf = new Map(prices.rows.map((r) => [r.id, r.price]));
  const seq = await txQuery<{ n: number }>('SELECT COUNT(*)::int AS n FROM public.stock_assemblies');
  const id = `ASM-${String(seq.rows[0].n + 1).padStart(4, '0')}`;
  const date = localDateISO();
  const base = { warehouseId, date, docType: 'assembly' as const, docId: id, note: params.note };
  const saved: StockAssembly['parts'] = [];
  const outs: StockMove[] = [];
  for (const part of parts) {
    const used = materials.get(part.materialId);
    if (!used) throw new InventoryError(404, 'MATERIAL_NOT_FOUND', 'إحدى المواد لم تعد موجودة. حدّث الصفحة.');
    if (isKitKind(used.kind)) throw new InventoryError(422, 'INVALID_PART', `«${used.name}» مادة مركبة، اكتب مكوناتها.`);
    if (items.has(part.materialId)) outs.push({ ...base, materialId: part.materialId, qty: -part.qty, kind: 'assembly_out' });
    else saved.push({ ...part, value: roundQty(part.qty * (priceOf.get(part.materialId) ?? 0)), stocked: false });
  }
  const values = await postMovesInTx(outs, params.by, items);
  outs.forEach((o, i) => saved.push({ materialId: o.materialId, qty: -o.qty, value: roundQty(-values[i]), stocked: true }));
  const value = roundQty(saved.reduce((s, p) => s + (p.value ?? 0), 0));
  await postMovesInTx([{ ...base, materialId, qty, value, kind: 'assembly_in' }], params.by, items);
  await txQuery(
    `INSERT INTO public.stock_assemblies (tenant_id, id, date, warehouse_id, material_id, qty, value, parts, note, created_by)
     VALUES (${TENANT}, $1, $2::date, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
    [id, date, warehouseId, materialId, qty, value, JSON.stringify(saved), params.note || null, params.by]
  );
  return { id };
}

export async function cancelAssemblyInTx(id: string, by: string): Promise<void> {
  await activeStock();
  const res = await txQuery<{ material_id: string; warehouse_id: string; qty: number; cancelled_at: Date | null }>(
    'SELECT material_id, warehouse_id, qty::float8 AS qty, cancelled_at FROM public.stock_assemblies WHERE id = $1',
    [id]
  );
  const doc = res.rows[0];
  if (!doc) throw new InventoryError(404, 'ASSEMBLY_NOT_FOUND', 'لم يتم العثور على عملية التصنيع. حدّث الصفحة.');
  if (doc.cancelled_at) throw new InventoryError(409, 'ALREADY_CANCELLED', 'أُلغيت هذه العملية من قبل.');
  const left = await txQuery<{ qty: number }>('SELECT qty::float8 AS qty FROM public.stock_balances WHERE material_id = $1 AND warehouse_id = $2', [
    doc.material_id,
    doc.warehouse_id,
  ]);
  if ((left.rows[0]?.qty ?? 0) < doc.qty - EPS) {
    throw new InventoryError(409, 'ASSEMBLY_USED', 'استُعمل جزء من الناتج أو نُقل من مخزنه، فلا تُلغى العملية. صحّح الكميات بتسوية.');
  }
  const moved = await txQuery<{ material_id: string; warehouse_id: string; kind: 'assembly_out' | 'assembly_in'; qty: number; value: number }>(
    `SELECT material_id, warehouse_id, kind, SUM(qty)::float8 AS qty, SUM(value)::float8 AS value FROM public.stock_movements
     WHERE doc_type = 'assembly' AND doc_id = $1 AND kind <> 'variance' GROUP BY material_id, warehouse_id, kind ORDER BY kind DESC, material_id`,
    [id]
  );
  const items = await loadStockItemsInTx(moved.rows.map((r) => r.material_id));
  if (!items.has(doc.material_id) || moved.rows.some((r) => !items.has(r.material_id))) {
    throw new InventoryError(409, 'MATERIAL_NOT_TRACKED', 'توقفت متابعة إحدى مواد هذه العملية، فلا تُلغى.');
  }
  await postMovesInTx(
    moved.rows.map((r) => ({
      materialId: r.material_id,
      warehouseId: r.warehouse_id,
      qty: -r.qty,
      value: -r.value,
      kind: r.kind,
      date: localDateISO(),
      docType: 'assembly' as const,
      docId: id,
      note: 'إلغاء التصنيع',
    })),
    by,
    items
  );
  await txQuery('UPDATE public.stock_assemblies SET cancelled_at = NOW(), cancelled_by = $2 WHERE id = $1', [id, by]);
}

export async function listAssembliesInTx(costs: boolean): Promise<StockAssembly[]> {
  const res = await txQuery<StockAssembly>(
    `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, warehouse_id AS "warehouseId", material_id AS "materialId", qty::float8 AS qty,
            value::float8 AS value, parts, note, created_by AS "createdBy", cancelled_at IS NOT NULL AS cancelled, cancelled_by AS "cancelledBy"
     FROM public.stock_assemblies ORDER BY created_at DESC LIMIT 200`
  );
  if (costs) return res.rows;
  return res.rows.map(({ value: _v, parts, ...r }) => ({ ...r, parts: parts.map(({ value: _p, ...p }) => p) }));
}
