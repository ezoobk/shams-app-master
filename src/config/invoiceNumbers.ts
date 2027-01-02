/**
 * Invoice references: short, without the customer's name, numbered from 1 each year.
 * Finals, proformas and technicians' production invoices each have their own counter.
 * Invoices saved before this ("Ref-021-INV-F-…") keep their numbers.
 */

const INVOICE_PREFIX: Record<string, string> = {
  invF: 'INV',
  invP: 'INV-P',
  invTech: 'INV-T',
  إنتاجية: 'INV-T',
};

/** Counter of one series in one year, e.g. "INV-P-2026"; undefined when `type` is not an invoice. */
export function invoiceCounterKey(type: string, year: number): string | undefined {
  const prefix = INVOICE_PREFIX[type];
  return prefix && `${prefix}-${year}`;
}

/** "INV-2026" + 1 → "INV-2026-0001". */
export const formatInvoiceNumber = (counterKey: string, seq: number): string =>
  `${counterKey}-${String(seq).padStart(4, '0')}`;

/** Sequence of an invoice id in the given series, or 0 when it belongs to another one. */
export function invoiceSeqOf(id: string, counterKey: string): number {
  const rest = id.startsWith(`${counterKey}-`) ? id.slice(counterKey.length + 1) : '';
  return /^\d+$/.test(rest) ? Number.parseInt(rest, 10) : 0;
}
