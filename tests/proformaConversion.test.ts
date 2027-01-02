import { describe, it, expect } from 'vitest';
import type { InvoiceItem } from '../src/types';
import {
  buildConversionLines,
  defaultDecisions,
  isFullyConverted,
  planConversion,
  type ConversionProduct,
} from '../src/views/Invoices/InvoiceEditor/utils/proformaConversion';

const est = (over: Partial<InvoiceItem> = {}) =>
  ({ id: 'EST-1', desc: 'نافذة', sellPrice: 100, requestedQty: 3, ...over }) as InvoiceItem;
const mat = { id: 'M-1', desc: 'زجاج', isMaterial: true, sellPrice: 10, requestedQty: 2 } as InvoiceItem;
const prod = (sn: string, status: string) =>
  ({ id: 'EST-1', serialNumber: sn, desc: 'نافذة', status, sellPrice: 80 }) as unknown as ConversionProduct;

describe('proforma conversion', () => {
  const proforma = { items: [est(), mat] };
  const products = [prod('SN-2', 'قيد التصنيع'), prod('SN-1', 'جاهز'), { ...prod('X', 'جاهز'), id: 'OTHER' }];

  it('matches products by estimate, ready first', () => {
    const lines = buildConversionLines(proforma, products);
    expect(lines).toHaveLength(2);
    expect(lines[0].candidates.map((c) => c.serialNumber)).toEqual(['SN-1', 'SN-2']);
    expect(lines[1].candidates).toEqual([]);
  });

  it('sells the whole open quantity by default: linked products first, then the rest without a serial', () => {
    const lines = buildConversionLines(proforma, products);
    const plan = planConversion(proforma, lines, defaultDecisions(lines));
    expect(plan.linkedSerials).toEqual(['SN-1', 'SN-2']);
    expect(plan.remainder).toEqual([]);
    expect(isFullyConverted({ items: plan.proformaItems })).toBe(true);
    const noProducts = buildConversionLines(proforma, []);
    const all = planConversion(proforma, noProducts, defaultDecisions(noProducts));
    expect(all.finalItems.map((i) => i.requestedQty)).toEqual([3, 2]);
  });

  it('links products at the proforma price and keeps the rest open when asked', () => {
    const lines = buildConversionLines(proforma, products);
    const plan = planConversion(proforma, lines, { 0: { linkedSerials: ['SN-1', 'SN-2'], rest: 'keep' } });
    expect(plan.linkedSerials).toEqual(['SN-1', 'SN-2']);
    expect(plan.finalItems.filter((i) => i.serialNumber).every((i) => i.sellPrice === 100 && i.requestedQty === 1)).toBe(true);
    expect(plan.finalItems.find((i) => i.isMaterial)?.requestedQty).toBe(2);
    expect(plan.remainder).toEqual([{ item: proforma.items[0], qty: 1 }]);
    expect(plan.proformaItems[0].convertedQty).toBe(2);
    expect(isFullyConverted({ items: plan.proformaItems })).toBe(false);
  });

  it('sells the rest without serial when asked, fully converting', () => {
    const lines = buildConversionLines(proforma, products);
    const plan = planConversion(proforma, lines, { 0: { linkedSerials: ['SN-1'], rest: 'sell' } });
    expect(plan.remainder).toEqual([]);
    expect(plan.finalItems.find((i) => !i.serialNumber && !i.isMaterial)?.requestedQty).toBe(2);
    expect(isFullyConverted({ items: plan.proformaItems })).toBe(true);
  });

  it('only offers the open part on a second conversion', () => {
    const lines = buildConversionLines({ items: [est({ convertedQty: 2 }), { ...mat, convertedQty: 2 }] }, products);
    expect(lines).toHaveLength(1);
    expect(lines[0].openQty).toBe(1);
    expect(defaultDecisions(lines)[0].linkedSerials).toEqual(['SN-1']);
  });
});
