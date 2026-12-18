import type { Customer, Estimate, EstimateCartItem, Invoice, User, WorkOrder } from '../../../types';
import { parseDateSafely } from '../../../utils/formatters';
import { localDateTimeISO } from '../../../utils/localDate';

export interface EstimatesFilterInput {
  searchTerm: string;
  filterCategory: string;
  /** '' every estimate, NO_TEMPLATE_FILTER those without a template, else a template id. */
  filterTemplate?: string;
  filterDesc: string;
  filterLength: string;
  filterWidth: string;
  filterHeight: string;
  sortBy: string;
}

/** Template filter value for estimates built without a work template. */
export const NO_TEMPLATE_FILTER = '__none__';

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
  const filterTemplate = filters.filterTemplate ?? '';

  return [...estimates]
    .filter(
      (e) =>
        !searchTerm ||
        (e.desc && e.desc.includes(searchTerm)) ||
        (e.chassis && e.chassis.includes(searchTerm)) ||
        (e.notes && e.notes.includes(searchTerm)),
    )
    .filter((e) => filterCategory === '' || e.categoryId === filterCategory)
    .filter((e) =>
      filterTemplate === ''
        ? true
        : filterTemplate === NO_TEMPLATE_FILTER
          ? !e.templateId
          : e.templateId === filterTemplate,
    )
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

/** Expands cart estimates into individual factory work order records. */
export function buildWorkOrdersFromCart(
  cart: EstimateCartItem[],
  generateId: (prefix: 'wo' | 'sn') => string,
): WorkOrder[] {
  const created: WorkOrder[] = [];
  const nowIso = localDateTimeISO();
  cart.forEach((cartItem) => {
    for (let i = 0; i < cartItem.requestedQty; i++) {
      created.push({
        id: generateId('wo'),
        date: nowIso,
        items: [{ ...cartItem, serialNumber: generateId('sn'), status: 'قيد التصنيع' }],
      });
    }
  });
  return created;
}

/** Body of the confirmation shown before the cart becomes work orders (one per unit). */
export function workOrdersFromCartMessage(cart: EstimateCartItem[]): string {
  const units = cart.reduce((s, c) => s + Math.max(0, Math.floor(Number(c.requestedQty) || 0)), 0);
  const lines = cart.slice(0, 8).map((c) => `• ${c.desc || 'منتج'} × ${c.requestedQty}`);
  if (cart.length > lines.length) lines.push(`• و${cart.length - lines.length} بنود أخرى`);
  return [
    `سيُنشأ ${units} ${units === 1 ? 'أمر تصنيع' : 'أوامر تصنيع'} (أمر لكل وحدة):`,
    ...lines,
    'لا تحتاج أوامر التصنيع إلى عميل: تبقى مخزوناً جاهزاً للبيع وتُربط بفاتورة عند بيعها. ستُفرَّغ السلة بعد الإنشاء.',
  ].join('\n');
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
