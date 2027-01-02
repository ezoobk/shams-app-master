import { describe, expect, it } from 'vitest';
import type { Invoice, InvoiceItem } from '../src/types';
import { summarizeProformas } from '../src/views/Reports/reportUtils';

const proforma = (items: Array<Partial<InvoiceItem>>, netTotal: number) =>
  ({ id: 'P', type: 'مبدئية', items, total: netTotal, netTotal }) as unknown as Invoice;

describe('summarizeProformas', () => {
  it('does not count a fully converted proforma as pending', () => {
    const s = summarizeProformas([proforma([{ sellPrice: 100, requestedQty: 2, convertedQty: 2 }], 200)]);
    expect(s).toEqual({ count: 1, pendingCount: 0, pendingTotal: 0, convertedCount: 1, conversionRate: 100 });
  });

  it('counts only the open part, after its share of the discount', () => {
    const s = summarizeProformas([
      proforma([{ sellPrice: 100, requestedQty: 4, convertedQty: 1 }], 360),
      proforma([{ sellPrice: 50, requestedQty: 1 }], 50),
    ]);
    expect(s).toMatchObject({ pendingCount: 2, pendingTotal: 320, convertedCount: 1, conversionRate: 50 });
  });

  it('has no rate without proformas', () => {
    expect(summarizeProformas([]).conversionRate).toBeNull();
  });
});
