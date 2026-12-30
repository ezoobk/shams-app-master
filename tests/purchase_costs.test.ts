import { describe, expect, it } from 'vitest';
import { cleanAltUnits, lastPurchases, materialUnits, priceInUnit } from '../src/config/materialDetails';
import { applyPurchaseReturn, purchaseLineCosts } from '../src/config/purchaseCosts';
import { matchLineSuggestions, withMaterialSuggestions } from '../src/config/openWorkOrder';
import type { PurchaseInvoice, PurchaseItem } from '../src/types';

const line = (materialId: string | undefined, qty: number, unitPrice: number, over: Partial<PurchaseItem> = {}): PurchaseItem => ({
  id: `${materialId}`, itemName: materialId ?? 'مصروف', materialId, qty, unit: 'متر', unitPrice, totalPrice: qty * unitPrice, ...over,
});

describe('what purchased materials cost', () => {
  it('shares transport by value, and by quantity when the materials were free', () => {
    const items = [line('1', 1, 300), line('2', 5, 20), line(undefined, 1, 40, { toCost: true }), line(undefined, 1, 60)];
    expect([...purchaseLineCosts({ items, netTotal: 500, extraCosts: [{ amount: 60 }] })]).toEqual([[0, 375], [1, 125]]);
    expect([...purchaseLineCosts({ items: [line('1', 1, 0), line('2', 3, 0)], netTotal: 0, extraCosts: [{ amount: 40 }] })]).toEqual([[0, 10], [1, 30]]);
  });

  it('has nowhere to put costs without a material line', () => {
    expect(purchaseLineCosts({ items: [line(undefined, 1, 40, { toCost: true })], netTotal: 40 }).size).toBe(0);
  });

  it('takes a return off the lines, the discount and the total', () => {
    const invoice = { items: [line('1', 10, 10), line('2', 1, 100)], discount: 20, netTotal: 180 };
    const result = applyPurchaseReturn(invoice, [{ index: 0, returned: 5 }]);
    expect(result).toMatchObject({ total: 150, discount: 15, netTotal: 135, amount: 45, lines: [{ itemName: '1', qty: 5, amount: 45 }] });
    expect(invoice.items[0].qty).toBe(10);
    expect(applyPurchaseReturn(invoice, [{ index: 0, returned: 10.5 }])).toContain('أكبر من الكمية');
    expect(applyPurchaseReturn(invoice, [{ index: 0, returned: 10 }, { index: 1, returned: 1 }])).toMatchObject({ netTotal: 0, discount: 0, amount: 180 });
  });
});

describe('other units of a material', () => {
  const material = { unit: 'متر', altUnits: [{ unit: 'لفة', factor: 25 }] };

  it('keeps named, positive units, each once', () => {
    expect(cleanAltUnits([{ unit: ' لفة ', factor: '25' }, { unit: 'لفة', factor: 3 }, { unit: 'متر', factor: 2 }, { unit: 'x', factor: 0 }, null], 'متر')).toEqual([{ unit: 'لفة', factor: 25 }]);
    expect(materialUnits(material)).toEqual(['متر', 'لفة']);
  });

  it('converts a suggested price with the unit and leaves a written one', () => {
    expect(priceInUnit(4, 'متر', 'لفة', material, [4])).toBe(100);
    expect(priceInUnit(100, 'لفة', 'متر', material, [4])).toBe(4);
    expect(priceInUnit(95, 'متر', 'لفة', material, [4])).toBe(95);
  });

  it('remembers the last price in the own unit', () => {
    const inv = { id: 'P', date: '2026-01-01', supplierName: 'م', items: [line('1', 1, 100, { unit: 'لفة' })] } as unknown as PurchaseInvoice;
    expect(lastPurchases([inv], [{ id: '1', name: 'x', defaultPrice: 0, ...material }]).get('1')?.price).toBe(4);
  });
});

describe('materials offered in an open work order', () => {
  it('puts them first and hides the same words written before', () => {
    const list = withMaterialSuggestions([{ id: '7.0', name: 'إسمنت', unit: 'كيس', defaultPrice: 22 }], [
      { desc: 'اسمنت', kind: 'materials', unit: 'بند' },
      { desc: 'نقل إسمنت', kind: 'transport', unit: 'بند' },
    ]);
    expect(list).toEqual([
      { desc: 'إسمنت', kind: 'materials', unit: 'كيس', materialId: '7', cost: 22 },
      { desc: 'نقل إسمنت', kind: 'transport', unit: 'بند' },
    ]);
    // Written in full by hand, it can still be picked.
    expect(matchLineSuggestions(list, 'إسمنت')[0].materialId).toBe('7');
  });
});
