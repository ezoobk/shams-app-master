import type { Customer, Estimate, EstimateCartItem, Invoice, User } from '../../../types';
import { parseDateSafely } from '../../../utils/formatters';

export interface EstimatesFilterInput {
  searchTerm: string;
  filterCategory: string;
  filterDesc: string;
  filterLength: string;
  filterWidth: string;
  filterHeight: string;
  sortBy: string;
}

/** Resolves an estimate's effective creation/sort Date instance safely. */
export function getEstimateDate(e: Estimate): Date {
  return parseDateSafely(e.date || e.lastUpdated || e.id);
}

/** Filters and sorts estimates according to search, dimensions, category, and sort criterion. */
export function filterAndSortEstimates(
  estimates: Estimate[],
  filters: EstimatesFilterInput,
): Estimate[] {
  const { searchTerm, filterCategory, filterDesc, filterLength, filterWidth, filterHeight, sortBy } =
    filters;

  return [...estimates]
    .filter(
      (e) =>
        !searchTerm ||
        (e.desc && e.desc.includes(searchTerm)) ||
        (e.chassis && e.chassis.includes(searchTerm)) ||
        (e.notes && e.notes.includes(searchTerm)),
    )
    .filter((e) => filterCategory === '' || e.categoryId === filterCategory)
    .filter((e) => filterDesc === '' || (e.desc && e.desc.includes(filterDesc)))
    .filter((e) => filterLength === '' || Number(e.length) === Number(filterLength))
    .filter((e) => filterWidth === '' || Number(e.width) === Number(filterWidth))
    .filter((e) => filterHeight === '' || Number(e.height) === Number(filterHeight))
    .sort((a, b) => {
      if (sortBy === 'price') return (b.sellPrice || 0) - (a.sellPrice || 0);
      if (sortBy === 'price_asc') return (a.sellPrice || 0) - (b.sellPrice || 0);
      if (sortBy === 'date_asc') {
        return getEstimateDate(a).getTime() - getEstimateDate(b).getTime();
      }
      if (sortBy === 'updated') {
        const updA = parseDateSafely(a.lastUpdated || a.date || a.id).getTime();
        const updB = parseDateSafely(b.lastUpdated || b.date || b.id).getTime();
        return updB - updA;
      }
      return getEstimateDate(b).getTime() - getEstimateDate(a).getTime();
    });
}

/** Builds a draft proforma invoice payload from selected cart items and customer. */
export function buildProformaInvoiceFromCart(
  cart: EstimateCartItem[],
  proformaCustomerId: string,
  customers: Customer[],
  currentUser: User | null,
): Invoice {
  const customer = customers.find((c) => c.id === proformaCustomerId);
  const subtotal = cart.reduce((sum, item) => sum + item.sellPrice * item.requestedQty, 0);
  return {
    id: '',
    date: '',
    isDraft: true,
    type: 'مبدئية',
    customerName: customer?.name || proformaCustomerId,
    items: cart.map((item) => ({ ...item, notes: '' })),
    total: subtotal,
    discount: 0,
    netTotal: subtotal,
    createdBy: currentUser
      ? {
          id: currentUser.id,
          name: currentUser.displayName,
          jobTitle: currentUser.jobTitle || 'مدير مبيعات',
          signature: currentUser.signature || '',
          stamp: currentUser.stamp || '',
        }
      : undefined,
  };
}
