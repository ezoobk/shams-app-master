import { soldProductName } from './productionBatch';

/**
 * Sales return (استرجاع) of a final invoice or a quick sale: what the confirmation shows and which
 * choices it offers. The server (server/services/salesReturnService.ts) applies the same rules.
 */
export type ReturnMode = 'credit' | 'refund';

export interface ReturnableInvoice {
  id: string;
  customerName: string;
  /** Empty for the walk-in cash customer. */
  customerId?: string | null;
  netTotal: number;
  paidAmount?: number;
  items?: Array<{ desc?: string; serialNumber?: string | null; requestedQty?: number | string; batchQty?: number | null }>;
}

export interface ReturnResult {
  invoiceId: string;
  customerName: string;
  netTotal: number;
  paid: number;
  mode: ReturnMode | null;
  /** One refund voucher per way the customer had paid. */
  refunds: Array<{ id: string; amount: number; method: string }>;
  creditApplied: number;
  restoredSerials: string[];
  returnedOn: string;
}

const EPS = 0.0005;

/** Choices for the paid amount: none when nothing was paid; a cash customer can only be paid back. */
export function returnModesFor(inv: ReturnableInvoice): ReturnMode[] {
  if (!((inv.paidAmount ?? 0) > EPS)) return [];
  return inv.customerId ? ['credit', 'refund'] : ['refund'];
}

/** Serial-numbered products of the invoice: they go back to their work orders. */
export function returnedProducts(inv: ReturnableInvoice): Array<{ desc: string; serialNumber: string }> {
  return (inv.items ?? [])
    .filter((it) => Boolean(it.serialNumber && String(it.serialNumber).trim()))
    .map((it) => ({ desc: soldProductName(it), serialNumber: String(it.serialNumber).trim() }));
}

/** One line telling what happened, for the success message. */
export function returnSummary(r: ReturnResult, fmt: (n: number) => string): string {
  const parts = [`استُرجعت الفاتورة ${r.invoiceId}`];
  if (r.restoredSerials.length > 0) parts.push(`وعاد ${r.restoredSerials.length} منتج إلى أوامر التصنيع`);
  if (r.mode === 'refund' && r.refunds.length > 0) {
    parts.push(`ورُدّ ${fmt(r.paid)} ${r.refunds.length === 1 ? 'بسند الصرف' : 'بسندات الصرف'} ${r.refunds.map((x) => x.id).join('، ')}`);
  }
  if (r.mode === 'credit') {
    parts.push(
      r.creditApplied > EPS
        ? `وبقي ${fmt(r.paid)} رصيداً للعميل سُدّد منه ${fmt(r.creditApplied)} من فواتيره المفتوحة`
        : `وبقي ${fmt(r.paid)} رصيداً للعميل`,
    );
  }
  return `${parts.join('، ')}.`;
}
