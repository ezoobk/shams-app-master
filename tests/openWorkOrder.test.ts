import { describe, expect, it } from 'vitest';
import {
  computeOpenOrderTotals,
  customerFacingLines,
  markupLineLabel,
  normalizeMarkupPercent,
  type OpenOrderLine,
} from '../src/config/openWorkOrder';

const line = (id: string, kind: OpenOrderLine['kind'], qty: number, unitCost: number, desc = id): OpenOrderLine => ({
  id,
  date: '2026-12-01',
  kind,
  desc,
  qty,
  unitCost,
});

describe('open work order totals', () => {
  it('adds the contractor percentage on the total spent', () => {
    const t = computeOpenOrderTotals([line('a', 'materials', 10, 100), line('b', 'labour', 1, 500)], 20, 600);
    expect(t).toMatchObject({ spent: 1500, markupPercent: 20, markup: 300, due: 1800, paid: 600, remaining: 1200 });
    expect(t.byKind).toEqual({ materials: 1000, labour: 500, transport: 0, other: 0 });
  });

  it('shows money paid ahead as a negative remaining', () => {
    expect(computeOpenOrderTotals([line('a', 'other', 1, 100)], 0, 150).remaining).toBe(-50);
  });

  it('clamps odd percentages', () => {
    expect(normalizeMarkupPercent(-5)).toBe(0);
    expect(normalizeMarkupPercent('abc')).toBe(0);
    expect(normalizeMarkupPercent(5000)).toBe(1000);
    expect(normalizeMarkupPercent(12.5)).toBe(12.5);
  });
});

describe('customer-facing lines', () => {
  const lines = [line('a', 'materials', 3, 111.11), line('b', 'labour', 1, 77.77), line('empty', 'other', 0, 0)];

  it('cost + contractor line: lines at cost, then the percentage line', () => {
    const out = customerFacingLines(lines, 15, 'cost_plus_markup');
    expect(out.map((l) => l.total)).toEqual([333.33, 77.77, 61.665]);
    expect(out[2]).toMatchObject({ isMarkup: true, desc: markupLineLabel(15), qty: 1 });
  });

  it('inclusive: no percentage line, and the lines add up to the amount due exactly', () => {
    const due = computeOpenOrderTotals(lines, 15).due;
    const out = customerFacingLines(lines, 15, 'inclusive');
    expect(out.some((l) => l.isMarkup)).toBe(false);
    expect(out).toHaveLength(2);
    expect(Math.round(out.reduce((s, l) => s + l.total, 0) * 1000) / 1000).toBe(due);
    for (const l of out) expect(Math.round(l.qty * l.unitPrice * 1000) / 1000).toBe(l.total);
  });

  it('no percentage line when the percentage is zero', () => {
    expect(customerFacingLines(lines, 0, 'cost_plus_markup').some((l) => l.isMarkup)).toBe(false);
  });
});
