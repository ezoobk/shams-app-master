import { isBatchLine } from '../../../../config/productionBatch';
import type { InvoiceItem, WorkOrder } from '../../../../types';
import type { BatchLimit } from './batchInvoiceLines';

export interface InProductionProduct {
  serialNumber: string;
  desc: string;
  workOrderId: string;
  /** A batch: pieces being sold, and how many of those left are finished. */
  qty?: number;
  ready?: number;
}

/** A work-order product's manufacturing state, read the same way the save code writes it. */
export const manufacturingStatus = (item: { mfgStatus?: string; status?: string }): string =>
  item.mfgStatus || (item.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع');

/**
 * Of the serial numbers about to be sold, those whose product is still being made. A batch counts when the
 * invoice sells more pieces than are finished and unsold.
 */
export function findInProduction(
  serials: string[],
  workOrders: WorkOrder[],
  batches?: { lines: ReadonlyArray<InvoiceItem>; limits: ReadonlyMap<string, BatchLimit> }
): InProductionProduct[] {
  const wanted = new Set(serials.filter(Boolean));
  if (wanted.size === 0) return [];
  const out: InProductionProduct[] = [];
  for (const wo of workOrders) {
    for (const item of wo.items || []) {
      if (isBatchLine(item)) {
        if (!batches) continue;
        const qty = batches.lines
          .filter((l) => l.serialNumber === item.serialNumber)
          .reduce((s, l) => s + (Number(l.requestedQty) || 1), 0);
        const ready = batches.limits.get(item.serialNumber)?.ready ?? 0;
        if (qty > ready) out.push({ serialNumber: item.serialNumber, desc: item.desc || '', workOrderId: wo.id, qty, ready });
        continue;
      }
      if (wanted.has(item.serialNumber) && manufacturingStatus(item) !== 'جاهز') {
        out.push({ serialNumber: item.serialNumber, desc: item.desc || '', workOrderId: wo.id });
      }
    }
  }
  return out;
}

/** Body of the confirmation shown before selling products that are not ready yet. */
export function inProductionMessage(list: InProductionProduct[]): string {
  const shown = list.slice(0, 8).map(
    (p) => `• ${p.desc || 'منتج'} — ${p.serialNumber}${p.qty === undefined ? '' : ` (الجاهز ${p.ready} من ${p.qty} مطلوبة)`}`
  );
  if (list.length > shown.length) shown.push(`• و${list.length - shown.length} منتجات أخرى`);
  return [
    `${list.length === 1 ? 'منتج واحد' : `${list.length} منتجات`} في هذه الفاتورة ما زال قيد التصنيع:`,
    ...shown,
    'ستُعلَّم «مباعة» لهذا العميل الآن، وتبقى في المصنع حتى تجهز، ولن يمكن بيعها لغيره.',
  ].join('\n');
}
