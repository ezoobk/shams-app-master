import { describe, it, expect } from 'vitest';
import {
  buildRecentActivities,
  computeAttendanceTodayStats,
  computeFinancialSummaryMetrics,
  computeWorkOrderSummaryMetrics,
  filterRecentActivities,
  getEntityYear,
  getWorkOrderCost,
  getWorkOrderItemCost,
  getWorkOrderItemStatus,
} from '../src/views/Dashboard/utils/dashboardMetrics';
import type {
  Estimate,
  HRDayAttendanceAnalysis,
  Invoice,
  PurchaseInvoice,
  WorkOrder,
  WorkOrderItem,
} from '../src/types';

function makeWorkOrderItem(overrides: Partial<WorkOrderItem> = {}): WorkOrderItem {
  return {
    serialNumber: 'SN-1',
    desc: 'لوحة طاقة',
    qty: 1,
    totalCost: 0,
    ...overrides,
  };
}

function makeWorkOrder(overrides: Partial<WorkOrder> = {}): WorkOrder {
  return {
    id: 'WO-1',
    date: '2026-03-10',
    customerName: 'عميل تجريبي',
    items: [],
    status: 'جديد',
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'INV-1',
    date: '2026-03-15',
    customerId: 'C-1',
    customerName: 'شركة النور',
    type: 'نهائية',
    items: [],
    total: 0,
    discount: 0,
    netTotal: 0,
    ...overrides,
  };
}

function makePurchase(overrides: Partial<PurchaseInvoice> = {}): PurchaseInvoice {
  return {
    id: 'PUR-1',
    date: '2026-02-20',
    supplierId: 'S-1',
    supplierName: 'مورد أساسي',
    items: [],
    total: 0,
    discount: 0,
    netTotal: 0,
    ...overrides,
  };
}

describe('Dashboard metrics pure calculations', () => {
  it('returns safe zero metrics for completely empty datasets without NaN', () => {
    const woMetrics = computeWorkOrderSummaryMetrics([], [], 2026);
    expect(woMetrics).toEqual({
      activeWorkOrdersCount: 0,
      readyWorkOrdersCount: 0,
      thisYearWorkOrders: [],
      thisYearWOTotalCost: 0,
      thisYearWOItemsCount: 0,
    });
    expect(Number.isNaN(woMetrics.thisYearWOTotalCost)).toBe(false);

    const finMetrics = computeFinancialSummaryMetrics([], [], 2026);
    expect(finMetrics).toEqual({
      finalInvoices: [],
      finalInvoicesCount: 0,
      allFinalInvoicesCount: 0,
      finalInvoicesTotalAmount: 0,
      thisYearPurchaseInvoices: [],
      purchaseInvoicesCount: 0,
      allPurchaseInvoicesCount: 0,
      totalPurchasesSum: 0,
    });
    expect(Number.isNaN(finMetrics.finalInvoicesTotalAmount)).toBe(false);
    expect(Number.isNaN(finMetrics.totalPurchasesSum)).toBe(false);

    expect(computeAttendanceTodayStats([])).toEqual({
      total: 0,
      present: 0,
      late: 0,
      absent: 0,
      leave: 0,
      singlePunch: 0,
    });
  });

  it('extracts entity year reliably and falls back safely', () => {
    expect(getEntityYear({ date: '2025-11-01' }, 2026)).toBe(2025);
    expect(getEntityYear({ invoiceDate: '15/04/2024' }, 2026)).toBe(2024);
    expect(getEntityYear({ items: [{ lastUpdated: '2026-01-05T10:00:00Z' }] }, 2023)).toBe(2026);
    expect(getEntityYear({ date: 'not-a-date' }, 2026)).toBe(2026);
    expect(getEntityYear(null, 2026)).toBe(2026);
  });

  it('derives work order item status and cost with estimate and material fallbacks', () => {
    expect(getWorkOrderItemStatus(makeWorkOrderItem())).toEqual({
      mfgStatus: 'قيد التصنيع',
      saleStatus: 'غير مباعة',
    });
    expect(
      getWorkOrderItemStatus(makeWorkOrderItem({ mfgStatus: 'جاهز', status: 'مباع' }))
    ).toEqual({
      mfgStatus: 'جاهز',
      saleStatus: 'مباعة',
    });

    const estimates: Estimate[] = [
      {
        id: 'EST-10',
        date: '2026-01-01',
        desc: 'تقدير',
        totalCost: 450,
        sellPrice: 600,
        materials: [],
        wages: 0,
      },
    ];

    expect(getWorkOrderItemCost(makeWorkOrderItem({ totalCost: 300 }), estimates)).toBe(300);
    expect(
      getWorkOrderItemCost(
        makeWorkOrderItem({
          totalCost: 0,
          materials: [
            { materialId: 'M1', qty: 2, price: 25 },
            { materialId: 'M2', qty: 3, price: 10 },
          ],
        }),
        estimates
      )
    ).toBe(80);
    const estItem = {
      ...makeWorkOrderItem({ estimateId: 'EST-10' }),
      totalCost: undefined as unknown as number,
    };
    expect(getWorkOrderItemCost(estItem, estimates)).toBe(450);

    // Explicit numeric 0 takes precedence over estimate lookup (1:1 legacy parity)
    expect(
      getWorkOrderItemCost(
        makeWorkOrderItem({ totalCost: 0, estimateId: 'EST-10' }),
        estimates
      )
    ).toBe(0);

    const woWithNaN = makeWorkOrder({
      items: [makeWorkOrderItem({ totalCost: Number.NaN })],
      totalCost: 1200,
    });
    expect(getWorkOrderCost(woWithNaN, estimates)).toBe(1200);
  });

  it('computes annual financial and work order metrics accurately across years', () => {
    const workOrders: WorkOrder[] = [
      makeWorkOrder({
        id: 'WO-2026',
        date: '2026-05-01',
        items: [
          makeWorkOrderItem({ serialNumber: 'A1', mfgStatus: 'قيد التصنيع', totalCost: 500 }),
          makeWorkOrderItem({ serialNumber: 'A2', mfgStatus: 'جاهز', totalCost: 700 }),
          makeWorkOrderItem({
            serialNumber: 'A3',
            mfgStatus: 'جاهز',
            status: 'مباع',
            totalCost: 800,
          }),
        ],
      }),
      makeWorkOrder({
        id: 'WO-2025',
        date: '2025-12-20',
        items: [makeWorkOrderItem({ serialNumber: 'B1', mfgStatus: 'قيد التصنيع', totalCost: 999 })],
      }),
    ];

    const woSummary = computeWorkOrderSummaryMetrics(workOrders, [], 2026);
    expect(woSummary.activeWorkOrdersCount).toBe(2); // A1 and B1 are not جاهز
    expect(woSummary.readyWorkOrdersCount).toBe(1); // Only A2 (جاهز & غير مباعة)
    expect(woSummary.thisYearWorkOrders).toHaveLength(1);
    expect(woSummary.thisYearWOItemsCount).toBe(3);
    expect(woSummary.thisYearWOTotalCost).toBe(2000);

    const invoices: Invoice[] = [
      makeInvoice({ id: 'F-1', date: '2026-02-01', type: 'نهائية', netTotal: 1500 }),
      makeInvoice({
        id: 'F-2',
        date: '2026-04-01',
        type: 'نهائية',
        netTotal: undefined as unknown as number,
        total: 500,
      }),
      makeInvoice({
        id: 'F-NAN',
        date: '2026-04-03',
        type: 'نهائية',
        netTotal: Number.NaN,
        total: 250,
      }),
      makeInvoice({ id: 'P-1', date: '2026-04-02', type: 'مبدئية', netTotal: 9999 }),
      makeInvoice({ id: 'F-OLD', date: '2025-09-10', type: 'نهائية', netTotal: 3000 }),
    ];

    const purchases: PurchaseInvoice[] = [
      makePurchase({ id: 'PR-1', date: '2026-03-01', netTotal: 400 }),
      makePurchase({ id: 'PR-NAN', date: '2026-03-02', netTotal: Number.NaN }),
      makePurchase({ id: 'PR-OLD', date: '2025-03-01', netTotal: 900 }),
    ];

    const fin = computeFinancialSummaryMetrics(invoices, purchases, 2026);
    expect(fin.finalInvoicesCount).toBe(3);
    expect(fin.allFinalInvoicesCount).toBe(4);
    expect(fin.finalInvoicesTotalAmount).toBe(2000);
    expect(fin.purchaseInvoicesCount).toBe(2);
    expect(fin.allPurchaseInvoicesCount).toBe(3);
    expect(fin.totalPurchasesSum).toBe(400);
  });

  it('tallies daily HR attendance statuses properly including late and single_punch as present', () => {
    const sample = [
      { status: 'present' },
      { status: 'late' },
      { status: 'single_punch' },
      { status: 'absent' },
      { status: 'leave' },
    ] as ReadonlyArray<HRDayAttendanceAnalysis>;

    expect(computeAttendanceTodayStats(sample)).toEqual({
      total: 5,
      present: 3,
      late: 1,
      absent: 1,
      leave: 1,
      singlePunch: 1,
    });
  });

  it('builds and filters recent activities in descending chronological order', () => {
    const all = buildRecentActivities({
      workOrders: [makeWorkOrder({ id: 'WO-10', date: '2026-05-01', customerName: 'أحمد' })],
      invoices: [
        makeInvoice({ id: 'INV-20', date: '2026-06-01', type: 'مبدئية', customerName: 'سالم', netTotal: 250 }),
      ],
      purchaseInvoices: [],
      shippingOrders: [],
      letters: [],
      estimates: [],
    });

    expect(all.map((a) => a.id)).toEqual(['INV-20', 'WO-10']);
    expect(filterRecentActivities(all, 'invoices', '').map((a) => a.id)).toEqual(['INV-20']);
    expect(filterRecentActivities(all, 'all', 'أحمد').map((a) => a.id)).toEqual(['WO-10']);
  });
});
