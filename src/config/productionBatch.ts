/**
 * Manufacturing orders by batch (docs/design/production-batches.md). A work-order line is either one unit
 * with a serial number of its own, or a batch: many identical pieces under one number. `batchQty` marks a
 * batch line (the cart's leftover `requestedQty` never does); sold and shipped pieces are always counted
 * from the final invoices and the shipping orders, never stored on the line.
 */
import { isIndustryKey } from './industryProfiles';

export type NumberingMode = 'unit' | 'batch';

/** A single issue may make this many separate orders, and a batch line may hold this many pieces. */
export const MAX_UNIT_ORDERS = 1000;
export const MAX_BATCH_QTY = 100_000;

const READY = 'جاهز';
const IN_PRODUCTION = 'قيد التصنيع';
const SOLD = 'مباع';

interface BatchFields {
  batchQty?: number | null;
  readyQty?: number | null;
  mfgStatus?: string;
  status?: string;
}

const count = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const isBatchLine = (item: BatchFields | null | undefined): boolean => item?.batchQty != null;

/** Pieces on the line: 1 for a unit with its own serial number. */
export const batchQtyOf = (item: BatchFields): number => (isBatchLine(item) ? Math.max(1, count(item.batchQty)) : 1);

/** A printed batch order of several products starts with a page listing them. */
export const batchHasList = (items: ReadonlyArray<BatchFields>): boolean => items.length > 1 && items.some((i) => isBatchLine(i));

export const readyQtyOf = (item: BatchFields): number => {
  if (isBatchLine(item)) return Math.min(batchQtyOf(item), count(item.readyQty));
  return (item.mfgStatus || item.status) === READY ? 1 : 0;
};

/** The batch line with this many ready pieces; its state is «ready» only when all of them are. */
export function withReadyQty<T extends BatchFields>(item: T, readyQty: number): T {
  const ready = Math.min(batchQtyOf(item), count(readyQty));
  const status = ready >= batchQtyOf(item) ? READY : IN_PRODUCTION;
  return { ...item, readyQty: ready, mfgStatus: status, status };
}

/** A sale marks a unit «sold»; a batch line keeps its manufacturing state. */
export function markedSold<T extends BatchFields>(item: T): T {
  if (isBatchLine(item)) return item;
  return { ...item, status: SOLD, mfgStatus: item.mfgStatus || (item.status === READY ? READY : IN_PRODUCTION) };
}

/** The number of line `index` of a batch order: «WO-2027-0012-01». */
export const batchLineNumber = (orderId: string, index: number): string =>
  `${orderId}-${String(index + 1).padStart(2, '0')}`;

/** Companies that never chose keep one number per unit. */
export const resolveNumbering = (value: unknown): NumberingMode => (value === 'batch' ? 'batch' : 'unit');

/** What a new company starts with: trailers are numbered one by one, other products by batch. */
export const numberingForIndustry = (industry: unknown): NumberingMode =>
  isIndustryKey(industry) && industry !== 'trailers' ? 'batch' : 'unit';

interface SoldLine {
  serialNumber?: string | null;
  serialNumbers?: string[] | null;
  requestedQty?: number | string | null;
  qty?: number | string | null;
}

const add = (map: Map<string, number>, serial: unknown, qty: number) => {
  const key = String(serial ?? '').trim();
  if (key) map.set(key, (map.get(key) ?? 0) + qty);
};

/** Pieces sold under each product number, over the final invoices other than `exceptId`. */
export function soldQtyBySerial(
  invoices: ReadonlyArray<{ id?: string; type?: string; items?: readonly SoldLine[] | null }>,
  exceptId?: string | null
): Map<string, number> {
  const out = new Map<string, number>();
  for (const inv of invoices) {
    if (inv?.type !== 'نهائية' || (exceptId && inv.id === exceptId)) continue;
    for (const line of Array.isArray(inv.items) ? inv.items : []) {
      if (line.serialNumber) add(out, line.serialNumber, Number(line.requestedQty ?? line.qty) || 1);
      else for (const serial of line.serialNumbers ?? []) add(out, serial, 1);
    }
  }
  return out;
}

/** Pieces shipped under each product number, over the shipping orders other than `exceptId`. */
export function shippedQtyBySerial(
  orders: ReadonlyArray<{
    id?: string;
    items?: ReadonlyArray<{ serialNumber?: string | null; sn?: string | null; qty?: number | string | null }> | null;
  }>,
  exceptId?: string | null
): Map<string, number> {
  const out = new Map<string, number>();
  for (const so of orders) {
    if (!so || (exceptId && so.id === exceptId)) continue;
    for (const line of Array.isArray(so.items) ? so.items : []) add(out, line.serialNumber || line.sn, Number(line.qty) || 1);
  }
  return out;
}

/** A sold product by name; a batch says how many of its pieces were sold. */
export const soldProductName = (line: { desc?: unknown; requestedQty?: unknown; batchQty?: unknown }): string => {
  const name = String(line.desc ?? '') || 'منتج';
  return line.batchQty != null ? `${name} × ${Number(line.requestedQty) || 1}` : name;
};

export interface IssueLine {
  desc?: string;
  qty: number;
  mode: NumberingMode;
}

export interface IssueSummary {
  unitOrders: number;
  batchLines: number;
  batchPieces: number;
}

export function summarizeIssue(lines: readonly IssueLine[]): IssueSummary {
  const batch = lines.filter((l) => l.mode === 'batch' && count(l.qty) > 0);
  return {
    unitOrders: lines.filter((l) => l.mode === 'unit').reduce((s, l) => s + count(l.qty), 0),
    batchLines: batch.length,
    batchPieces: batch.reduce((s, l) => s + count(l.qty), 0),
  };
}

const counted = (n: number, one: string, two: string, few: string, many: string): string => {
  if (n === 1) return one;
  if (n === 2) return two;
  const rest = n % 100;
  return `${n} ${rest >= 3 && rest <= 10 ? few : many}`;
};

/** «10 أوامر منفصلة، وأمر دفعة واحد فيه صنفان (120 قطعة)». */
export function issueSummaryText(s: IssueSummary): string {
  const parts: string[] = [];
  if (s.unitOrders > 0) parts.push(counted(s.unitOrders, 'أمر منفصل واحد', 'أمران منفصلان', 'أوامر منفصلة', 'أمراً منفصلاً'));
  if (s.batchLines > 0) {
    const kinds = counted(s.batchLines, 'صنف واحد', 'صنفان', 'أصناف', 'صنفاً');
    parts.push(`أمر دفعة واحد فيه ${kinds} (${counted(s.batchPieces, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة')})`);
  }
  return parts.join('، و');
}

/** Why these lines cannot be issued, or null. */
export function issueProblem(lines: readonly IssueLine[]): string | null {
  if (lines.length === 0) return 'لا توجد أصناف لإصدارها.';
  const bad = lines.find((l) => !(Number.isInteger(Number(l.qty)) && Number(l.qty) >= 1));
  if (bad) return `اكتب كمية «${bad.desc || 'المنتج'}» عدداً صحيحاً من 1 فأكثر.`;
  if (lines.some((l) => l.mode === 'batch' && l.qty > MAX_BATCH_QTY)) return `كمية الصنف في الدفعة لا تتجاوز ${MAX_BATCH_QTY}.`;
  if (summarizeIssue(lines).unitOrders > MAX_UNIT_ORDERS) {
    return `لا يمكن إصدار أكثر من ${MAX_UNIT_ORDERS} أمر منفصل في مرة واحدة. قسّمها على مرات، أو أصدرها دفعة.`;
  }
  return null;
}
