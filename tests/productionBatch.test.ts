import { describe, expect, it } from 'vitest';
import {
  batchLineNumber,
  batchQtyOf,
  isBatchLine,
  issueProblem,
  issueSummaryText,
  markedSold,
  MAX_UNIT_ORDERS,
  numberingForIndustry,
  readyQtyOf,
  resolveNumbering,
  shippedQtyBySerial,
  soldQtyBySerial,
  summarizeIssue,
  withReadyQty,
} from '../src/config/productionBatch';
import type { Invoice, InvoiceItem, ShippingOrder, WorkOrder, WorkOrderItem } from '../src/types';
import { computeWorkOrderSummaryMetrics } from '../src/views/Dashboard/utils/dashboardMetrics';
import { batchLimits, batchQtyProblem, productInvoiceLine } from '../src/views/Invoices/InvoiceEditor/utils/batchInvoiceLines';
import { findInProduction } from '../src/views/Invoices/InvoiceEditor/utils/inProductionCheck';
import {
  buildConversionLines,
  defaultDecisions,
  linkedUnits,
  planConversion,
  type ConversionProduct,
} from '../src/views/Invoices/InvoiceEditor/utils/proformaConversion';
import { batchBuyers, shippableTo } from '../src/views/Invoices/utils/batchShipping';
import { validateShippingOrder } from '../src/views/Invoices/services/shippingOrderService';
import { addToCart, productLine, sellableProducts } from '../src/views/Pos/posCart';
import { getItemStatus } from '../src/views/WorkOrders/utils/workOrderHelpers';

const SN = 'WO-2027-0012-01';
const chair = (over: Partial<WorkOrderItem> = {}) =>
  ({ id: 'E1', serialNumber: SN, desc: 'كرسي', batchQty: 100, readyQty: 30, status: 'قيد التصنيع', mfgStatus: 'قيد التصنيع', sellPrice: 50, totalCost: 20, materials: [], ...over }) as unknown as WorkOrderItem;
const order = (...items: WorkOrderItem[]) => ({ id: 'WO-2027-0012', date: '2027-01-02', items }) as unknown as WorkOrder;
const line = (qty: number, serialNumber = SN) => ({ desc: 'كرسي', serialNumber, requestedQty: qty, batchQty: 100, sellPrice: 50 }) as unknown as InvoiceItem;
const final = (id: string, customerName: string, ...items: InvoiceItem[]) => ({ id, type: 'نهائية', date: '2027-01-02', customerName, items }) as unknown as Invoice;
const shipment = (id: string, customerName: string, qty: number) =>
  ({ id, customerName, destination: 'المخزن', driverName: 'سائق', items: [{ serialNumber: SN, desc: 'كرسي', qty, batchQty: 100 }] }) as unknown as ShippingOrder;

describe('batch lines', () => {
  it('only batchQty makes a batch: a leftover cart quantity does not', () => {
    expect(isBatchLine({ requestedQty: 5 } as never)).toBe(false);
    expect([batchQtyOf({}), batchQtyOf(chair())]).toEqual([1, 100]);
    expect([readyQtyOf({ status: 'جاهز' }), readyQtyOf({ status: 'قيد التصنيع' }), readyQtyOf(chair())]).toEqual([1, 0, 30]);
  });

  it('is ready only when every piece is', () => {
    expect(withReadyQty(chair(), 99)).toMatchObject({ readyQty: 99, mfgStatus: 'قيد التصنيع', status: 'قيد التصنيع' });
    expect(withReadyQty(chair(), 500)).toMatchObject({ readyQty: 100, mfgStatus: 'جاهز', status: 'جاهز' });
  });

  it('a sale marks a unit and leaves a batch as it is', () => {
    expect(markedSold({ status: 'جاهز' })).toMatchObject({ status: 'مباع', mfgStatus: 'جاهز' });
    expect(markedSold(chair())).toEqual(chair());
  });

  it('numbers lines after their order, and starts companies by activity', () => {
    expect([batchLineNumber('WO-2027-0012', 0), batchLineNumber('WO-2027-0012', 11)]).toEqual([SN, 'WO-2027-0012-12']);
    expect([resolveNumbering(undefined), resolveNumbering('batch')]).toEqual(['unit', 'batch']);
    expect([numberingForIndustry('trailers'), numberingForIndustry('carpentry'), numberingForIndustry('x')]).toEqual(['unit', 'batch', 'unit']);
  });
});

describe('issuing', () => {
  const lines = [
    { desc: 'كرفان', qty: 10, mode: 'unit' as const },
    { desc: 'كرسي', qty: 100, mode: 'batch' as const },
    { desc: 'طاولة', qty: 20, mode: 'batch' as const },
  ];
  it('puts every batch product in one order and each unit in its own', () => {
    expect(summarizeIssue(lines)).toEqual({ unitOrders: 10, batchLines: 2, batchPieces: 120 });
    expect(issueSummaryText(summarizeIssue(lines))).toBe('10 أوامر منفصلة، وأمر دفعة واحد فيه صنفان (120 قطعة)');
  });
  it('refuses part pieces and more separate orders than the limit, not a large batch', () => {
    expect(issueProblem(lines)).toBeNull();
    expect(issueProblem([{ desc: 'كرسي', qty: 1.5, mode: 'batch' }])).toContain('كرسي');
    expect(issueProblem([{ qty: MAX_UNIT_ORDERS + 1, mode: 'unit' }])).toContain('دفعة');
    expect(issueProblem([{ qty: MAX_UNIT_ORDERS + 1, mode: 'batch' }])).toBeNull();
  });
});

describe('selling pieces of a batch', () => {
  const orders = [order(chair())];
  const invoices = [final('F1', 'أحمد', line(10)), final('F2', 'سالم', line(5), line(5))];

  it('counts sold and shipped pieces from the documents', () => {
    expect(soldQtyBySerial(invoices).get(SN)).toBe(20);
    expect(soldQtyBySerial(invoices, 'F1').get(SN)).toBe(10);
    expect(shippedQtyBySerial([shipment('S1', 'أحمد', 4)]).get(SN)).toBe(4);
    expect(getItemStatus(chair(), invoices, [shipment('S1', 'أحمد', 4)])).toMatchObject({ qty: 100, readyQty: 30, soldQty: 20, shippedQty: 4 });
  });

  it('limits an invoice to what other invoices left, its own lines together', () => {
    const limits = batchLimits(orders, invoices, 'F1');
    expect(limits.get(SN)).toEqual({ max: 90, ready: 20 });
    expect(batchQtyProblem([line(90)], limits)).toBeNull();
    expect(batchQtyProblem([line(60), line(31)], limits)).toContain('90');
    expect(batchQtyProblem([line(2.5)], limits)).toContain('عدداً صحيحاً');
  });

  it('asks before selling more than is finished', () => {
    const limits = batchLimits(orders, invoices);
    expect(findInProduction([SN], orders, { lines: [line(10)], limits })).toEqual([]);
    expect(findInProduction([SN], orders, { lines: [line(15)], limits })).toMatchObject([{ qty: 15, ready: 10 }]);
  });

  it('an invoice line never carries the order’s counters', () => {
    const made = productInvoiceLine({ ...chair(), availableQty: 7 }, 7);
    expect(made).toMatchObject({ requestedQty: 7, batchQty: 100 });
    expect(made).not.toHaveProperty('readyQty');
    expect(made).not.toHaveProperty('availableQty');
    expect(productInvoiceLine({ serialNumber: 'SN-1' }, 7).requestedQty).toBe(1);
  });

  it('the quick sale offers the ready unsold pieces and adds up to them', () => {
    const [p] = sellableProducts(orders, [final('F1', 'أحمد', line(28))]);
    expect(p.available).toBe(2);
    let cart = addToCart([], productLine(p));
    cart = addToCart(addToCart(cart, productLine(p)), productLine(p));
    expect(cart.map((l) => l.requestedQty)).toEqual([2]);
    expect(sellableProducts(orders, [final('F1', 'أحمد', line(30))])).toEqual([]);
  });

  it('the dashboard counts pieces', () => {
    const m = computeWorkOrderSummaryMetrics(orders, [], 2027, invoices);
    expect(m).toMatchObject({ activeWorkOrdersCount: 70, readyWorkOrdersCount: 10, thisYearWOItemsCount: 100, thisYearWOTotalCost: 2000 });
  });
});

describe('shipping a batch sold to several customers', () => {
  const invoices = [final('F1', 'أحمد', line(10)), final('F2', 'سالم', line(25))];
  it('gives each customer what they bought, within what is ready', () => {
    const buyers = batchBuyers(chair(), invoices, [shipment('S1', 'أحمد', 6)]);
    expect([shippableTo(buyers, 'أحمد'), shippableTo(buyers, 'سالم'), shippableTo(buyers, 'غيرهما')]).toEqual([4, 24, 0]);
  });
  it('refuses more, and counts the order being edited once', () => {
    const wos = [order(chair())];
    expect(validateShippingOrder(shipment('S1', 'أحمد', 10), wos, invoices, [shipment('S1', 'أحمد', 6)])).toBeNull();
    expect(validateShippingOrder(shipment('S1', 'أحمد', 11), wos, invoices, [])).toContain('10');
  });
});

describe('converting a proforma with batches', () => {
  const est = (id: string, requestedQty: number) => ({ id, desc: 'كرسي', sellPrice: 45, requestedQty }) as InvoiceItem;
  const product = (availableQty: number) => ({ ...chair(), availableQty }) as unknown as ConversionProduct;

  it('takes a quantity from the batch at the agreed price and leaves the rest open', () => {
    const proforma = { items: [est('E1', 50)] };
    const lines = buildConversionLines(proforma, [product(40)]);
    const decisions = defaultDecisions(lines);
    expect(linkedUnits(lines[0], decisions[0])).toBe(40);
    const plan = planConversion(proforma, lines, decisions);
    expect(plan.finalItems).toMatchObject([{ serialNumber: SN, requestedQty: 40, sellPrice: 45, batchQty: 100 }]);
    expect(plan.finalItems[0]).not.toHaveProperty('readyQty');
    expect(plan.remainder.map((r) => r.qty)).toEqual([10]);
  });

  it('two lines of one estimate share the batch', () => {
    const proforma = { items: [est('E1', 30), est('E1', 30)] };
    const lines = buildConversionLines(proforma, [product(40)]);
    expect(planConversion(proforma, lines, defaultDecisions(lines)).finalItems.map((i) => i.requestedQty)).toEqual([30, 10]);
    const greedy = { 0: { linkedSerials: [SN], batchQty: { [SN]: 30 }, rest: 'keep' as const }, 1: { linkedSerials: [SN], batchQty: { [SN]: 30 }, rest: 'keep' as const } };
    expect(planConversion(proforma, lines, greedy).finalItems.map((i) => i.requestedQty)).toEqual([30, 10]);
  });
});
