import type { ApiResult } from '../api/client';
import type { Customer, Invoice } from '../types';
import { findDuplicateParty, findSimilarParties } from './partyNames';
import { RECEIVABLE_INVOICE_TYPE } from './payments';

/** The customer the server tied a saved invoice to (server/services/invoiceCustomerLink.ts). */
interface CustomerLink {
  invoiceId: string;
  customerId: string;
  customerName: string;
  created: boolean;
}

const linksOf = (result: ApiResult): CustomerLink[] =>
  (result.data as { customerLinks?: CustomerLink[] } | undefined)?.customerLinks ?? [];

/** The invoice as the server stored it: with its customer's id. */
export function withCustomerLink(invoice: Invoice, result: ApiResult): Invoice {
  const link = linksOf(result).find((l) => l.invoiceId === invoice.id);
  return link ? { ...invoice, customerId: link.customerId } : invoice;
}

/** What to tell the user when saving registered a customer, or used one with a matching name. */
export function customerLinkNotice(invoice: Invoice, result: ApiResult): string | null {
  const link = linksOf(result).find((l) => l.invoiceId === invoice.id);
  if (!link || invoice.type !== RECEIVABLE_INVOICE_TYPE) return null;
  if (link.created) return `سُجّل «${link.customerName}» في العملاء، وستجد حسابه في «الحسابات».`;
  if (!invoice.customerId && link.customerName.trim() !== invoice.customerName.trim())
    return `حُسبت الفاتورة على العميل المسجّل «${link.customerName}».`;
  return null;
}

/**
 * Registered customers whose names look like the one typed on a final invoice, when saving it would register
 * a new customer. Empty when the invoice already belongs to someone.
 */
export function lookalikeCustomers(invoice: Invoice, customers: readonly Customer[]): Customer[] {
  const name = (invoice.customerName || '').trim();
  if (invoice.type !== RECEIVABLE_INVOICE_TYPE || !name || invoice.customerId) return [];
  if (customers.some((c) => c.name.trim() === name)) return [];
  const others = customers.filter((c) => !c.isCash);
  return findDuplicateParty(name, others) ? [] : findSimilarParties(name, others);
}
