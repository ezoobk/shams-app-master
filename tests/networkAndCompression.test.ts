import { describe, it, expect, vi } from 'vitest';
import {
  getPayloadTimeoutMs,
  parseApiErrorMessage,
  formatNetworkError,
  inFlightHealthCheck,
  isSseEventsUrl,
} from '../src/api/networkResilience';
import {
  MAX_ATTACHMENT_BYTES,
  validateAttachmentFile,
  computeCompressionPlan,
  buildCompressedFilename,
} from '../src/utils/imageCompression';
import { resolveAttachmentSource, isImageAttachment } from '../src/api/storageApi';
import { executeCollectionMutation } from '../src/hooks/useDatabaseCollection';
import { savePurchaseInvoiceWithReservation } from '../src/views/Purchases/hooks/purchaseEditorHelpers';
import type { PurchaseInvoice } from '../src/types';

function makeFakeFile(name: string, type: string, sizeBytes: number): File {
  const bytes = new Uint8Array(Math.min(sizeBytes, 16));
  const file = new File([bytes], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('UI-5A: Network Resilience & Dynamic Timeouts', () => {
  it('computes 60s for GET and 45s-120s scaled by payload size for write bodies', () => {
    expect(getPayloadTimeoutMs()).toBe(60_000);
    expect(getPayloadTimeoutMs(null)).toBe(60_000);
    expect(getPayloadTimeoutMs(undefined, 'GET')).toBe(60_000);
    expect(getPayloadTimeoutMs(undefined, 'POST')).toBe(45_000);

    const smallTimeout = getPayloadTimeoutMs(JSON.stringify({ ok: true }), 'POST');
    expect(smallTimeout).toBeGreaterThanOrEqual(45_000);
    expect(smallTimeout).toBeLessThan(50_000);

    const mediumBlob = { size: 5 * 1024 * 1024 } as unknown as Blob;
    Object.setPrototypeOf(mediumBlob, Blob.prototype);
    const mediumTimeout = getPayloadTimeoutMs(mediumBlob, 'POST');
    expect(mediumTimeout).toBeGreaterThan(75_000);
    expect(mediumTimeout).toBeLessThan(90_000);

    const hugeBlob = { size: 20 * 1024 * 1024 } as unknown as Blob;
    Object.setPrototypeOf(hugeBlob, Blob.prototype);
    expect(getPayloadTimeoutMs(hugeBlob, 'POST')).toBe(120_000);

    expect(isSseEventsUrl('http://localhost:3112/api/events?ticket=xyz')).toBe(true);
    expect(isSseEventsUrl('http://localhost:3112/api/events/ticket')).toBe(false);
  });

  it('extracts JSON error/message and translates 413, 504, 524, and AbortError to Arabic', () => {
    expect(parseApiErrorMessage(400, JSON.stringify({ error: 'بيانات غير مكتملة' }))).toBe('بيانات غير مكتملة');
    expect(parseApiErrorMessage(422, { message: 'خطأ في التحقق' })).toBe('خطأ في التحقق');

    const msg413 = parseApiErrorMessage(413, 'Payload Too Large');
    expect(msg413).toContain('10MB');

    const msg504 = parseApiErrorMessage(504, '<html>Gateway Timeout</html>');
    expect(msg504).toContain('انتهت مهلة استجابة الخادم');

    const msg524 = parseApiErrorMessage(524, '');
    expect(msg524).toContain('انتهت مهلة استجابة الخادم');

    const abortErr = new Error('The operation was aborted.');
    abortErr.name = 'AbortError';
    expect(formatNetworkError(abortErr)).toContain('انتهت المهلة الزمنية للطلب');

    expect(formatNetworkError(new Error('Failed to fetch'))).toContain('Failed to fetch');
  });

  it('coalesces concurrent inFlightHealthCheck calls and resets after completion', async () => {
    let resolveCheck!: (val: boolean) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveCheck = resolve;
        })
    );

    const p1 = inFlightHealthCheck(fetcher);
    const p2 = inFlightHealthCheck(fetcher);
    const p3 = inFlightHealthCheck(fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1);
    resolveCheck(true);
    expect(await Promise.all([p1, p2, p3])).toEqual([true, true, true]);

    const fetcher2 = vi.fn(async () => false);
    expect(await inFlightHealthCheck(fetcher2)).toBe(false);
    expect(fetcher2).toHaveBeenCalledTimes(1);
  });
});

describe('UI-5A: Attachment Validation & Compression Plan', () => {
  it('rejects unsupported formats (SVG/GIF/empty) and oversized PDFs, while allowing valid PDF <= 10MB', () => {
    const svg = makeFakeFile('logo.svg', 'image/svg+xml', 1024);
    expect(validateAttachmentFile(svg).valid).toBe(false);

    const gif = makeFakeFile('anim.gif', 'image/gif', 1024);
    expect(validateAttachmentFile(gif).valid).toBe(false);

    const empty = makeFakeFile('empty.png', 'image/png', 0);
    expect(validateAttachmentFile(empty).valid).toBe(false);

    const bigPdf = makeFakeFile('doc.pdf', 'application/pdf', MAX_ATTACHMENT_BYTES + 1);
    const bigPdfRes = validateAttachmentFile(bigPdf);
    expect(bigPdfRes.valid).toBe(false);
    expect(bigPdfRes.error).toContain('10MB');

    const validPdf = makeFakeFile('invoice.pdf', 'application/pdf', 2 * 1024 * 1024);
    expect(validateAttachmentFile(validPdf)).toEqual({ valid: true, mimeType: 'application/pdf' });
  });

  it('computes normal vs heavy vs preserveTransparency compression plans and .jpg filenames', () => {
    const pdfPlan = computeCompressionPlan({
      sizeBytes: 5 * 1024 * 1024,
      width: 0,
      height: 0,
      mimeType: 'application/pdf',
    });
    expect(pdfPlan.shouldCompress).toBe(false);

    const smallPlan = computeCompressionPlan({
      sizeBytes: 150 * 1024,
      width: 1200,
      height: 900,
      mimeType: 'image/png',
    });
    expect(smallPlan.shouldCompress).toBe(false);

    const mediumPlan = computeCompressionPlan({
      sizeBytes: 400 * 1024,
      width: 2400,
      height: 1600,
      mimeType: 'image/png',
    });
    expect(mediumPlan).toEqual({
      shouldCompress: true,
      maxDimension: 1800,
      quality: 0.8,
      targetMimeType: 'image/jpeg',
      fillWhiteBackground: true,
    });

    const heavyPlan = computeCompressionPlan({
      sizeBytes: 2 * 1024 * 1024,
      width: 4000,
      height: 3000,
      mimeType: 'image/webp',
    });
    expect(heavyPlan).toEqual({
      shouldCompress: true,
      maxDimension: 1500,
      quality: 0.72,
      targetMimeType: 'image/jpeg',
      fillWhiteBackground: true,
    });

    const logoPlan = computeCompressionPlan({
      sizeBytes: 600 * 1024,
      width: 2000,
      height: 2000,
      mimeType: 'image/png',
      preserveTransparency: true,
    });
    expect(logoPlan).toEqual({
      shouldCompress: true,
      maxDimension: 1200,
      quality: 1,
      targetMimeType: 'image/png',
      fillWhiteBackground: false,
    });

    expect(buildCompressedFilename('scan.png', 'image/jpeg')).toBe('scan.jpg');
    expect(buildCompressedFilename('photo.webp', 'image/jpeg')).toBe('photo.jpg');
    expect(buildCompressedFilename('logo.png', 'image/png')).toBe('logo.png');
  });

  it('resolves purchase attachment URLs defensively for storageKey/url and legacy data URLs', () => {
    expect(resolveAttachmentSource({ url: '/api/storage/signed?key=abc', data: undefined })).toContain(
      '/api/storage/signed?key=abc'
    );
    expect(resolveAttachmentSource({ data: 'data:image/png;base64,AAAA' })).toBe('data:image/png;base64,AAAA');
    expect(isImageAttachment({ name: 'bill.jpg', type: '', url: '/api/storage/signed?key=x' })).toBe(true);
  });
});

describe('UI-5A: Server-Confirmed Save (optimistic: false) & reservedInvoiceRef', () => {
  it('commits state ONLY after server confirmation when optimistic is false', async () => {
    const existing: PurchaseInvoice = {
      id: 'Ref-001-PINV-2026-A',
      date: '2026-01-01',
      supplierName: 'A',
      items: [],
      total: 100,
      discount: 0,
      netTotal: 100,
    };
    const nextItem: PurchaseInvoice = { ...existing, id: 'Ref-002-PINV-2026-B', supplierName: 'B' };

    const committedStates: PurchaseInvoice[][] = [];
    const failRes = await executeCollectionMutation({
      tableName: 'purchase_invoices',
      currentData: [existing],
      nextState: [nextItem, existing],
      optimistic: false,
      commitLocalState: (data) => committedStates.push(data),
      upsertFn: async () => ({ success: false, error: '504 Gateway Timeout' }),
      deleteFn: async () => ({ success: true }),
    });

    expect(failRes.success).toBe(false);
    expect(committedStates).toHaveLength(0);

    const okRes = await executeCollectionMutation({
      tableName: 'purchase_invoices',
      currentData: [existing],
      nextState: [nextItem, existing],
      optimistic: false,
      commitLocalState: (data) => committedStates.push(data),
      upsertFn: async () => ({ success: true }),
      deleteFn: async () => ({ success: true }),
    });

    expect(okRes.success).toBe(true);
    expect(committedStates).toHaveLength(1);
    expect(committedStates[0]).toHaveLength(2);
  });

  it('preserves reservedInvoiceRef on failure and reuses the same ID on retry without gaps', async () => {
    const reservedInvoiceRef = { current: null as string | null };
    const generateIdAsync = vi.fn(async () => 'Ref-010-PINV-2026-Supplier');

    let serverShouldFail = true;
    let storedList: PurchaseInvoice[] = [];
    const setPurchaseInvoices = vi.fn(
      async (
        updater: PurchaseInvoice[] | ((prev: PurchaseInvoice[]) => PurchaseInvoice[]),
        options?: { optimistic?: boolean }
      ) => {
        expect(options).toEqual({ optimistic: false });
        if (serverShouldFail) {
          return { success: false, error: 'انقطع الاتصال بالخادم' };
        }
        storedList = typeof updater === 'function' ? updater(storedList) : updater;
        return { success: true };
      }
    );

    const buildInvoiceData = (id: string): PurchaseInvoice => ({
      id,
      date: '2026-11-28T00:00:00.000Z',
      supplierName: 'Supplier',
      items: [],
      total: 0,
      discount: 0,
      netTotal: 0,
      status: 'draft',
    });

    // Attempt 1: network fails — ID is reserved and kept in ref, nothing added to list
    const attempt1 = await savePurchaseInvoiceWithReservation({
      editingInvoiceId: null,
      reservedInvoiceRef,
      supplierName: 'Supplier',
      invoiceYear: 2026,
      generateIdAsync,
      buildInvoiceData,
      setPurchaseInvoices,
    });

    expect(attempt1.result.success).toBe(false);
    expect(generateIdAsync).toHaveBeenCalledTimes(1);
    expect(reservedInvoiceRef.current).toBe('Ref-010-PINV-2026-Supplier');
    expect(storedList).toHaveLength(0);

    // Attempt 2: retry — reuses reservedInvoiceRef without generating a new ID, then clears ref
    serverShouldFail = false;
    const attempt2 = await savePurchaseInvoiceWithReservation({
      editingInvoiceId: null,
      reservedInvoiceRef,
      supplierName: 'Supplier',
      invoiceYear: 2026,
      generateIdAsync,
      buildInvoiceData,
      setPurchaseInvoices,
    });

    expect(attempt2.result.success).toBe(true);
    expect(generateIdAsync).toHaveBeenCalledTimes(1);
    expect(attempt2.invoiceData.id).toBe('Ref-010-PINV-2026-Supplier');
    expect(reservedInvoiceRef.current).toBeNull();
    expect(storedList).toHaveLength(1);
    expect(storedList[0]?.id).toBe('Ref-010-PINV-2026-Supplier');
  });
});
