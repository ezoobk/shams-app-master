/**
 * Open work order (أمر عمل مفتوح): cost lines added while the job runs, plus the contractor's percentage on
 * the total spent. Shared by the server (closing into a final invoice) and the client (editor and print).
 */
import { normalizeSearchText } from '../utils/searchText';
import { normalizeMaterialId } from './compositeMaterials';

export const OPEN_ORDER_LINE_KINDS = ['materials', 'labour', 'transport', 'other'] as const;
export type OpenOrderLineKind = (typeof OPEN_ORDER_LINE_KINDS)[number];

export const OPEN_ORDER_LINE_KIND_LABELS: Record<OpenOrderLineKind, string> = {
  materials: 'مواد',
  labour: 'عمالة',
  transport: 'نقل',
  other: 'أخرى',
};

export const DEFAULT_MARKUP_PERCENT = 20;
export const MAX_OPEN_ORDER_LINES = 500;
/** A line's unit when none was chosen, and for lines saved before units existed. */
export const DEFAULT_LINE_UNIT = 'بند';
export const lineUnit = (unit: unknown): string => (typeof unit === 'string' && unit.trim()) || DEFAULT_LINE_UNIT;

/** How the customer sees the lines on print and PDF. */
export const OPEN_ORDER_PRESENTATIONS = ['cost_plus_markup', 'inclusive', 'quantities'] as const;
export type OpenOrderPresentation = (typeof OPEN_ORDER_PRESENTATIONS)[number];

export const OPEN_ORDER_PRESENTATION_LABELS: Record<OpenOrderPresentation, { title: string; hint: string }> = {
  cost_plus_markup: {
    title: 'البنود بسعر التكلفة + سطر «نسبة الزيادة والمكسب»',
    hint: 'يرى العميل ما صُرف فعلاً، ثم النسبة في سطر مستقل.',
  },
  inclusive: {
    title: 'الأسعار بعد إضافة النسبة',
    hint: 'تُوزّع النسبة على البنود ولا يظهر سطر النسبة.',
  },
  quantities: {
    title: 'كميات فقط بدون أسعار',
    hint: 'لا يظهر أي سعر أو نسبة أو إجمالي أو دفعة.',
  },
};

export interface OpenOrderLine {
  id: string;
  date: string;
  kind: OpenOrderLineKind;
  desc: string;
  qty: number;
  unit: string;
  unitCost: number;
  /** Picked from the materials list: its quantity is taken from stock. */
  materialId?: string;
}

export interface OpenOrderTotals {
  /** Total spent (sum of line costs). */
  spent: number;
  markupPercent: number;
  /** Contractor's share on the total spent. */
  markup: number;
  /** What the customer owes for the job: spent + markup. */
  due: number;
  paid: number;
  /** due − paid; negative when the customer paid ahead of the work. */
  remaining: number;
  byKind: Record<OpenOrderLineKind, number>;
}

export const round3 = (n: number): number => Math.round((Number(n) || 0) * 1000) / 1000;

export const lineCost = (line: Pick<OpenOrderLine, 'qty' | 'unitCost'>): number =>
  round3((Number(line.qty) || 0) * (Number(line.unitCost) || 0));

export function normalizeMarkupPercent(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(1000, round3(n));
}

export function computeOpenOrderTotals(
  lines: ReadonlyArray<Pick<OpenOrderLine, 'kind' | 'qty' | 'unitCost'>>,
  markupPercent: number,
  paid = 0
): OpenOrderTotals {
  const byKind: Record<OpenOrderLineKind, number> = { materials: 0, labour: 0, transport: 0, other: 0 };
  let spent = 0;
  for (const line of lines) {
    const cost = lineCost(line);
    spent = round3(spent + cost);
    const kind = OPEN_ORDER_LINE_KINDS.includes(line.kind) ? line.kind : 'other';
    byKind[kind] = round3(byKind[kind] + cost);
  }
  const pct = normalizeMarkupPercent(markupPercent);
  const markup = round3((spent * pct) / 100);
  const due = round3(spent + markup);
  const paidRounded = round3(paid);
  return { spent, markupPercent: pct, markup, due, paid: paidRounded, remaining: round3(due - paidRounded), byKind };
}

/** Asked by the editor and by the server. Dates are YYYY-MM-DD, so they compare as text. */
export function openOrderDatesProblem(startDate?: string | null, deliveryDate?: string | null): string | null {
  return startDate && deliveryDate && deliveryDate < startDate ? 'تاريخ التسليم لا يكون قبل تاريخ البدء.' : null;
}

export interface LineSuggestion {
  desc: string;
  kind: OpenOrderLineKind;
  unit: string;
  /** A material of the company, not an earlier description: picking it takes the quantity from stock. */
  materialId?: string;
  /** What the material costs now. */
  cost?: number;
}

/** The company's materials before earlier descriptions, which are left out when they say the same. */
export function withMaterialSuggestions(
  materials: ReadonlyArray<{ id: string | number; name: string; unit?: string | null; defaultPrice?: number }>,
  earlier: ReadonlyArray<LineSuggestion>
): LineSuggestion[] {
  const own = materials.map((m): LineSuggestion => ({
    desc: m.name,
    kind: 'materials',
    unit: lineUnit(m.unit),
    materialId: normalizeMaterialId(m.id),
    cost: Number(m.defaultPrice) || 0,
  }));
  const names = new Set(own.map((s) => normalizeSearchText(s.desc)));
  return [...own, ...earlier.filter((s) => !names.has(normalizeSearchText(s.desc)))];
}

/** Descriptions used in earlier orders, each once with its latest kind and unit. Orders come newest first. */
export function lineSuggestions(orders: ReadonlyArray<{ createdAt: string; lines: ReadonlyArray<OpenOrderLine> }>): LineSuggestion[] {
  const seen = new Map<string, LineSuggestion>();
  for (const order of [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    for (const line of [...order.lines].reverse()) {
      const desc = line.desc.trim();
      const key = normalizeSearchText(desc);
      if (key && !seen.has(key)) seen.set(key, { desc, kind: line.kind, unit: lineUnit(line.unit) });
    }
  }
  return [...seen.values()];
}

/** Suggestions holding every typed word; those starting with the typed text come first. */
export function matchLineSuggestions(all: ReadonlyArray<LineSuggestion>, typed: string, limit = 8): LineSuggestion[] {
  const query = normalizeSearchText(typed);
  if (!query) return [];
  const words = query.split(' ');
  const starts: LineSuggestion[] = [];
  const holds: LineSuggestion[] = [];
  for (const s of all) {
    if (!s.materialId && s.desc === typed.trim()) continue;
    const text = normalizeSearchText(s.desc);
    if (text.startsWith(query)) starts.push(s);
    else if (words.every((w) => text.includes(w))) holds.push(s);
  }
  return [...starts, ...holds].slice(0, limit);
}

export interface CustomerFacingLine {
  /** The order line it came from; a fixed word for the lines added here. */
  id: string;
  date: string | null;
  kind: OpenOrderLineKind | null;
  desc: string;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  /** The «نسبة الزيادة والمكسب» line (cost_plus_markup only). */
  isMarkup: boolean;
}

export const markupLineLabel = (percent: number): string => `نسبة الزيادة والمكسب (${normalizeMarkupPercent(percent)}%)`;

/**
 * Lines as the customer sees them. Both priced forms add up to exactly `due`: in the inclusive form each line
 * carries the percentage, and rounding is settled on one line so no fils are lost.
 */
export function customerFacingLines(
  lines: ReadonlyArray<OpenOrderLine>,
  markupPercent: number,
  presentation: OpenOrderPresentation
): CustomerFacingLine[] {
  if (presentation === 'quantities') {
    // A line whose cost is not known yet still counts as work or material on the job.
    return lines
      .filter((l) => l.desc.trim() || lineCost(l) !== 0)
      .map((l) => ({ id: l.id, date: l.date || null, kind: l.kind, desc: l.desc, qty: Number(l.qty) || 0, unit: lineUnit(l.unit), unitPrice: 0, total: 0, isMarkup: false }));
  }
  const totals = computeOpenOrderTotals(lines, markupPercent);
  const priced = lines
    .filter((l) => lineCost(l) !== 0)
    .map((l) => ({ id: l.id, date: l.date || null, kind: l.kind, desc: l.desc, qty: Number(l.qty) || 0, unit: lineUnit(l.unit), unitCost: Number(l.unitCost) || 0 }));

  if (presentation === 'cost_plus_markup') {
    const out: CustomerFacingLine[] = priced.map((l) => ({
      id: l.id,
      date: l.date,
      kind: l.kind,
      desc: l.desc,
      qty: l.qty,
      unit: l.unit,
      unitPrice: round3(l.unitCost),
      total: lineCost(l),
      isMarkup: false,
    }));
    if (totals.markup > 0) {
      out.push({ id: 'markup', date: null, kind: null, desc: markupLineLabel(totals.markupPercent), qty: 1, unit: '', unitPrice: totals.markup, total: totals.markup, isMarkup: true });
    }
    return out;
  }

  const factor = 1 + totals.markupPercent / 100;
  const out: CustomerFacingLine[] = priced.map((l) => {
    // The total is quantity × the rounded price, as the invoice works it out again whenever it is saved.
    const unitPrice = round3(l.unitCost * factor);
    return { id: l.id, date: l.date, kind: l.kind, desc: l.desc, qty: l.qty, unit: l.unit, unitPrice, total: round3(unitPrice * l.qty), isMarkup: false };
  });
  const diff = round3(totals.due - out.reduce((s, l) => round3(s + l.total), 0));
  if (diff !== 0 && out.length > 0) {
    // Prefer a line whose quantity still divides its corrected total, so every quantity stays as entered.
    const corrected = (l: CustomerFacingLine) => {
      const total = round3(l.total + diff);
      const unitPrice = round3(total / l.qty);
      return { total, unitPrice, divides: round3(unitPrice * l.qty) === total };
    };
    const bySize = [...out].sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
    const line = bySize.find((l) => corrected(l).divides) ?? bySize[0];
    const { total, unitPrice, divides } = corrected(line);
    line.total = total;
    // Otherwise the largest line is shown as one lot.
    line.unitPrice = divides ? unitPrice : total;
    if (!divides) {
      line.qty = 1;
      line.unit = DEFAULT_LINE_UNIT;
    }
  }
  return out;
}

export interface OpenOrderPrintContent {
  lines: CustomerFacingLine[];
  /** Some lines were left out: the paper then says nothing of the whole order's value or receipts. */
  partial: boolean;
  /** Sum of the printed lines, with their share of the percentage. */
  total: number;
}

/** What the paper lists. The percentage is worked out on the printed lines alone, so it does not give away the rest. */
export function openOrderPrintContent(
  lines: ReadonlyArray<OpenOrderLine>,
  markupPercent: number,
  presentation: OpenOrderPresentation,
  excluded: ReadonlySet<string>
): OpenOrderPrintContent {
  const partial = customerFacingLines(lines, markupPercent, presentation).some((l) => !l.isMarkup && excluded.has(l.id));
  const printed = customerFacingLines(lines.filter((l) => !excluded.has(l.id)), markupPercent, presentation);
  return { lines: printed, partial, total: printed.reduce((s, l) => round3(s + l.total), 0) };
}
