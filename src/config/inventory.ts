import { explodeComposite, isKitKind, normalizeMaterialId, withCompositeCosts, type CompositeMaterialLike } from './compositeMaterials';
import { resolveUnitCode } from './units';
import { sameUnit } from './materialDetails';

/**
 * Inventory rules shared by the API server and the web client (docs/design/inventory.md): how a movement
 * changes a material's quantity, value and average cost, and what each kind of movement is called.
 */

export const MOVEMENT_KINDS = {
  opening: 'رصيد افتتاحي',
  purchase: 'شراء',
  purchase_return: 'مرتجع شراء',
  sale: 'بيع',
  sale_return: 'مرتجع بيع',
  production: 'صرف إنتاج',
  production_return: 'إرجاع من الإنتاج',
  open_order: 'أمر عمل مفتوح',
  count: 'جرد',
  adjust: 'تسوية',
  transfer: 'تحويل بين المخازن',
  assembly_out: 'استعمال في تصنيع مسبق',
  assembly_in: 'ناتج تصنيع مسبق',
  variance: 'فرق تكلفة',
} as const;
export type MovementKind = keyof typeof MOVEMENT_KINDS;

/** What was done with a document's stock; the id opens it. */
export type StockDocType = 'purchase' | 'invoice' | 'production' | 'open_order' | 'adjustment' | 'transfer' | 'assembly';

export const ADJUST_REASONS = ['جرد', 'تالف', 'مفقود', 'استعمال داخلي', 'تصحيح خطأ إدخال'] as const;

export interface StockState {
  qty: number;
  value: number;
  /** Null until a first cost is known. */
  avg: number | null;
}

export interface StockStep {
  state: StockState;
  /** Signed value of the movement itself. */
  value: number;
  unitCost: number;
  /** A cost difference to record as its own movement (quantity 0), so the ledger adds up to the value. */
  variance: number;
}

export const EPS = 0.0005;
export const roundQty = (n: number): number => Math.round((Number(n) || 0) * 1000) / 1000;
const roundCost = (n: number): number => Math.round((Number(n) || 0) * 1_000_000) / 1_000_000;

/**
 * One movement of `qty` (signed). `value` is its cost when known (what was paid, or what a returned quantity
 * went out at); otherwise it moves at the average, or at `fallback` while there is none.
 *
 * In: the average becomes (value on hand + incoming) ÷ quantity. Coming in to an empty or negative stock, it
 * becomes the incoming cost. Out: leaves at the average and does not change it.
 */
export function stockStep(before: StockState, move: { qty: number; value?: number | null; fallback?: number }): StockStep {
  const qty = roundQty(move.qty);
  const known = move.value != null;
  const newQty = roundQty(before.qty + qty);
  let value = known ? roundQty(move.value as number) : roundQty(qty * (before.avg ?? move.fallback ?? 0));
  // Emptying the stock at its average takes whatever value is left, so rounding never stays behind.
  if (!known && Math.abs(newQty) < EPS && before.qty > EPS) value = roundQty(-before.value);

  const reached = roundQty(before.value + value);
  let avg = before.avg;
  let target = reached;
  if (before.qty > EPS && newQty > EPS && reached >= 0) {
    if (known || qty > 0) avg = roundCost(reached / newQty);
  } else {
    if (known && qty > 0 && before.qty <= EPS) avg = roundCost(value / qty);
    const fromEmpty = Math.abs(before.qty) < EPS && Math.abs(before.value) < EPS;
    if (Math.abs(newQty) < EPS) target = 0;
    else if (avg != null && !fromEmpty) target = roundQty(newQty * avg);
  }
  return {
    state: { qty: newQty, value: target, avg },
    value,
    unitCost: roundCost(qty !== 0 ? value / qty : 0),
    variance: roundQty(target - reached),
  };
}

/**
 * The price of a quantity already received changes by `amount`. What is still on hand takes its share into
 * the average; the share of what was sold or used is recorded as a cost difference.
 */
export function stockRevalue(before: StockState, amount: number, receivedQty: number): StockStep {
  const onHand = Math.max(0, Math.min(before.qty, receivedQty));
  const kept = receivedQty > 0 ? roundQty((amount * onHand) / receivedQty) : 0;
  const value = roundQty(before.value + kept);
  const avg = before.qty > EPS && value >= 0 ? roundCost(value / before.qty) : before.avg;
  const target = before.qty > EPS && value >= 0 ? value : before.value;
  return {
    state: { qty: before.qty, value: target, avg },
    value: roundQty(amount),
    unitCost: 0,
    variance: roundQty(target - roundQty(before.value + amount)),
  };
}

/** How many of the material's unit one `unit` is; null when the two do not convert. */
export function stockUnitFactor(unit: string | null | undefined, material: { unit?: string | null; altUnits?: ReadonlyArray<AltUnit> | null }): number | null {
  if (!unit?.trim() || !material.unit?.trim() || sameUnit(unit, material.unit)) return 1;
  const alt = (material.altUnits ?? []).find((a) => sameUnit(a.unit, unit));
  if (alt && Number(alt.factor) > 0) return Number(alt.factor);
  return STANDARD_FACTORS[`${resolveUnitCode(unit)}>${resolveUnitCode(material.unit)}`] ?? null;
}

/** Labour is priced like a material but there is none of it on a shelf. */
export const isTimeUnit = (unit: string | null | undefined): boolean => ['hour', 'day'].includes(resolveUnitCode(unit) ?? '');

/** Another unit a material is bought or sold in: one of it is `factor` of the material's own unit. */
export interface AltUnit {
  unit: string;
  factor: number;
}

const STANDARD_FACTORS: Record<string, number> = { 'cm>m': 0.01, 'm>cm': 100, 'kg>ton': 0.001, 'ton>kg': 1000 };

export interface Warehouse {
  id: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface StockItem {
  materialId: string;
  tracked: boolean;
  startsOn: string;
  qty: number;
  reorderLevel: number | null;
  /** Quantity per warehouse id. */
  byWarehouse: Record<string, number>;
  /** Costs are sent only to whoever may see them. */
  avgCost?: number | null;
  value?: number;
  lastCost?: number | null;
  lastPurchaseOn?: string | null;
}

export interface InventoryState {
  enabled: boolean;
  /** False until the company activates stock for the first time. */
  everEnabled: boolean;
  startDate: string | null;
  trackNew: boolean;
  warehouses: Warehouse[];
  items: StockItem[];
  costsVisible: boolean;
}

export interface StockMovement {
  id: string;
  materialId: string;
  warehouseId: string;
  date: string;
  kind: MovementKind;
  qty: number;
  balance: number;
  unitCost?: number;
  value?: number;
  estimated: boolean;
  docType: StockDocType;
  docId: string;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface StockTransfer {
  id: string;
  date: string;
  fromId: string;
  toId: string;
  lines: Array<{ materialId: string; qty: number }>;
  note: string | null;
  createdBy: string | null;
}

/** A semi-finished material made ahead: its parts out, itself in. */
export interface StockAssembly {
  id: string;
  date: string;
  warehouseId: string;
  materialId: string;
  qty: number;
  value?: number;
  /** `stocked` false: labour, or a material stock does not follow, counted at its card price. */
  parts: Array<{ materialId: string; qty: number; value?: number; stocked: boolean }>;
  note: string | null;
  createdBy: string | null;
  cancelled: boolean;
  cancelledBy: string | null;
}

export interface ReportProduct {
  serial: string;
  name: string;
  estimated: number;
  /** Issued materials at their stock cost; the estimate's price for what was not issued. */
  actual: number;
  issued: number;
  /** After the invoice's discount; null while not sold in the period. */
  revenue: number | null;
  invoiceId: string | null;
}

export interface InventoryReport {
  materials: Array<{ id: string; name: string; unit: string; qty: number; revenue: number; cost: number }>;
  products: ReportProduct[];
  /** Sales whose cost stock does not know: free lines, materials it does not follow. */
  uncosted: number;
  /** On hand, by days since something last went out. */
  idle: Array<{ id: string; name: string; unit: string; qty: number; value: number; lastOut: string | null; days: number }>;
}

export type StockLevel = 'negative' | 'out' | 'low' | 'ok';

export function stockLevel(item: Pick<StockItem, 'qty' | 'reorderLevel'>): StockLevel {
  if (item.qty < -EPS) return 'negative';
  if (item.reorderLevel != null && item.qty <= item.reorderLevel) return item.qty <= EPS ? 'out' : 'low';
  return item.qty <= EPS ? 'out' : 'ok';
}

export const stockMap = (items: ReadonlyArray<StockItem>): Map<string, StockItem> =>
  new Map(items.filter((i) => i.tracked).map((i) => [normalizeMaterialId(i.materialId), i]));

/** The same items as one warehouse holds them; all of them when none is given. */
export const stockIn = (items: ReadonlyArray<StockItem>, warehouseId?: string | null): StockItem[] =>
  warehouseId ? items.map((i) => ({ ...i, qty: i.byWarehouse[warehouseId] ?? 0 })) : [...items];

export const activeWarehouses = (state: Pick<InventoryState, 'warehouses'> | null | undefined): Warehouse[] =>
  (state?.warehouses ?? []).filter((w) => w.isActive);

/**
 * How `total` taken out of stock spreads over warehouses, given what each gave so far: more comes from
 * `warehouseId`; less goes back there first, up to what it gave, then to the others.
 */
export function spreadIssue(given: ReadonlyMap<string, number>, total: number, warehouseId: string): Map<string, number> {
  const next = new Map([...given].filter(([, q]) => q > EPS));
  let diff = roundQty(total - [...next.values()].reduce((s, q) => s + q, 0));
  if (diff > 0) next.set(warehouseId, roundQty((next.get(warehouseId) ?? 0) + diff));
  const order = [warehouseId, ...[...next.keys()].filter((w) => w !== warehouseId)];
  for (const w of order) {
    if (diff > -EPS) break;
    const back = Math.min(next.get(w) ?? 0, -diff);
    next.set(w, roundQty((next.get(w) ?? 0) - back));
    diff = roundQty(diff + back);
  }
  return new Map([...next].filter(([, q]) => q > EPS));
}

/** «12.5 متر» without trailing zeros. */
export const formatQty = (n: number): string => roundQty(n).toLocaleString('en-US', { maximumFractionDigits: 3 });

/**
 * What of a material can be sold or used now. A composite has no balance of its own: it is as many as its
 * scarcest followed part allows. Null when stock follows neither it nor any part of it.
 */
export function availableQty(
  materialId: unknown,
  materials: ReadonlyArray<CompositeMaterialLike>,
  items: ReadonlyMap<string, StockItem>
): number | null {
  const id = normalizeMaterialId(materialId);
  const material = materials.find((m) => normalizeMaterialId(m.id) === id);
  if (!material || !isKitKind(material.kind)) return items.get(id)?.qty ?? null;
  let least: number | null = null;
  // Exploded for many, because the parts of one are rounded.
  for (const [part, qty] of explodeComposite([...materials], id, 1000)) {
    const item = items.get(part);
    if (!item || !(qty > 0)) continue;
    const makes = roundQty((item.qty * 1000) / qty);
    if (least === null || makes < least) least = makes;
  }
  return least;
}

/** Material prices as estimates use them; `cardPrice` keeps the price the average replaced. */
export function withStockCosts<T extends CompositeMaterialLike & { cardPrice?: number }>(materials: T[], items: ReadonlyArray<StockItem>): T[] {
  const costs = new Map(items.filter((i) => i.tracked && Number(i.avgCost) > 0).map((i) => [normalizeMaterialId(i.materialId), roundQty(i.avgCost!)]));
  if (costs.size === 0) return materials;
  return withCompositeCosts(
    materials.map((m) => {
      const cost = costs.get(normalizeMaterialId(m.id));
      return cost === undefined ? m : { ...m, defaultPrice: cost, cardPrice: Number(m.defaultPrice) || 0 };
    }),
    costs
  );
}

export interface StockLine {
  isMaterial?: boolean;
  materialId?: string | number | null;
  unit?: string | null;
  requestedQty?: number | string;
  qty?: number | string;
}

/** Followed materials the lines ask more of than there is. `saved`: lines already taken out by the same document. */
export function overStock(
  lines: ReadonlyArray<StockLine>,
  saved: ReadonlyArray<StockLine>,
  materials: ReadonlyArray<CompositeMaterialLike & { name?: string; unit?: string | null; altUnits?: ReadonlyArray<AltUnit> | null }>,
  items: ReadonlyArray<StockItem>
): Array<{ id: string; name: string; unit: string; needed: number; available: number }> {
  const byId = new Map(materials.map((m) => [normalizeMaterialId(m.id), m]));
  const stock = stockMap(items);
  const needs = (list: ReadonlyArray<StockLine>) => {
    const sum = new Map<string, number>();
    for (const line of list) {
      const id = normalizeMaterialId(line.materialId);
      const material = line.isMaterial ? byId.get(id) : undefined;
      if (!material) continue;
      const qty = (Number(line.requestedQty ?? line.qty) || 0) * (stockUnitFactor(line.unit, material) ?? 1);
      const parts = isKitKind(material.kind) ? explodeComposite([...materials], id, qty) : new Map([[id, qty]]);
      for (const [part, q] of parts) sum.set(part, (sum.get(part) ?? 0) + q);
    }
    return sum;
  };
  const before = needs(saved);
  return [...needs(lines)].flatMap(([id, qty]) => {
    const item = stock.get(id);
    const needed = roundQty(qty);
    if (!item) return [];
    const available = roundQty(item.qty + (before.get(id) ?? 0));
    const material = byId.get(id);
    return needed > available + EPS && needed > (before.get(id) ?? 0) + EPS
      ? [{ id, name: material?.name ?? id, unit: material?.unit ?? '', needed, available }]
      : [];
  });
}

const DOC_LABELS: Record<StockDocType, string> = {
  purchase: 'فاتورة شراء',
  invoice: 'فاتورة',
  production: 'منتج',
  open_order: 'أمر عمل مفتوح',
  adjustment: 'تسوية',
  transfer: 'تحويل',
  assembly: 'تصنيع مسبق',
};

/** The document behind a movement, as shown under it. */
export const movementSource = (m: Pick<StockMovement, 'docType' | 'docId'>): string =>
  `${DOC_LABELS[m.docType] ?? m.docType} ${m.docId}`;
