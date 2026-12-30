import { normalizeMaterialId } from '../../src/config/compositeMaterials';
import { EPS, roundQty, stockRevalue, stockStep, type MovementKind, type StockDocType, type StockState } from '../../src/config/inventory';
import { localDateISO } from '../../src/utils/localDate';
import { txQuery } from '../db/tenantContext';

/**
 * The stock ledger: the only place that writes movements, quantities and averages. Callers say what a
 * document should have moved; what it already moved is read back and only the difference is written, so
 * saving twice never counts twice. Plan: docs/design/inventory.md
 */

export class InventoryError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'InventoryError';
  }
}

export interface StockSettings {
  startDate: string;
  defaultWarehouseId: string;
  trackNew: boolean;
}

/**
 * The company's stock settings when stock is on, holding them until the transaction ends: stock changes of
 * one company happen one after the other, so two sales of the last piece cannot read the same balance.
 */
export async function lockStockInTx(): Promise<StockSettings | null> {
  const res = await txQuery<{ start_date: string; track_new: boolean }>(
    `SELECT to_char(start_date, 'YYYY-MM-DD') AS start_date, track_new FROM public.inventory_settings WHERE enabled FOR UPDATE`
  );
  const row = res.rows[0];
  if (!row) return null;
  const wh = await txQuery<{ id: string }>('SELECT id FROM public.warehouses WHERE is_default');
  return { startDate: row.start_date, trackNew: row.track_new, defaultWarehouseId: wh.rows[0]?.id ?? MAIN_WAREHOUSE_ID };
}

export const MAIN_WAREHOUSE_ID = 'WH1';

export async function assertWarehouseInTx(id: string): Promise<void> {
  const res = await txQuery('SELECT 1 FROM public.warehouses WHERE id = $1 AND is_active', [id]);
  if (!res.rowCount) throw new InventoryError(422, 'WAREHOUSE_NOT_FOUND', 'المخزن المختار غير موجود أو موقوف. اختر مخزناً آخر.');
}

interface ItemRow {
  materialId: string;
  startsOn: string;
  startsAt: Date;
  state: StockState;
  fallback: number;
}

const num = (v: unknown): number => Number(v) || 0;

/** The tracked ones among these materials, with their state. */
export async function loadStockItemsInTx(materialIds: Iterable<string>): Promise<Map<string, ItemRow>> {
  const ids = [...new Set([...materialIds].map(normalizeMaterialId))].filter(Boolean);
  if (ids.length === 0) return new Map();
  const res = await txQuery<{
    material_id: string;
    starts_on: string;
    starts_at: Date;
    qty: string;
    value: string;
    avg_cost: string | null;
    last_cost: string | null;
    default_price: string | null;
  }>(
    `SELECT s.material_id, to_char(s.starts_on, 'YYYY-MM-DD') AS starts_on, s.starts_at, s.qty::text, s.value::text,
            s.avg_cost::text, s.last_cost::text, m.default_price::text
     FROM public.stock_items s
     LEFT JOIN public.master_materials m ON m.tenant_id = s.tenant_id AND regexp_replace(m.id, '\\.0$', '') = s.material_id
     WHERE s.tracked AND s.material_id = ANY($1::text[])`,
    [ids]
  );
  return new Map(
    res.rows.map((r) => [
      r.material_id,
      {
        materialId: r.material_id,
        startsOn: r.starts_on,
        startsAt: r.starts_at,
        state: { qty: num(r.qty), value: num(r.value), avg: r.avg_cost === null ? null : num(r.avg_cost) },
        fallback: num(r.last_cost) || num(r.default_price),
      },
    ])
  );
}

export interface StockMove {
  materialId: string;
  warehouseId: string;
  /** Signed. 0 with `receivedQty`: the price of a quantity already received changes by `value`. */
  qty: number;
  /** Signed cost when known; otherwise it moves at the average. */
  value?: number | null;
  receivedQty?: number;
  kind: MovementKind;
  date: string;
  docType: StockDocType;
  docId: string;
  lineKey?: string;
  note?: string | null;
}

type Entry = Pick<StockMove, 'materialId' | 'warehouseId' | 'date' | 'docType' | 'docId' | 'lineKey' | 'note'>;

const ledgerWriter = (by: string) => (m: Entry, kind: MovementKind, qty: number, unitCost: number, value: number, estimated: boolean) =>
  txQuery(
    `INSERT INTO public.stock_movements
         (tenant_id, material_id, warehouse_id, date, kind, qty, unit_cost, value, estimated, doc_type, doc_id, line_key, note, created_by)
       VALUES (NULLIF(current_setting('app.current_tenant', true), '')::uuid, $1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [m.materialId, m.warehouseId, m.date, kind, qty, unitCost, value, estimated, m.docType, m.docId, m.lineKey ?? '', m.note ?? null, by]
  );

const addToBalance = (materialId: string, warehouseId: string, qty: number) =>
  txQuery(
    `INSERT INTO public.stock_balances (tenant_id, material_id, warehouse_id, qty)
     VALUES (NULLIF(current_setting('app.current_tenant', true), '')::uuid, $1, $2, $3)
     ON CONFLICT (tenant_id, material_id, warehouse_id) DO UPDATE SET qty = public.stock_balances.qty + EXCLUDED.qty`,
    [materialId, warehouseId, roundQty(qty)]
  );

/**
 * Moves quantities between two warehouses at the average. The company has as much as before, so neither the
 * average nor the value changes.
 */
export async function postTransferInTx(
  doc: { id: string; date: string; from: string; to: string; note?: string | null; by: string },
  lines: Array<{ materialId: string; qty: number }>
): Promise<void> {
  const items = await loadStockItemsInTx(lines.map((l) => l.materialId));
  const insert = ledgerWriter(doc.by);
  for (const { materialId, qty } of lines) {
    const item = items.get(materialId);
    if (!item) throw new InventoryError(409, 'MATERIAL_NOT_TRACKED', 'إحدى المواد غير متابَعة في المخزون. حدّث الصفحة.');
    const cost = item.state.avg ?? 0;
    const value = roundQty(cost * qty);
    const entry = { materialId, date: doc.date, docType: 'transfer' as const, docId: doc.id, note: doc.note };
    await insert({ ...entry, warehouseId: doc.from }, 'transfer', -qty, cost, -value, false);
    await insert({ ...entry, warehouseId: doc.to }, 'transfer', qty, cost, value, false);
    await addToBalance(materialId, doc.from, -qty);
    await addToBalance(materialId, doc.to, qty);
  }
}

/** Writes the moves in order. Materials that are not tracked are skipped. Returns the signed value of each. */
export async function postMovesInTx(moves: StockMove[], by: string, loaded?: Map<string, ItemRow>): Promise<number[]> {
  const items = loaded ?? (await loadStockItemsInTx(moves.map((m) => m.materialId)));
  const values: number[] = [];
  const insert = ledgerWriter(by);
  for (const move of moves) {
    const item = items.get(move.materialId);
    const revalue = move.receivedQty !== undefined;
    if (!item || (!revalue && Math.abs(roundQty(move.qty)) < EPS)) {
      values.push(0);
      continue;
    }
    const estimated = !revalue && move.value == null && item.state.avg === null;
    const step = revalue
      ? stockRevalue(item.state, num(move.value), move.receivedQty as number)
      : stockStep(item.state, { qty: move.qty, value: move.value, fallback: item.fallback });
    item.state = step.state;
    await insert(move, move.kind, revalue ? 0 : roundQty(move.qty), step.unitCost, step.value, estimated);
    if (Math.abs(step.variance) >= EPS) await insert(move, 'variance', 0, 0, step.variance, false);
    await txQuery(
      `UPDATE public.stock_items SET qty = $2, value = $3, avg_cost = $4, updated_at = NOW() WHERE material_id = $1`,
      [move.materialId, step.state.qty, step.state.value, step.state.avg]
    );
    if (!revalue) await addToBalance(move.materialId, move.warehouseId, move.qty);
    values.push(step.value);
  }
  return values;
}

export interface DesiredStock {
  materialId: string;
  warehouseId: string;
  /** Signed: in is positive, out is negative. */
  qty: number;
  /** What an incoming quantity cost. */
  value?: number;
}

export interface ReconcileInput {
  docType: StockDocType;
  docId: string;
  /** One line of a document whose lines are settled apart (production). */
  lineKey?: string;
  desired: DesiredStock[];
  /** Date of the document; differences to what it moved before are dated today. */
  date: string;
  kind: MovementKind;
  /** Kind of a movement that takes some of it back. */
  undoKind?: MovementKind;
  note?: string | null;
  by: string;
  /** May a material this document never moved be moved now? (Not when it was counted after the document.) */
  counts?: (item: { startsOn: string; startsAt: Date }) => boolean;
}

/** Brings what a document moved to what it should have moved. True when anything was written. */
export async function reconcileInTx(input: ReconcileInput): Promise<boolean> {
  const { docType, docId, lineKey } = input;
  const res = await txQuery<{ material_id: string; warehouse_id: string; qty: string; value: string }>(
    `SELECT material_id, warehouse_id, SUM(qty)::text AS qty, SUM(value)::text AS value
     FROM public.stock_movements
     WHERE doc_type = $1 AND doc_id = $2 AND kind <> 'variance' ${lineKey === undefined ? '' : 'AND line_key = $3'}
     GROUP BY material_id, warehouse_id`,
    lineKey === undefined ? [docType, docId] : [docType, docId, lineKey]
  );
  const keyOf = (m: string, w: string) => `${m}\u0000${w}`;
  const recorded = new Map(res.rows.map((r) => [keyOf(r.material_id, r.warehouse_id), { qty: num(r.qty), value: num(r.value) }]));
  const everMoved = new Set(res.rows.map((r) => r.material_id));
  const wanted = new Map<string, { qty: number; value: number; known: boolean }>();
  for (const d of input.desired) {
    const key = keyOf(normalizeMaterialId(d.materialId), d.warehouseId);
    const sum = wanted.get(key) ?? { qty: 0, value: 0, known: false };
    wanted.set(key, { qty: roundQty(sum.qty + d.qty), value: sum.value + (d.value ?? 0), known: sum.known || d.value !== undefined });
  }
  const keys = [...new Set([...recorded.keys(), ...wanted.keys()])].sort();
  const items = await loadStockItemsInTx(keys.map((k) => k.split('\u0000')[0]));
  const today = localDateISO();
  const ins: StockMove[] = [];
  const outs: StockMove[] = [];
  for (const key of keys) {
    const [materialId, warehouseId] = key.split('\u0000');
    const item = items.get(materialId);
    if (!item) continue;
    if (!everMoved.has(materialId) && input.counts && !input.counts(item)) continue;
    const was = recorded.get(key) ?? { qty: 0, value: 0 };
    const now = wanted.get(key) ?? { qty: 0, value: 0, known: false };
    const base = {
      materialId,
      warehouseId,
      docType,
      docId,
      lineKey,
      note: input.note ?? null,
      date: Math.abs(was.qty) < EPS && input.date ? input.date : today,
    };
    const isIn = now.qty > EPS || was.qty > EPS;
    if (isIn && now.known && was.qty > EPS && now.qty > EPS) {
      // Same purchase at another price: first the price of what was received, then the quantity.
      const priceChange = roundQty((now.value / now.qty) * was.qty - was.value);
      if (Math.abs(priceChange) >= 0.005) ins.push({ ...base, qty: 0, value: priceChange, receivedQty: was.qty, kind: input.kind });
    }
    const diff = roundQty(now.qty - was.qty);
    if (Math.abs(diff) < EPS) continue;
    const undoing = Math.sign(diff) !== Math.sign(isIn ? 1 : -1);
    let value: number | null = null;
    if (isIn && now.known && now.qty > EPS) value = roundQty((now.value / now.qty) * diff);
    else if (undoing && Math.abs(was.qty) > EPS) value = roundQty((was.value / was.qty) * diff);
    const move: StockMove = { ...base, qty: diff, value, kind: undoing ? (input.undoKind ?? input.kind) : input.kind };
    (diff > 0 ? ins : outs).push(move);
  }
  const moves = [...ins, ...outs];
  if (moves.length > 0) await postMovesInTx(moves, input.by, items);
  return moves.length > 0;
}
