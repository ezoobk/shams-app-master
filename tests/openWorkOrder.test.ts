import { describe, expect, it } from 'vitest';
import type { Invoice } from '../src/types';
import { invoiceItemQty } from '../src/utils/invoiceItemQty';
import { buildInitialInvoiceDraft } from '../src/views/Invoices/InvoiceEditor/utils/invoiceEditorMath';
import {
  computeOpenOrderTotals,
  customerFacingLines,
  lineSuggestions,
  markupLineLabel,
  matchLineSuggestions,
  normalizeMarkupPercent,
  openOrderDatesProblem,
  openOrderPrintContent,
  type OpenOrderLine,
} from '../src/config/openWorkOrder';
import {
  buildProductionInvoice,
  linkableProductionInvoices,
  productionInvoiceProblem,
  productionInvoicesOf,
  productionInvoicesTotal,
} from '../src/config/productionInvoice';

const line = (id: string, kind: OpenOrderLine['kind'], qty: number, unitCost: number, desc = id): OpenOrderLine => ({
  id,
  date: '2026-12-01',
  kind,
  desc,
  qty,
  unit: 'بند',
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

  it('both forms: the invoice adds up to the amount due when it works the lines out again', () => {
    for (let i = 0; i < 3000; i += 1) {
      const many = Array.from({ length: 1 + (i % 4) }, (_, k) => ({
        id: String(k), date: '', kind: 'materials' as const, desc: 'x', unit: 'م²',
        qty: 1 + ((i * 7 + k * 3) % 12), unitCost: (100 + ((i * 131 + k * 977) % 90000)) / 100,
      }));
      const pct = ((i * 37) % 4000) / 100;
      const { due } = computeOpenOrderTotals(many, pct);
      for (const form of ['inclusive', 'cost_plus_markup'] as const) {
        const again = customerFacingLines(many, pct, form).reduce((s, l) => s + Math.round(l.unitPrice * l.qty * 1000) / 1000, 0);
        expect(Math.round(again * 1000) / 1000).toBe(due);
      }
    }
  });

  it('lines left out of the print leave no trace: total and percentage cover the printed lines only', () => {
    const three = [...lines, line('c', 'transport', 2, 20)];
    for (const form of ['inclusive', 'cost_plus_markup'] as const) {
      const whole = openOrderPrintContent(three, 15, form, new Set(['deleted']));
      expect(whole).toMatchObject({ partial: false, total: computeOpenOrderTotals(three, 15).due });
      const some = openOrderPrintContent(three, 15, form, new Set(['b']));
      expect(some).toEqual({
        lines: customerFacingLines([three[0], three[2], three[3]], 15, form),
        partial: true,
        total: computeOpenOrderTotals([three[0], three[3]], 15).due,
      });
    }
  });

  it('quantities only: no price anywhere, and lines without a cost yet are listed', () => {
    const withUnpriced = [...lines, line('later', 'materials', 7, 0)];
    const out = openOrderPrintContent(withUnpriced, 15, 'quantities', new Set(['empty']));
    expect(out.lines.map((l) => [l.desc, l.qty, l.unitPrice, l.total, l.isMarkup])).toEqual([
      ['a', 3, 0, 0, false], ['b', 1, 0, 0, false], ['later', 7, 0, 0, false],
    ]);
    expect(out.total).toBe(0);
  });

  it('no percentage line when the percentage is zero', () => {
    expect(customerFacingLines(lines, 0, 'cost_plus_markup').some((l) => l.isMarkup)).toBe(false);
  });
});

describe('units, dates and suggestions', () => {
  it('prints each line with its unit; the percentage line has none, and lines saved before units read as «بند»', () => {
    const old = { ...line('old', 'materials', 2, 10), unit: undefined } as unknown as OpenOrderLine;
    const out = customerFacingLines([{ ...line('a', 'materials', 3, 10), unit: 'كيس' }, old], 20, 'cost_plus_markup');
    expect(out.map((l) => l.unit)).toEqual(['كيس', 'بند', '']);
    expect(customerFacingLines([old], 20, 'quantities')[0].unit).toBe('بند');
  });

  it('a line shown as one lot is not «1 كيس»', () => {
    const out = customerFacingLines([{ ...line('a', 'materials', 7, 11.111), unit: 'كيس' }], 13, 'inclusive');
    expect(out[0].qty === 1 ? out[0].unit : 'كيس').toBe(out[0].qty === 1 ? 'بند' : 'كيس');
    const lots = Array.from({ length: 400 }, (_, i) => customerFacingLines([{ ...line('a', 'materials', 7, 1 + i / 1000), unit: 'كيس' }], 13, 'inclusive')[0]);
    expect(lots.some((l) => l.qty === 1)).toBe(true);
    for (const l of lots) expect(l.unit).toBe(l.qty === 1 ? 'بند' : 'كيس');
  });

  it('refuses a delivery before the start, and nothing else', () => {
    expect(openOrderDatesProblem('2026-12-10', '2026-12-09')).toContain('تاريخ التسليم');
    for (const [s, d] of [['2026-12-10', '2026-12-10'], ['2026-12-10', '2027-01-01'], ['', '2026-01-01'], ['2026-12-10', ''], [null, null]])
      expect(openOrderDatesProblem(s, d)).toBeNull();
  });

  it('suggests each earlier description once, with its latest kind and unit', () => {
    const all = lineSuggestions([
      { createdAt: '2026-01-01T00:00:00Z', lines: [{ ...line('1', 'other', 1, 5, 'إسمنت أبيض'), unit: 'قطعة' }, line('2', 'labour', 1, 5, 'أجرة بنّاء')] },
      { createdAt: '2026-05-01T00:00:00Z', lines: [{ ...line('3', 'materials', 1, 5, 'اسمنت ابيض '), unit: 'كيس' }, line('4', 'other', 1, 5, '  ')] },
    ]);
    expect(all).toEqual([
      { desc: 'اسمنت ابيض', kind: 'materials', unit: 'كيس' },
      { desc: 'أجرة بنّاء', kind: 'labour', unit: 'بند' },
    ]);
  });

  it('matches while typing: starting text first, any letter form, never what is already written', () => {
    const all = ['رمل وإسمنت', 'إسمنت أسود', 'حديد'].map((desc) => ({ desc, kind: 'materials' as const, unit: 'بند' }));
    expect(matchLineSuggestions(all, 'اسمنت').map((s) => s.desc)).toEqual(['إسمنت أسود', 'رمل وإسمنت']);
    expect(matchLineSuggestions(all, 'اسود اسم').map((s) => s.desc)).toEqual(['إسمنت أسود']);
    expect(matchLineSuggestions(all, 'حديد')).toEqual([]);
    expect(matchLineSuggestions(all, '  ')).toEqual([]);
    expect(matchLineSuggestions(all, 'س', 1)).toHaveLength(1);
  });
});

describe('invoices closed from an open order before the quantity fix', () => {
  it('the invoice screen reads the quantity from the old field', () => {
    const saved = {
      id: 'X', type: 'نهائية', date: '2026-12-24', customerName: 'ع', total: 300, netTotal: 300,
      items: [{ desc: 'أ', qty: 25, sellPrice: 10, total: 250 }, { desc: 'ب', qty: 1, sellPrice: 50, total: 50 }],
    } as unknown as Invoice;
    const draft = buildInitialInvoiceDraft(saved, null, []);
    expect(draft.items.map((i) => i.requestedQty)).toEqual([25, 1]);
    expect(invoiceItemQty({ requestedQty: 3, qty: 9 })).toBe(3);
    expect(invoiceItemQty({})).toBe(1);
  });
});

describe('production invoices of an open order', () => {
  const rows = [
    { id: '1', desc: ' تركيب ', qty: 2, price: 150.5 },
    { id: '2', desc: '', qty: 1, price: '' as const },
  ];
  const build = (id: string, orderId: string) =>
    buildProductionInvoice({
      id, date: '2026-12-24T10:00:00', order: { id: orderId, title: 'فيلا' }, technicianName: ' أحمد ', specialty: 'أعمال كهرباء', rows, notes: '',
    });

  it('builds a production invoice linked to the order, without the blank rows', () => {
    const inv = build('T1', 'OWO-1');
    expect(inv).toMatchObject({ type: 'إنتاجية', customerName: 'أحمد', openWorkOrderId: 'OWO-1', total: 301, netTotal: 301 });
    expect(inv.items).toHaveLength(1);
    expect(inv.items[0]).toMatchObject({ desc: 'تركيب', requestedQty: 2, sellPrice: 150.5, technicianName: 'أحمد' });
  });

  it('lists only the order\'s own production invoices', () => {
    const list = [build('T1', 'OWO-1'), build('T2', 'OWO-2'), { ...build('T3', 'OWO-1'), type: 'نهائية' }];
    const own = productionInvoicesOf('OWO-1', list);
    expect(own.map((i) => i.id)).toEqual(['T1']);
    expect(productionInvoicesTotal(own)).toBe(301);
  });

  it('offers for linking only production invoices of no order and no manufactured product', () => {
    const free = { ...build('T1', 'OWO-1'), openWorkOrderId: null };
    const newer = { ...build('T4', 'OWO-1'), openWorkOrderId: undefined, date: '2026-12-25T09:00:00' };
    const ofProduct = { ...free, id: 'T2', items: [{ desc: 'خزان', serialNumber: 'SN-1' }] };
    const list = [free, ofProduct, build('T3', 'OWO-2'), { ...free, id: 'F1', type: 'نهائية' }, { ...free, id: 'D1', isDraft: true }, newer];
    expect(linkableProductionInvoices(list).map((i) => i.id)).toEqual(['T4', 'T1']);
  });

  it('asks for the technician, a description, a quantity and a price', () => {
    expect(productionInvoiceProblem('', rows)).toContain('الفني');
    expect(productionInvoiceProblem('أحمد', [rows[1]])).toContain('بنداً');
    expect(productionInvoiceProblem('أحمد', [{ ...rows[0], price: '' }])).toContain('سعر');
    expect(productionInvoiceProblem('أحمد', [{ ...rows[0], qty: 0 }])).toContain('كمية');
    expect(productionInvoiceProblem('أحمد', rows)).toBeNull();
  });
});
