import { describe, it, expect } from 'vitest';
import {
  calcInvoiceLineTotal,
  calculateInvoiceTotalsLocal,
  filterAvailableEstimatesOrProducts,
  filterAvailableInvoiceMaterials,
  copyableInvoiceItems,
} from '../src/views/Invoices/InvoiceEditor/utils/invoiceEditorMath';
import type {
  Estimate,
  Invoice,
  InvoiceItem,
  MasterMaterial,
  ShippingOrder,
  WorkOrder,
} from '../src/types';

describe('InvoiceEditor pure math & filtering helpers', () => {
  it('computes multi-item invoice subtotals, fixed/percent discounts, and 3-decimal rounding', () => {
    const items = [
      { sellPrice: 100.3333, requestedQty: 3 }, // 301
      { sellPrice: 45.5, requestedQty: 2 }, // 91
    ];

    expect(calcInvoiceLineTotal(100.3333, 3)).toBe(301);
    expect(calcInvoiceLineTotal(45.5, 2)).toBe(91);

    const fixed = calculateInvoiceTotalsLocal({
      items,
      discountType: 'fixed',
      discountValue: 12.25,
    });
    expect(fixed).toEqual({
      subtotal: 392,
      discount: 12.25,
      netTotal: 379.75,
    });

    const pct = calculateInvoiceTotalsLocal({
      items,
      discountType: 'percent',
      discountValue: 10,
    });
    expect(pct).toEqual({
      subtotal: 392,
      discount: 39.2,
      netTotal: 352.8,
    });
  });

  it('clamps discount exceeding subtotal so netTotal is never negative', () => {
    const resFixed = calculateInvoiceTotalsLocal({
      items: [{ sellPrice: 200, requestedQty: 1 }],
      discountType: 'fixed',
      discountValue: 500,
    });
    expect(resFixed).toEqual({
      subtotal: 200,
      discount: 200,
      netTotal: 0,
    });

    const resPercent = calculateInvoiceTotalsLocal({
      items: [{ sellPrice: 200, requestedQty: 1 }],
      discountType: 'percent',
      discountValue: 150,
    });
    expect(resPercent).toEqual({
      subtotal: 200,
      discount: 200,
      netTotal: 0,
    });
  });

  it('handles zero discount, empty items, negative inputs, and NaN without invalid outputs', () => {
    expect(
      calculateInvoiceTotalsLocal({
        items: [],
        discountType: 'fixed',
        discountValue: 50,
      })
    ).toEqual({
      subtotal: 0,
      discount: 0,
      netTotal: 0,
    });

    const badItems = calculateInvoiceTotalsLocal({
      items: [
        { sellPrice: Number.NaN, requestedQty: 2 },
        { sellPrice: -100, requestedQty: 3 },
        { sellPrice: 50, requestedQty: -4 },
        { sellPrice: 25, requestedQty: 0 },
      ],
      discountType: 'fixed',
      discountValue: Number.NaN,
    });
    expect(badItems).toEqual({
      subtotal: 0,
      discount: 0,
      netTotal: 0,
    });

    const zeroDiscount = calculateInvoiceTotalsLocal({
      items: [{ sellPrice: 120, requestedQty: 2 }],
      discountType: 'fixed',
      discountValue: 0,
    });
    expect(zeroDiscount).toEqual({
      subtotal: 240,
      discount: 0,
      netTotal: 240,
    });
  });

  it('keeps materials re-addable and excludes sold/shipped serial numbers in final invoices', () => {
    const masterMaterials: MasterMaterial[] = [
      { id: 1, name: 'صاج 2مم', defaultPrice: 100, unit: 'لوح' },
      { id: 2, name: 'زاوية حديد', defaultPrice: 60, unit: 'متر' },
    ];
    const items: InvoiceItem[] = [
      { isMaterial: true, materialId: 1, desc: 'صاج 2مم', requestedQty: 1, sellPrice: 100 },
    ];
    expect(filterAvailableInvoiceMaterials(masterMaterials, items).map((m) => m.id)).toEqual([1, 2]);

    const workOrders: WorkOrder[] = [
      {
        id: 'WO-1',
        date: '2026-05-01',
        customerName: 'عميل',
        status: 'جديد',
        items: [
          { serialNumber: 'SN-AVAIL', desc: 'متاح', qty: 1, totalCost: 100 },
          { serialNumber: 'SN-IN-INV', desc: 'بالفاتورة', qty: 1, totalCost: 100 },
          { serialNumber: 'SN-SOLD', desc: 'مباع', qty: 1, totalCost: 100, status: 'مباع' },
          { serialNumber: 'SN-OTHER', desc: 'مباع بفاتورة أخرى', qty: 1, totalCost: 100 },
          { serialNumber: 'SN-SHIPPED', desc: 'منقول', qty: 1, totalCost: 100 },
        ],
      },
    ];
    const otherInvoices: Invoice[] = [
      {
        id: 'INV-OTHER',
        date: '2026-05-02',
        customerId: 'C1',
        customerName: 'س',
        type: 'نهائية',
        total: 100,
        discount: 0,
        netTotal: 100,
        items: [{ desc: 'مباع بفاتورة أخرى', serialNumber: 'SN-OTHER', requestedQty: 1, sellPrice: 100 }],
      },
    ];
    const shippingOrders: ShippingOrder[] = [
      {
        id: 'SO-1',
        date: '2026-05-03',
        customerName: 'ص',
        destination: 'طرابلس',
        items: [{ serialNumber: 'SN-SHIPPED', desc: 'منقول', qty: 1 }],
      },
    ];

    const available = filterAvailableEstimatesOrProducts({
      invoiceType: 'نهائية',
      invoiceId: 'INV-CUR',
      items: [{ desc: 'بالفاتورة', serialNumber: 'SN-IN-INV', requestedQty: 1, sellPrice: 100 }],
      estimates: [] as Estimate[],
      workOrders,
      invoices: otherInvoices,
      shippingOrders,
    });
    expect(available.map((x) => x.serialNumber)).toEqual(['SN-AVAIL']);
  });

  it('save-as-new copies every line except serial-numbered products', () => {
    const items: InvoiceItem[] = [
      { desc: 'مقطورة', serialNumber: 'SN-1', requestedQty: 1, sellPrice: 9000 },
      { isMaterial: true, materialId: 1, desc: 'صاج', requestedQty: 2, sellPrice: 100 },
      { isCustom: true, desc: 'تركيب', serialNumber: 'X', requestedQty: 1, sellPrice: 50 },
      { desc: 'تقدير بدون رقم', requestedQty: 1, sellPrice: 500 },
    ];
    expect(copyableInvoiceItems(items).map((i) => i.desc)).toEqual(['صاج', 'تركيب', 'تقدير بدون رقم']);
  });
});
