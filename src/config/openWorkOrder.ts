/**
 * Open work order (أمر عمل مفتوح): cost lines added while the job runs, plus the contractor's percentage on
 * the total spent. Shared by the server (closing into a final invoice) and the client (editor and print).
 */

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

/** How the customer sees the lines on print, PDF and the final invoice. */
export const OPEN_ORDER_PRESENTATIONS = ['cost_plus_markup', 'inclusive'] as const;
export type OpenOrderPresentation = (typeof OPEN_ORDER_PRESENTATIONS)[number];

export const OPEN_ORDER_PRESENTATION_LABELS: Record<OpenOrderPresentation, { title: string; hint: string }> = {
  cost_plus_markup: {
    title: 'البنود بسعر التكلفة + سطر «نسبة المقاول»',
    hint: 'يرى العميل ما صُرف فعلاً، ثم النسبة في سطر مستقل.',
  },
  inclusive: {
    title: 'الأسعار بعد إضافة النسبة',
    hint: 'تُوزّع النسبة على البنود ولا يظهر سطر النسبة.',
  },
};

export interface OpenOrderLine {
  id: string;
  date: string;
  kind: OpenOrderLineKind;
  desc: string;
  qty: number;
  unitCost: number;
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

export interface CustomerFacingLine {
  date: string | null;
  kind: OpenOrderLineKind | null;
  desc: string;
  qty: number;
  unitPrice: number;
  total: number;
  /** The «نسبة المقاول» line (cost_plus_markup only). */
  isMarkup: boolean;
}

export const markupLineLabel = (percent: number): string => `نسبة المقاول (${normalizeMarkupPercent(percent)}%)`;

/**
 * Lines as the customer sees them. Both forms add up to exactly `due`: in the inclusive form each line
 * carries the percentage, and rounding is settled on the largest line so no fils are lost.
 */
export function customerFacingLines(
  lines: ReadonlyArray<OpenOrderLine>,
  markupPercent: number,
  presentation: OpenOrderPresentation
): CustomerFacingLine[] {
  const totals = computeOpenOrderTotals(lines, markupPercent);
  const priced = lines
    .filter((l) => lineCost(l) !== 0)
    .map((l) => ({ date: l.date || null, kind: l.kind, desc: l.desc, qty: Number(l.qty) || 0, unitCost: Number(l.unitCost) || 0 }));

  if (presentation === 'cost_plus_markup') {
    const out: CustomerFacingLine[] = priced.map((l) => ({
      date: l.date,
      kind: l.kind,
      desc: l.desc,
      qty: l.qty,
      unitPrice: round3(l.unitCost),
      total: lineCost(l),
      isMarkup: false,
    }));
    if (totals.markup > 0) {
      out.push({ date: null, kind: null, desc: markupLineLabel(totals.markupPercent), qty: 1, unitPrice: totals.markup, total: totals.markup, isMarkup: true });
    }
    return out;
  }

  const factor = 1 + totals.markupPercent / 100;
  const out: CustomerFacingLine[] = priced.map((l) => {
    const total = round3(lineCost(l) * factor);
    return { date: l.date, kind: l.kind, desc: l.desc, qty: l.qty, unitPrice: l.qty ? round3(total / l.qty) : total, total, isMarkup: false };
  });
  const diff = round3(totals.due - out.reduce((s, l) => round3(s + l.total), 0));
  if (diff !== 0 && out.length > 0) {
    let big = 0;
    for (let i = 1; i < out.length; i += 1) if (Math.abs(out[i].total) > Math.abs(out[big].total)) big = i;
    const line = out[big];
    line.total = round3(line.total + diff);
    // A quantity that no longer divides the corrected total is shown as one lot.
    if (line.qty && round3(line.unitPrice * line.qty) !== line.total) {
      line.unitPrice = line.total;
      line.qty = 1;
    }
  }
  return out;
}
