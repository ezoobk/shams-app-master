/**
 * Issues manufacturing orders from estimates or from what stays open on a proforma: one order per unit, or
 * one batch order whose lines each hold many pieces. Numbers come from the server's counters and everything
 * is saved in the request's transaction, so an issue is saved whole or not at all.
 */
import {
  batchLineNumber,
  issueProblem,
  summarizeIssue,
  type IssueSummary,
  type NumberingMode,
} from '../../src/config/productionBatch';
import { localDateTimeISO } from '../../src/utils/localDate';
import { upsertCollection } from '../db/repos/collectionRepo';
import { reserveIdsInTx } from '../db/repos/idGeneratorRepo';
import { withSourceCostsInTx } from './hiddenFields';

type Row = Record<string, unknown>;

export class WorkOrderIssueError extends Error {
  readonly statusCode = 422;
  readonly code = 'INVALID_ISSUE';
}

export interface WorkOrderIssueInput {
  lines: Array<{ item: Row; qty: number; mode: NumberingMode }>;
  customerName?: string | null;
  notes?: string | null;
  proformaId?: string | null;
}

export interface WorkOrderIssueResult extends IssueSummary {
  orderIds: string[];
  batchOrderId: string | null;
}

/** What belongs to the cart, the invoice line or an earlier order, never to a new product. */
const NOT_COPIED = [
  'requestedQty', 'qty', 'convertedQty', 'batchQty', 'readyQty', 'serialNumber', 'sn', 'serialNumbers', 'mfgStatus',
  'saleStatus', 'isSold', 'shippingStatus', 'shippingOrderId', 'shippingOrderDate', 'completedAt', 'completionDays',
  'sectionStatuses', 'woId', 'workOrderId',
];

export async function issueWorkOrdersInTx(input: WorkOrderIssueInput, mayCosts: boolean): Promise<WorkOrderIssueResult> {
  const lines = input.lines.map((l) => ({ ...l, desc: String(l.item.desc ?? '') }));
  const problem = issueProblem(lines);
  if (problem) throw new WorkOrderIssueError(problem);

  const customerName = input.customerName?.trim() || undefined;
  const clean = lines.map(({ item }) => {
    const copy: Row = { ...item, estimateId: String(item.estimateId ?? item.id ?? ''), status: 'قيد التصنيع' };
    for (const key of NOT_COPIED) delete copy[key];
    if (customerName) copy.customerName = customerName;
    return copy;
  });
  const products = await withSourceCostsInTx(clean, input.proformaId ?? '', mayCosts);

  const summary = summarizeIssue(lines);
  const hasBatch = summary.batchLines > 0;
  const orderIds = await reserveIdsInTx('wo', summary.unitOrders + (hasBatch ? 1 : 0));
  const serials = await reserveIdsInTx('sn', summary.unitOrders);
  const header = {
    date: localDateTimeISO(),
    ...(customerName ? { customerName } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
  };

  const orders: Row[] = [];
  lines.forEach((line, i) => {
    if (line.mode !== 'unit') return;
    for (let n = 0; n < line.qty; n++) {
      const at = orders.length;
      orders.push({ ...header, id: orderIds[at], items: [{ ...products[i], serialNumber: serials[at] }] });
    }
  });
  const batchOrderId = hasBatch ? orderIds[orderIds.length - 1] : null;
  if (batchOrderId) {
    const batch = lines.flatMap((line, i) => (line.mode === 'batch' ? [{ line, product: products[i] }] : []));
    orders.push({
      ...header,
      id: batchOrderId,
      items: batch.map(({ line, product }, i) => ({
        ...product,
        serialNumber: batchLineNumber(batchOrderId, i),
        batchQty: line.qty,
        readyQty: 0,
      })),
    });
  }
  await upsertCollection('work_orders', orders);
  return { ...summary, orderIds, batchOrderId };
}
