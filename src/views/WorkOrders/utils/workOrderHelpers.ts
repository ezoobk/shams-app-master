import type { Invoice, ShippingOrder, WorkOrder } from '../../../types';
import type { ItemStatusResult, TechInvoiceInfo } from '../types';
import { batchQtyOf, isBatchLine, readyQtyOf, shippedQtyBySerial, soldQtyBySerial } from '../../../config/productionBatch';
import { calculateDurationDays, formatDurationDaysAr, parseDateSafely } from '../../../utils/formatters';

export const getItemStatus = (
  item: {
    serialNumber?: string;
    sn?: string;
    mfgStatus?: string;
    status?: string;
    shippingOrderId?: string;
    batchQty?: number;
    readyQty?: number;
  },
  invoices: Invoice[],
  shippingOrders: ShippingOrder[]
): ItemStatusResult => {
  const itemSn = (item.serialNumber || item.sn)?.trim();
  const inv = invoices.find(
    (invoice) =>
      invoice.type === 'نهائية' &&
      Array.isArray(invoice.items) &&
      invoice.items.some((x: { serialNumber?: string; sn?: string }) => (x.serialNumber || x.sn)?.trim() === itemSn)
  );
  const so = shippingOrders.find(
    (shippingOrder) =>
      (item.shippingOrderId && String(shippingOrder.id) === String(item.shippingOrderId)) ||
      (Array.isArray(shippingOrder.items) &&
        shippingOrder.items.some((x: { serialNumber?: string; sn?: string }) => (x.serialNumber || x.sn)?.trim() === itemSn))
  );
  const mfgStatus = item.mfgStatus || (item.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع');
  let saleStatus = inv || item.status === 'مباع' ? 'مباع' : 'غير مباعة';
  let shippingStatus = so ? 'منقولة' : 'غير منقولة';
  let invs = inv ? [inv] : [];
  let sos = so ? [so] : [];
  const qty = batchQtyOf(item);
  let soldQty = saleStatus === 'مباع' ? 1 : 0;
  let shippedQty = so ? 1 : 0;
  if (isBatchLine(item) && itemSn) {
    const holds = (d: { items?: Array<{ serialNumber?: string; sn?: string }> | null }) =>
      (d.items || []).some((x) => (x.serialNumber || x.sn)?.trim() === itemSn);
    invs = inv ? invoices.filter((i) => i.type === 'نهائية' && holds(i)) : [];
    sos = so ? shippingOrders.filter(holds) : [];
    soldQty = soldQtyBySerial(invs).get(itemSn) ?? 0;
    shippedQty = shippedQtyBySerial(sos).get(itemSn) ?? 0;
    // A batch is «sold» or «shipped» once all its pieces are; until then the rest can still be.
    saleStatus = soldQty >= qty ? 'مباع' : 'غير مباعة';
    shippingStatus = shippedQty >= qty ? 'منقولة' : 'غير منقولة';
  }

  const techInvoices: TechInvoiceInfo[] = invoices
    .filter(
      (i) =>
        i.type === 'إنتاجية' &&
        Array.isArray(i.items) &&
        i.items.some((it: { serialNumber?: string; sn?: string }) => (it.serialNumber || it.sn)?.trim() === itemSn)
    )
    .map((ti) => {
      const matchingItem = ti.items.find(
        (it: { serialNumber?: string; sn?: string }) => (it.serialNumber || it.sn)?.trim() === itemSn
      );
      return {
        id: ti.id,
        date: ti.date,
        specialty: matchingItem?.specialty || 'إنتاجية',
        technicianName: matchingItem?.technicianName || ti.customerName,
      };
    });

  return {
    inv,
    so,
    mfgStatus,
    saleStatus,
    shippingStatus,
    techInvoices,
    qty,
    readyQty: readyQtyOf({ ...item, mfgStatus }),
    soldQty,
    shippedQty,
    invs,
    sos,
  };
};

export const getItemCost = (item: {
  totalCost?: number | string | null;
  cost?: number | string | null;
  materials?: Array<{ qty?: number | string; price?: number | string }>;
} | null | undefined): number => {
  if (!item) return 0;
  if (
    item.totalCost !== undefined &&
    item.totalCost !== null &&
    !isNaN(Number(item.totalCost)) &&
    Number(item.totalCost) > 0
  ) {
    return Number(item.totalCost);
  }
  if (Array.isArray(item.materials) && item.materials.length > 0) {
    const matSum = item.materials.reduce(
      (sum: number, mat) => sum + Number(mat.qty || 0) * Number(mat.price || 0),
      0
    );
    if (matSum > 0) return matSum;
  }
  if (
    item.cost !== undefined &&
    item.cost !== null &&
    !isNaN(Number(item.cost)) &&
    Number(item.cost) > 0
  ) {
    return Number(item.cost);
  }
  if (item.totalCost !== undefined && item.totalCost !== null && !isNaN(Number(item.totalCost))) {
    return Number(item.totalCost);
  }
  return 0;
};

export const getItemCompletionDurationText = (item: {
  _mfgStatus?: string;
  _woDate?: string;
  date?: string;
  sectionStatuses?: Array<{ isCompleted?: boolean; completedAt?: string }>;
  completedAt?: string;
  completionDays?: number;
}): string => {
  if (!item || item._mfgStatus !== 'جاهز') return '';
  const startDate = item._woDate || item.date;
  let latestCompletedAt: string | null = null;
  if (Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0) {
    const dates = item.sectionStatuses
      .filter((s) => s.isCompleted && s.completedAt)
      .map((s) => ({ raw: s.completedAt!, ts: parseDateSafely(s.completedAt).getTime() }))
      .filter((d) => d.ts > 0)
      .sort((a, b) => b.ts - a.ts);
    if (dates.length > 0) latestCompletedAt = dates[0].raw;
  }
  if (!latestCompletedAt && item.completedAt) {
    latestCompletedAt = item.completedAt;
  }
  const days = latestCompletedAt
    ? calculateDurationDays(startDate, latestCompletedAt)
    : typeof item.completionDays === 'number'
      ? item.completionDays
      : null;
  return days !== null ? formatDurationDaysAr(days) : '';
};

export const extractProductivitySpecialties = (invoices: Invoice[]): string[] => {
  const set = new Set<string>([
    'أعمال كهرباء',
    'أعمال سباكة',
    'أعمال حدادة وتصنيع',
    'أعمال نجارة وتشطيب',
    'أعمال دهان وديكور',
    'أعمال تكييف وتهوية',
  ]);
  try {
    const saved = localStorage.getItem('shams_technician_specialties');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) parsed.forEach((s: string) => s && set.add(s.trim()));
    }
  } catch {
    // ignore
  }

  invoices.forEach((inv) => {
    if (inv?.type === 'إنتاجية' && Array.isArray(inv.items)) {
      inv.items.forEach((it: { specialty?: string }) => {
        if (it?.specialty?.trim()) set.add(it.specialty.trim());
      });
    }
  });

  return Array.from(set).filter(Boolean);
};

export const getWoAttachments = (
  wo: WorkOrder | null | undefined
): Array<{ name?: string; type?: string; data?: string; hasData?: boolean }> => {
  if (!wo) return [];
  const itemAtts = (wo.items || [])
    .flatMap((i: { attachments?: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }> }) => i.attachments || [])
    .filter((a) => a?.type?.startsWith('image/') || a?.data || a?.hasData);
  const directAtts = ((wo as { attachments?: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }> }).attachments || []).filter(
    (a) => a?.type?.startsWith('image/') || a?.data || a?.hasData
  );
  return [...itemAtts, ...directAtts];
};
