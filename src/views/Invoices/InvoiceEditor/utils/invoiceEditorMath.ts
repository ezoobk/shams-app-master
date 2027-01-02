import type { User } from '../../../../context/AuthContext';
import type {
  Estimate,
  Invoice,
  InvoiceItem,
  MasterMaterial,
  ShippingOrder,
  WorkOrder,
} from '../../../../types';
import { isBatchLine } from '../../../../config/productionBatch';
import { batchLimits } from './batchInvoiceLines';
import { invoiceItemQty } from '../../../../utils/invoiceItemQty';
import type { InvoiceTotalsResult } from '../types';

export function safeFiniteInvoiceNumber(value: unknown, fallback = 0): number {
  if (value === '' || value === null || value === undefined) return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function roundInvoiceCurrency3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function calcInvoiceLineTotal(sellPrice?: number | string, requestedQty?: number | string): number {
  const safePrice = Math.max(0, safeFiniteInvoiceNumber(sellPrice, 0));
  const rawQty =
    requestedQty === '' || requestedQty === null || requestedQty === undefined
      ? 1
      : safeFiniteInvoiceNumber(requestedQty, 0);
  const safeQty = Math.max(0, rawQty);
  return roundInvoiceCurrency3(safePrice * safeQty);
}

export interface CalculateInvoiceTotalsLocalParams {
  items: ReadonlyArray<{ sellPrice?: number | string; requestedQty?: number | string }>;
  discountType?: 'percent' | 'fixed';
  discountValue?: number | string;
}

export function calculateInvoiceTotalsLocal({
  items,
  discountType = 'fixed',
  discountValue = 0,
}: CalculateInvoiceTotalsLocalParams): InvoiceTotalsResult {
  const safeItems = Array.isArray(items) ? items : [];
  const subtotal = roundInvoiceCurrency3(
    safeItems.reduce((sum, item) => sum + calcInvoiceLineTotal(item?.sellPrice, item?.requestedQty), 0)
  );

  const safeDiscountInput = Math.max(0, safeFiniteInvoiceNumber(discountValue, 0));
  const rawDiscount =
    discountType === 'percent' ? (subtotal * safeDiscountInput) / 100 : safeDiscountInput;

  const discount = roundInvoiceCurrency3(Math.min(subtotal, Math.max(0, rawDiscount)));
  const netTotal = roundInvoiceCurrency3(Math.max(0, subtotal - discount));

  return { subtotal, discount, netTotal };
}

export function buildInitialInvoiceDraft(
  editingInvoice: Invoice,
  currentUser: User | null | undefined,
  users: ReadonlyArray<User>
): Invoice {
  const initial = JSON.parse(JSON.stringify(editingInvoice)) as Invoice;
  const isNewInvoice = Boolean(initial.isDraft || !initial.id);

  if (Array.isArray(initial.items)) {
    initial.items = initial.items.map((item: InvoiceItem) =>
      item.requestedQty == null && item.qty != null ? { ...item, requestedQty: invoiceItemQty(item) } : item
    );
  }

  if (isNewInvoice && Array.isArray(initial.items)) {
    initial.items = initial.items.map((item: InvoiceItem) => ({
      ...item,
      notes: initial.isDraft && !initial.id ? '' : item.notes || '',
    }));
  }

  if (isNewInvoice) {
    if (!initial.createdBy && currentUser) {
      initial.createdBy = {
        id: currentUser.id,
        name: currentUser.displayName,
        jobTitle: currentUser.jobTitle || 'مدير مبيعات',
        signature: currentUser.signature || '',
        stamp: currentUser.stamp || '',
      };
    } else if (initial.createdBy) {
      const matched =
        (users || []).find(
          (u: User) => u.id === initial.createdBy?.id || u.displayName === initial.createdBy?.name
        ) || currentUser;
      if (matched) {
        initial.createdBy.signature = initial.createdBy.signature || matched.signature || '';
        initial.createdBy.stamp = initial.createdBy.stamp || matched.stamp || '';
        initial.createdBy.jobTitle = initial.createdBy.jobTitle || matched.jobTitle || 'مدير مبيعات';
      }
    }
  } else if (initial.createdBy) {
    // Preserve original creator metadata on existing saved invoices
    const originalCreator = (users || []).find(
      (u: User) =>
        (initial.createdBy?.id && u.id === initial.createdBy.id) ||
        (initial.createdBy?.name &&
          (u.displayName === initial.createdBy.name || u.username === initial.createdBy.name))
    );
    if (originalCreator) {
      initial.createdBy = {
        id: originalCreator.id,
        name: initial.createdBy.name || originalCreator.displayName,
        jobTitle: originalCreator.jobTitle || initial.createdBy.jobTitle || 'مدير مبيعات',
        signature: originalCreator.signature || initial.createdBy.signature || '',
        stamp: originalCreator.stamp || initial.createdBy.stamp || '',
      };
    }
  }

  return initial;
}

/**
 * Materials offered by the invoice picker. A material may appear on several lines (e.g. the same
 * "window per m²" at two grades or for two rooms), so lines already on the invoice are not excluded.
 */
export function filterAvailableInvoiceMaterials(
  masterMaterials: ReadonlyArray<MasterMaterial>,
  _items: ReadonlyArray<InvoiceItem>
): MasterMaterial[] {
  return [...(masterMaterials || [])];
}

export function filterAvailableEstimatesOrProducts(params: {
  invoiceType: Invoice['type'];
  invoiceId?: string;
  items: ReadonlyArray<InvoiceItem>;
  estimates: ReadonlyArray<Estimate>;
  workOrders: ReadonlyArray<WorkOrder>;
  invoices: ReadonlyArray<Invoice>;
  shippingOrders: ReadonlyArray<ShippingOrder>;
}) {
  const { invoiceType, invoiceId, items, estimates, workOrders, invoices, shippingOrders } = params;

  if (invoiceType === 'مبدئية') {
    const existingIds = new Set(items.filter((it) => it.id != null).map((it) => String(it.id)));
    const existingKeys = new Set(items.map((it) => `${it.desc}_${it.chassis}_${it.sellPrice}`));
    return (estimates || []).filter(
      (est) =>
        !existingIds.has(est.id.toString()) &&
        !existingKeys.has(`${est.desc}_${est.chassis}_${est.sellPrice}`)
    );
  }

  const existingSNs = new Set(items.map((it) => it.serialNumber).filter(Boolean));
  const limits = batchLimits(workOrders || [], invoices || [], invoiceId);
  return (workOrders || [])
    .flatMap((wo) =>
      (wo.items || []).map((i) => ({
        ...i,
        date: i.date || wo.date,
        lastUpdated: i.lastUpdated || i.date || wo.date,
        woId: wo.id,
        ...(isBatchLine(i) ? { availableQty: limits.get(i.serialNumber)?.max ?? 0 } : {}),
      }))
    )
    .filter((i) => {
      if (!i.serialNumber || existingSNs.has(i.serialNumber)) return false;
      // A batch is offered while pieces of it are not sold, even after some were sold or shipped.
      if (isBatchLine(i)) return (limits.get(i.serialNumber)?.max ?? 0) > 0;
      if (i.status === 'مباع' || i.saleStatus === 'مباع') return false;
      const isSoldInOtherInvoice = (invoices || []).some(
        (otherInv) =>
          otherInv.type === 'نهائية' &&
          otherInv.id !== invoiceId &&
          Array.isArray(otherInv.items) &&
          otherInv.items.some((it) => it.serialNumber === i.serialNumber)
      );
      if (isSoldInOtherInvoice) return false;
      if (i.shippingStatus === 'منقولة') return false;
      const isShipped = (shippingOrders || []).some(
        (so) => Array.isArray(so.items) && so.items.some((it) => it.serialNumber === i.serialNumber)
      );
      return !isShipped;
    });
}

/**
 * Lines kept by "save as new": everything except serial-numbered factory products (a product with an
 * S/N can be sold once). Material and free lines are always kept, even if they carry an S/N field.
 */
export function copyableInvoiceItems(items: ReadonlyArray<InvoiceItem>): InvoiceItem[] {
  return items.filter((it) => it.isMaterial || it.isCustom || !String(it.serialNumber ?? '').trim());
}
