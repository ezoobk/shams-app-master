import type { Invoice, InvoiceCreator, InvoiceItem } from '../types';
import { round3 } from './openWorkOrder';

export const PRODUCTION_INVOICE_TYPE = 'إنتاجية';

export interface ProductionInvoiceRow {
  id: string;
  desc: string;
  qty: number;
  /** What was agreed with the technician; empty until typed. */
  price: number | '';
}

/** Production invoices made for one open work order, newest first. */
export function productionInvoicesOf(orderId: string, invoices: ReadonlyArray<Invoice>): Invoice[] {
  return invoices
    .filter((i) => i.type === PRODUCTION_INVOICE_TYPE && i.openWorkOrderId === orderId)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id.localeCompare(a.id));
}

/**
 * Production invoices that may be linked to an open order, newest first: linked to none, and not made for
 * manufactured products (those belong to the products' own work orders).
 */
export function linkableProductionInvoices(invoices: ReadonlyArray<Invoice>): Invoice[] {
  return invoices
    .filter(
      (i) =>
        i.type === PRODUCTION_INVOICE_TYPE &&
        !i.openWorkOrderId &&
        !i.isDraft &&
        !i.items.some((it) => it.woId || it.serialNumber || it.sn || it.serialNumbers?.length)
    )
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id.localeCompare(a.id));
}

export const productionInvoicesTotal = (invoices: ReadonlyArray<Invoice>): number =>
  invoices.reduce((s, i) => round3(s + (Number(i.netTotal) || 0)), 0);

const rowTotal = (r: ProductionInvoiceRow) => round3((Number(r.price) || 0) * (Number(r.qty) || 0));
export const productionRowsTotal = (rows: ReadonlyArray<ProductionInvoiceRow>): number =>
  rows.reduce((s, r) => round3(s + rowTotal(r)), 0);

/** Rows with something typed in them; blank ones are dropped on save. */
export const filledProductionRows = (rows: ReadonlyArray<ProductionInvoiceRow>): ProductionInvoiceRow[] =>
  rows.filter((r) => r.desc.trim() || Number(r.price) > 0);

export function productionInvoiceProblem(technicianName: string, rows: ReadonlyArray<ProductionInvoiceRow>): string | null {
  if (!technicianName.trim()) return 'أدخل اسم الفني.';
  const filled = filledProductionRows(rows);
  if (filled.length === 0) return 'أضف بنداً واحداً على الأقل.';
  if (filled.some((r) => !r.desc.trim())) return 'اكتب بيان كل بند.';
  if (filled.some((r) => !(Number(r.qty) > 0))) return 'كمية كل بند يجب أن تكون أكبر من صفر.';
  if (filled.some((r) => !(Number(r.price) > 0))) return 'أدخل سعر الفني لكل بند.';
  return null;
}

export function buildProductionInvoice(input: {
  id: string;
  date: string;
  order: { id: string; title: string };
  technicianName: string;
  specialty: string;
  rows: ReadonlyArray<ProductionInvoiceRow>;
  notes: string;
  createdBy?: InvoiceCreator;
}): Invoice {
  const technicianName = input.technicianName.trim();
  const specialty = input.specialty.trim();
  const items: InvoiceItem[] = filledProductionRows(input.rows).map((r) => ({
    desc: r.desc.trim(),
    isCustom: true,
    unit: 'بند',
    requestedQty: Number(r.qty),
    sellPrice: Number(r.price),
    specialty: specialty || undefined,
    technicianName,
  }));
  const total = productionRowsTotal(filledProductionRows(input.rows));
  return {
    id: input.id,
    date: input.date,
    type: PRODUCTION_INVOICE_TYPE,
    customerName: technicianName,
    items,
    total,
    discount: 0,
    netTotal: total,
    notes: [
      `مستحقات إنتاجية${specialty ? ` (${specialty})` : ''} — أمر العمل ${input.order.id}: ${input.order.title}`,
      input.notes.trim(),
    ].filter(Boolean).join('\n'),
    createdBy: input.createdBy,
    openWorkOrderId: input.order.id,
  };
}
