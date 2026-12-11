import { useMemo } from 'react';
import { useInvoices } from '../../context/InvoicesContext';
import { usePurchases } from '../../context/PurchasesContext';
import { RECEIVABLE_INVOICE_TYPE, remainingAmount, type OpenDocument, type VoucherPartyType } from '../../config/payments';

/**
 * Open (not fully paid) invoices of a customer or supplier, oldest first: final sales invoices, or
 * non-draft purchase invoices (the same set the server spreads a voucher over). Invoices saved without a
 * party id are matched by the party's exact name.
 */
export function useOpenDocuments(
  partyType: VoucherPartyType,
  party: { id: string | number; name: string } | null | undefined
): OpenDocument[] {
  const { invoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();

  return useMemo(() => {
    if (!party || (partyType !== 'customer' && partyType !== 'supplier')) return [];
    const partyId = String(party.id);
    const partyName = String(party.name || '').trim();
    const matches = (id?: string, name?: string) => (id ? id === partyId : String(name || '').trim() === partyName);
    const docs: OpenDocument[] =
      partyType === 'customer'
        ? (invoices || [])
            .filter((inv) => inv.type === RECEIVABLE_INVOICE_TYPE && matches(inv.customerId, inv.customerName))
            .map((inv) => ({ id: inv.id, label: inv.id, date: inv.date, remaining: remainingAmount(inv.netTotal, inv.paidAmount) }))
        : (purchaseInvoices || [])
            .filter((inv) => inv.status !== 'draft' && matches(inv.supplierId, inv.supplierName))
            .map((inv) => ({
              id: inv.id,
              label: inv.invoiceNumber ? `${inv.invoiceNumber} (${inv.id})` : inv.id,
              date: inv.date,
              remaining: remainingAmount(inv.netTotal, inv.paidAmount),
            }));
    return docs.filter((d) => d.remaining > 0).sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));
  }, [partyType, party, invoices, purchaseInvoices]);
}
