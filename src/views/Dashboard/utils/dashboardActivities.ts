import type {
  Estimate,
  Invoice,
  Letter,
  PurchaseInvoice,
  ShippingOrder,
  WorkOrder,
} from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import type { RecentActivityItem } from '../types';

export interface BuildRecentActivitiesInput {
  workOrders: ReadonlyArray<WorkOrder>;
  invoices: ReadonlyArray<Invoice>;
  purchaseInvoices: ReadonlyArray<PurchaseInvoice>;
  shippingOrders: ReadonlyArray<ShippingOrder>;
  letters: ReadonlyArray<Letter>;
  estimates: ReadonlyArray<Estimate>;
}

export function buildRecentActivities({
  workOrders,
  invoices,
  purchaseInvoices,
  shippingOrders,
  letters,
  estimates,
}: BuildRecentActivitiesInput): RecentActivityItem[] {
  const list: RecentActivityItem[] = [
    ...(workOrders || []).map((wo) => ({
      id: wo.id,
      date: wo.date,
      type: 'أمر تصنيع',
      category: 'workOrders' as const,
      title: wo.customerName || 'عام',
      details: wo.items?.length ? `${wo.items.length} منتجات` : undefined,
      data: wo,
      tab: 'workOrders',
    })),
    ...(invoices || []).map((inv) => ({
      id: inv.id,
      date: inv.date,
      type: inv.type === 'مبدئية' ? 'فاتورة مبدئية' : 'فاتورة نهائية',
      category: 'invoices' as const,
      title: inv.customerName || 'عميل نقدي',
      details: inv.netTotal ? `${formatCurrency(inv.netTotal)} د.ل` : undefined,
      data: inv,
      tab: 'invoices',
      subTab: 'invoices',
    })),
    ...(purchaseInvoices || []).map((pinv) => ({
      id: pinv.id,
      date: pinv.date,
      type: 'فاتورة مشتريات',
      category: 'purchases' as const,
      title: pinv.supplierName || 'مورد غير محدد',
      details: pinv.netTotal ? `${formatCurrency(pinv.netTotal)} د.ل` : undefined,
      data: pinv,
      tab: 'purchases',
    })),
    ...(shippingOrders || []).map((so) => ({
      id: so.id,
      date: so.date,
      type: 'أمر نقل',
      category: 'shipping' as const,
      title: so.destination || 'بدون وجهة',
      details: so.driverName ? `السائق: ${so.driverName}` : undefined,
      data: so,
      tab: 'invoices',
      subTab: 'shipping',
    })),
    ...(letters || []).map((ltr) => ({
      id: ltr.id,
      date: ltr.date,
      type: 'مراسلة',
      category: 'letters' as const,
      title: (ltr.to ? `${ltr.to} - ` : '') + (ltr.subject || 'مراسلة إدارية'),
      details: ltr.subject || undefined,
      data: ltr,
      tab: 'invoices',
      subTab: 'letters',
    })),
    ...(estimates || []).map((est) => ({
      id: est.id,
      date: est.date,
      type: 'تقدير سعر',
      category: 'estimates' as const,
      title: est.desc || 'تقدير كلفة',
      details: est.sellPrice ? `${formatCurrency(est.sellPrice)} د.ل` : undefined,
      data: est,
      tab: 'estimates',
    })),
  ];

  return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function filterRecentActivities(
  allActivities: ReadonlyArray<RecentActivityItem>,
  selectedCategory: string,
  searchQuery: string
): RecentActivityItem[] {
  let result = [...allActivities];

  if (selectedCategory !== 'all') {
    result = result.filter((item) => {
      if (selectedCategory === 'invoices') {
        return item.type === 'فاتورة نهائية' || item.type === 'فاتورة مبدئية';
      }
      if (selectedCategory === 'workOrders') return item.type === 'أمر تصنيع';
      if (selectedCategory === 'purchases') return item.type === 'فاتورة مشتريات';
      if (selectedCategory === 'letters') return item.type === 'مراسلة';
      if (selectedCategory === 'shipping') return item.type === 'أمر نقل';
      if (selectedCategory === 'estimates') return item.type === 'تقدير سعر';
      return true;
    });
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    result = result.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        Boolean(item.details && item.details.toLowerCase().includes(q))
    );
  }

  return result;
}
