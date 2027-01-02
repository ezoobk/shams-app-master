/**
 * Proforma → final invoice conversion (pure logic, no React).
 *
 * Proforma invoices are offers only (no payments). Converting creates a final invoice from the lines
 * still open on the proforma:
 * - material / free lines move as they are;
 * - estimate lines can be linked to factory products made from that estimate (work-order items that
 *   are neither sold nor shipped: ready or still in production), one product per unit or a quantity of a
 *   batch, at the proforma's agreed price; the unlinked rest is either sold without a serial number or kept open on
 *   the proforma (and work orders can then be created for it).
 * The proforma stays as the offer record: each line tracks `convertedQty`, and `convertedTo` lists the
 * final invoices made from it, so it can be converted again later for the rest.
 */
import { isBatchLine } from '../../../../config/productionBatch';
import { withoutState } from './batchInvoiceLines';
import type { Invoice, InvoiceItem, WorkOrderItem } from '../../../../types';

/** `availableQty`: pieces of a batch not sold yet. */
export type ConversionProduct = WorkOrderItem & { woId?: string; date?: string; availableQty?: number };

export type RestChoice = 'sell' | 'keep';

export interface ConversionLine {
  /** Index of the line in the proforma's `items`. */
  index: number;
  item: InvoiceItem;
  isEstimate: boolean;
  /** Units still open on the proforma. */
  openQty: number;
  /** Factory products made from this line's estimate, ready ones first. */
  candidates: ConversionProduct[];
}

export interface LineDecision {
  linkedSerials: string[];
  /** Pieces taken from each linked batch, by its number; a unit is always one. */
  batchQty?: Readonly<Record<string, number>>;
  rest: RestChoice;
}

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
};
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const isReady = (p: ConversionProduct) => (p.mfgStatus || p.status) === 'جاهز';
/** Pieces a product can give: a unit gives one. */
const offered = (p: ConversionProduct) => (isBatchLine(p) ? Math.max(0, Math.floor(num(p.availableQty))) : 1);

/** Units of the line covered by the linked products. */
export function linkedUnits(line: ConversionLine, decision: LineDecision | undefined): number {
  if (!decision) return 0;
  return line.candidates
    .filter((c) => decision.linkedSerials.includes(c.serialNumber))
    .reduce((s, c) => s + (isBatchLine(c) ? Math.max(0, Math.floor(num(decision.batchQty?.[c.serialNumber]))) : 1), 0);
}

export function isEstimateLine(item: InvoiceItem): boolean {
  return !item.isMaterial && !item.isCustom && !String(item.serialNumber ?? '').trim() && item.id != null;
}

export function openQtyOf(item: InvoiceItem): number {
  return Math.max(0, round3(num(item.requestedQty, 1) - num(item.convertedQty)));
}

/** True when every line of the proforma has been moved to final invoices. */
export function isFullyConverted(proforma: Pick<Invoice, 'items'>): boolean {
  return (proforma.items || []).length > 0 && (proforma.items || []).every((it) => openQtyOf(it) <= 0);
}

/** Open proforma lines with their matching products (by estimate id: `estimateId`, else the item id). */
export function buildConversionLines(
  proforma: Pick<Invoice, 'items'>,
  availableProducts: readonly ConversionProduct[]
): ConversionLine[] {
  return (proforma.items || [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => openQtyOf(item) > 0)
    .map(({ item, index }) => {
      const isEstimate = isEstimateLine(item);
      const estimateId = String(item.id ?? '');
      const candidates = isEstimate
        ? availableProducts
            .filter((p) => String(p.estimateId ?? p.id ?? '') === estimateId && String(p.serialNumber ?? '').trim())
            .sort((a, b) => Number(isReady(b)) - Number(isReady(a)) || String(a.serialNumber).localeCompare(String(b.serialNumber)))
        : [];
      return { index, item, isEstimate, openQty: openQtyOf(item), candidates };
    });
}

/** Default decisions: link as many products as available (ready first), keep the rest open. */
export function defaultDecisions(lines: readonly ConversionLine[]): Record<number, LineDecision> {
  const taken = new Map<string, number>();
  const out: Record<number, LineDecision> = {};
  for (const line of lines) {
    if (!line.isEstimate) continue;
    let want = Math.floor(line.openQty);
    const linked: string[] = [];
    const batchQty: Record<string, number> = {};
    for (const c of line.candidates) {
      const qty = Math.min(want, offered(c) - (taken.get(c.serialNumber) ?? 0));
      if (qty <= 0) continue;
      linked.push(c.serialNumber);
      if (isBatchLine(c)) batchQty[c.serialNumber] = qty;
      taken.set(c.serialNumber, (taken.get(c.serialNumber) ?? 0) + qty);
      want -= qty;
    }
    out[line.index] = { linkedSerials: linked, batchQty, rest: 'keep' };
  }
  return out;
}

export interface ConversionPlan {
  finalItems: InvoiceItem[];
  /** Proforma items with `convertedQty` advanced. */
  proformaItems: InvoiceItem[];
  /** Estimate lines whose rest stays open on the proforma (candidates for new work orders). */
  remainder: Array<{ item: InvoiceItem; qty: number }>;
  linkedSerials: string[];
}

/** Builds the final invoice lines and the updated proforma lines from the user's decisions. */
export function planConversion(
  proforma: Pick<Invoice, 'items'>,
  lines: readonly ConversionLine[],
  decisions: Readonly<Record<number, LineDecision>>
): ConversionPlan {
  const proformaItems = (proforma.items || []).map((it) => ({ ...it }));
  const finalItems: InvoiceItem[] = [];
  const remainder: ConversionPlan['remainder'] = [];
  const linkedSerials: string[] = [];
  const used = new Map<string, number>();

  for (const line of lines) {
    const src = line.item;
    let moved = 0;
    if (!line.isEstimate) {
      finalItems.push({ ...src, requestedQty: line.openQty, convertedQty: undefined });
      moved = line.openQty;
    } else {
      const decision = decisions[line.index] ?? { linkedSerials: [], rest: 'keep' as RestChoice };
      const bySerial = new Map(line.candidates.map((c) => [c.serialNumber, c]));
      for (const sn of new Set(decision.linkedSerials)) {
        const product = bySerial.get(sn);
        if (!product) continue;
        const wanted = isBatchLine(product) ? Math.floor(num(decision.batchQty?.[sn])) : 1;
        const qty = Math.min(wanted, offered(product) - (used.get(sn) ?? 0), Math.floor(line.openQty) - moved);
        if (qty <= 0) continue;
        used.set(sn, (used.get(sn) ?? 0) + qty);
        linkedSerials.push(sn);
        const { readyQty: _ready, availableQty: _available, ...lineFields } = product;
        finalItems.push({
          ...((isBatchLine(product) ? withoutState(lineFields) : lineFields) as unknown as InvoiceItem),
          desc: product.desc || src.desc,
          requestedQty: qty,
          sellPrice: num(src.sellPrice),
          notes: src.notes || '',
          estimateId: String(src.id ?? ''),
        });
        moved += qty;
      }
      const rest = round3(line.openQty - moved);
      if (rest > 0) {
        if (decision.rest === 'sell') {
          finalItems.push({ ...src, requestedQty: rest, convertedQty: undefined, estimateId: String(src.id ?? '') });
          moved += rest;
        } else {
          remainder.push({ item: src, qty: rest });
        }
      }
    }
    proformaItems[line.index] = { ...src, convertedQty: round3(num(src.convertedQty) + moved) };
  }
  return { finalItems, proformaItems, remainder, linkedSerials };
}
