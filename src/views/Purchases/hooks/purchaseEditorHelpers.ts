import type { ApiResult } from '../../../api/client';
import { uploadStorageFiles, type BatchUploadedAttachment } from '../../../api/storageApi';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';
import { processAttachmentFile } from '../../../utils/imageCompression';
import type { PurchaseInvoice, PurchaseItem, Supplier, MasterMaterial } from '../../../types';
import type { AttachmentFile } from '../types';
import { findDuplicateParty } from '../../../config/partyNames';
import { localDateISO, toDateInputValue } from '../../../utils/localDate';

export function createEmptyPurchaseItem(suffix = ''): PurchaseItem {
  return {
    id: `item-${Date.now()}${suffix}`,
    itemName: '',
    qty: 1,
    unit: 'قطعة',
    unitPrice: 0,
    totalPrice: 0,
    notes: '',
  };
}

export function applyPurchaseItemFieldChange(
  items: PurchaseItem[],
  idx: number,
  field: keyof PurchaseItem,
  value: string | number,
  masterMaterials: MasterMaterial[]
): PurchaseItem[] {
  const updated = [...items];
  const item = { ...updated[idx], [field]: value };

  if (field === 'itemName') {
    const trimmed = String(value || '').trim().toLowerCase();
    const matched = masterMaterials.find((m) => m.name.toLowerCase() === trimmed);
    if (matched) {
      if (!item.unit || item.unit === 'قطعة') item.unit = matched.unit || 'قطعة';
      if (!item.unitPrice || Number(item.unitPrice) === 0) {
        item.unitPrice = Number(matched.price) || 0;
        item.totalPrice = (Number(item.qty) || 1) * (Number(matched.price) || 0);
      }
    }
  }

  if (field === 'qty' || field === 'unitPrice') {
    const q = field === 'qty' ? Number(value) || 0 : Number(item.qty) || 0;
    const p = field === 'unitPrice' ? Number(value) || 0 : Number(item.unitPrice) || 0;
    item.totalPrice = q * p;
  }

  updated[idx] = item;
  return updated;
}

export interface BuildPurchaseInvoicePayloadInput {
  finalInvoiceId: string;
  invoiceDate: string;
  supplierName: string;
  selectedSupplierId: string;
  supplierInvoiceNumber: string;
  suppliers: Supplier[];
  validItems: PurchaseItem[];
  subtotal: number;
  discountVal: number;
  netTotal: number;
  notes: string;
  attachments: AttachmentFile[];
  determinedStatus: 'completed' | 'draft';
  existingInvoice: PurchaseInvoice | null;
  creatorName: string;
  creatorId: string;
}

export function buildPurchaseInvoicePayload(input: BuildPurchaseInvoicePayloadInput): PurchaseInvoice {
  const trimmedSupplier = input.supplierName.trim();
  const matchedSupplier =
    input.suppliers.find((s) => s.name.trim().toLowerCase() === trimmedSupplier.toLowerCase()) ||
    (trimmedSupplier ? findDuplicateParty(trimmedSupplier, input.suppliers) : undefined);
  const resolvedSupplierId =
    input.selectedSupplierId && input.selectedSupplierId !== '__manual__'
      ? input.selectedSupplierId
      : matchedSupplier?.id || undefined;

  return {
    id: input.finalInvoiceId,
    date: input.invoiceDate ? toDateInputValue(input.invoiceDate) : localDateISO(),
    supplierName: trimmedSupplier,
    supplierId: resolvedSupplierId,
    invoiceNumber: input.supplierInvoiceNumber.trim() || undefined,
    items: input.validItems.map((it) => ({
      ...it,
      qty: Number(it.qty) || 0,
      unitPrice: Number(it.unitPrice) || 0,
      totalPrice: Number(it.totalPrice) || Number(it.qty) * Number(it.unitPrice),
    })),
    total: input.subtotal,
    discount: input.discountVal,
    netTotal: input.netTotal,
    notes: input.notes.trim() || undefined,
    attachments: input.attachments.length > 0 ? input.attachments : undefined,
    status: input.determinedStatus,
    createdBy: input.existingInvoice?.createdBy || input.creatorName,
    createdById: input.existingInvoice?.createdById || input.creatorId,
  };
}

export interface SavePurchaseWithReservationParams {
  editingInvoiceId: string | null;
  reservedInvoiceRef: { current: string | null };
  supplierName: string;
  invoiceYear: number;
  generateIdAsync: (type: string, prefix?: string, suffix?: string, year?: number) => Promise<string>;
  buildInvoiceData: (finalInvoiceId: string) => PurchaseInvoice;
  setPurchaseInvoices: CollectionSetter<PurchaseInvoice>;
}

/**
 * Reserves a new purchase invoice ID once and keeps it in `reservedInvoiceRef` across network failures
 * so retries reuse the same number without leaving gaps, persisting via a single server-confirmed save.
 */
export async function savePurchaseInvoiceWithReservation(
  params: SavePurchaseWithReservationParams
): Promise<{ invoiceData: PurchaseInvoice; result: ApiResult }> {
  const {
    editingInvoiceId,
    reservedInvoiceRef,
    supplierName,
    invoiceYear,
    generateIdAsync,
    buildInvoiceData,
    setPurchaseInvoices,
  } = params;

  let finalInvoiceId = editingInvoiceId;
  if (!finalInvoiceId) {
    if (reservedInvoiceRef.current) {
      finalInvoiceId = reservedInvoiceRef.current;
    } else {
      finalInvoiceId = await generateIdAsync('pinv', supplierName.trim(), '', invoiceYear);
      reservedInvoiceRef.current = finalInvoiceId;
    }
  }

  const invoiceData = buildInvoiceData(finalInvoiceId);
  const result = await setPurchaseInvoices(
    (prev) =>
      editingInvoiceId
        ? prev.map((inv) => (inv.id === editingInvoiceId ? invoiceData : inv))
        : [invoiceData, ...prev.filter((inv) => inv.id !== finalInvoiceId)],
    { optimistic: false }
  );

  if (result.success) {
    reservedInvoiceRef.current = null;
  }

  return { invoiceData, result };
}

/**
 * Compresses images (zero Base64) and passes valid PDFs through before uploading to storage.
 */
export async function processAndUploadPurchaseAttachments(
  files: File[]
): Promise<{ uploaded: BatchUploadedAttachment[]; errors: string[] }> {
  const processedFiles: File[] = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const processed = await processAttachmentFile(file);
      processedFiles.push(processed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل تجهيز الملف';
      errors.push(`${file.name}: ${msg}`);
    }
  }

  if (processedFiles.length === 0) {
    return { uploaded: [], errors };
  }

  const uploadRes = await uploadStorageFiles(processedFiles, 'purchases');
  return {
    uploaded: uploadRes.uploaded,
    errors: [...errors, ...uploadRes.errors],
  };
}
