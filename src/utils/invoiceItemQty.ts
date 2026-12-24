import type { InvoiceItem } from '../types';

/** A saved line's quantity. Invoices closed from an open work order before 2026-12-25 only have `qty`. */
export const invoiceItemQty = (item: Pick<InvoiceItem, 'requestedQty' | 'qty'>): number =>
  Number(item.requestedQty ?? item.qty) || 1;
