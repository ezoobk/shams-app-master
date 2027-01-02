import { batchQtyOf, isBatchLine, readyQtyOf, soldQtyBySerial } from '../../../../config/productionBatch';
import type { Invoice, InvoiceItem, WorkOrder } from '../../../../types';

/** A batch's state is that of all its pieces, so it says nothing about the ones on an invoice. */
export function withoutState<T extends { mfgStatus?: unknown; status?: unknown }>(line: T): T {
  const copy = { ...line };
  delete copy.mfgStatus;
  delete copy.status;
  return copy;
}

/** An invoice line for a product of a work order. A batch line takes `qty` pieces; a unit is always one. */
export function productInvoiceLine(product: object, qty = 1): InvoiceItem {
  const { readyQty: _ready, availableQty: _available, ...rest } = JSON.parse(JSON.stringify(product)) as InvoiceItem & {
    readyQty?: number;
    availableQty?: number;
  };
  if (!isBatchLine(rest)) return { ...rest, notes: '', requestedQty: 1 };
  return { ...withoutState(rest), notes: '', requestedQty: Math.max(1, qty) };
}

export interface BatchLimit {
  /** Pieces this invoice may sell: the batch less what other final invoices sold. */
  max: number;
  /** How many of them are finished. */
  ready: number;
}

export function batchLimits(
  workOrders: ReadonlyArray<WorkOrder>,
  invoices: ReadonlyArray<Invoice>,
  invoiceId?: string
): Map<string, BatchLimit> {
  const out = new Map<string, BatchLimit>();
  const batches = workOrders.flatMap((wo) => (wo.items || []).filter((i) => isBatchLine(i)));
  if (batches.length === 0) return out;
  const sold = soldQtyBySerial(invoices, invoiceId);
  for (const item of batches) {
    const taken = sold.get(item.serialNumber) ?? 0;
    out.set(item.serialNumber, {
      max: Math.max(0, batchQtyOf(item) - taken),
      ready: Math.max(0, readyQtyOf(item) - taken),
    });
  }
  return out;
}

/** Why the batch quantities of a final invoice cannot be saved, or null. */
export function batchQtyProblem(items: ReadonlyArray<InvoiceItem>, limits: ReadonlyMap<string, BatchLimit>): string | null {
  const wanted = new Map<string, number>();
  for (const it of items) {
    const sn = it.serialNumber ?? '';
    const limit = limits.get(sn);
    if (!limit || it.isCustom || it.isMaterial) continue;
    const qty = Number(it.requestedQty ?? 1);
    if (!Number.isInteger(qty) || qty < 1) return `كمية «${it.desc || sn}» يجب أن تكون عدداً صحيحاً من 1 فأكثر.`;
    const total = (wanted.get(sn) ?? 0) + qty;
    if (total > limit.max) return `كمية «${it.desc || sn}» أكبر من المتبقي في الدفعة ${sn}: ${limit.max}.`;
    wanted.set(sn, total);
  }
  return null;
}
