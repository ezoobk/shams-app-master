import { numberToArabicWords } from '../../utils/formatters';
import { FALLBACK_COMPANY_NAME_AR } from '../../config/platformBrand';
import type { AppSettings, Invoice, InvoiceItem } from '../../types';
import { RECEIVABLE_INVOICE_TYPE, remainingAmount as remainingAmountOf } from '../../config/payments';
import { localDateISO } from '../../utils/localDate';

export interface ThermalReceiptLineItem {
  desc: string;
  qty: number;
  unitPrice: number;
  total: number;
  unit?: string | null;
  serialNumbers?: string[];
}

export interface ThermalReceiptPayload {
  invoiceId: string;
  dateStr: string;
  timeStr: string;
  invoiceTypeLabel: string;
  customerName: string;
  companyNameAr: string;
  companySubtitle: string;
  companyPhones: string;
  items: ThermalReceiptLineItem[];
  subtotal: number;
  discount: number;
  netTotal: number;
  remainingAmount: number;
  tafqeet: string;
  notes: string;
  /** Text under the receipt (quick sale setting), above the thank-you line. */
  footer?: string;
}

function toSafeNumber(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

/** Formats Libyan Dinar strictly with 3 decimal digits cleanly for POS receipts. */
export function formatThermalLyd(amount: number | string | null | undefined): string {
  const num = toSafeNumber(amount, 0);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(num);
}

function resolveDateAndTime(rawDate: unknown): { dateStr: string; timeStr: string } {
  const str = typeof rawDate === 'string' ? rawDate.trim() : '';
  if (!str) {
    const now = new Date();
    return {
      dateStr: localDateISO(now),
      timeStr: now.toTimeString().slice(0, 5),
    };
  }
  const isoDate = str.slice(0, 10);
  const timeMatch = str.match(/T(\d{2}:\d{2})/);
  return {
    dateStr: isoDate,
    timeStr: timeMatch ? timeMatch[1] : new Date().toTimeString().slice(0, 5),
  };
}

function buildGroupedItems(rawItems: InvoiceItem[]): ThermalReceiptLineItem[] {
  const grouped = new Map<string, ThermalReceiptLineItem>();
  for (const item of rawItems) {
    if (!item) continue;
    const desc = String(item.desc ?? item.name ?? 'صنف').trim() || 'صنف';
    const qty = Math.max(0, toSafeNumber(item.requestedQty ?? item.qty, 1));
    const unitPrice = toSafeNumber(item.sellPrice ?? item.unitPrice, 0);
    const key = `${desc}__${unitPrice}__${item.unit || ''}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.qty += qty;
      existing.total = Number((existing.qty * existing.unitPrice).toFixed(3));
      if (item.serialNumber) {
        existing.serialNumbers = [...(existing.serialNumbers || []), item.serialNumber];
      }
      continue;
    }
    grouped.set(key, {
      desc,
      qty,
      unitPrice,
      total: Number((qty * unitPrice).toFixed(3)),
      unit: item.unit || null,
      serialNumbers: item.serialNumber ? [item.serialNumber] : undefined,
    });
  }
  return Array.from(grouped.values());
}

/** Transforms an invoice + appSettings snapshot into normalized 80mm POS receipt data. */
export function buildThermalReceiptData(
  invoice: Partial<Invoice> & { isDraft?: boolean; receiptFooter?: string },
  appSettings: Partial<AppSettings>
): ThermalReceiptPayload {
  const items = buildGroupedItems(Array.isArray(invoice.items) ? invoice.items : []);
  const computedSubtotal = items.reduce((sum, it) => sum + it.total, 0);
  const subtotal = Number(toSafeNumber(invoice.total, computedSubtotal).toFixed(3));
  const discount = Number(Math.max(0, toSafeNumber(invoice.discount, 0)).toFixed(3));
  const netFallback = Math.max(0, subtotal - discount);
  const netTotal = Number(toSafeNumber(invoice.netTotal ?? invoice.totalAmount, netFallback).toFixed(3));
  // Final invoices carry a server-maintained paidAmount; legacy snapshots may still hold remainingAmount.
  const typeForBalance = String(invoice.type || 'نهائية').trim();
  const remainingAmount =
    typeForBalance === RECEIVABLE_INVOICE_TYPE && invoice.paidAmount !== undefined && invoice.paidAmount !== null
      ? remainingAmountOf(netTotal, toSafeNumber(invoice.paidAmount, 0))
      : Number(Math.max(0, toSafeNumber(invoice.remainingAmount, 0)).toFixed(3));
  const { dateStr, timeStr } = resolveDateAndTime(invoice.date);

  const typeRaw = String(invoice.type || 'نهائية').trim();
  const invoiceTypeLabel =
    typeRaw === 'مبدئية'
      ? 'فاتورة مبدئية'
      : typeRaw === 'إنتاجية'
        ? 'فاتورة إنتاجية'
        : 'إيصال مبيعات';

  return {
    invoiceId: String(invoice.id || (invoice.isDraft ? 'مسودة' : 'POS-000')),
    dateStr,
    timeStr,
    invoiceTypeLabel,
    customerName: String(invoice.customerName || 'زبون نقدي').trim(),
    companyNameAr: String(appSettings.companyNameAr || FALLBACK_COMPANY_NAME_AR).split('\n')[0].trim(),
    companySubtitle: String(appSettings.address || '').trim(),
    companyPhones: String(appSettings.phones || '').trim(),
    items,
    subtotal,
    discount,
    netTotal,
    remainingAmount,
    tafqeet: numberToArabicWords(netTotal),
    notes: String(invoice.notes || '').trim(),
    ...(invoice.receiptFooter?.trim() ? { footer: invoice.receiptFooter.trim() } : {}),
  };
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates self-contained RTL HTML strictly scoped for 80mm thermal printers (`72mm` printable area,
 * pure #000/#fff contrast, `@page { size: 80mm auto; margin: 2mm; }`, tabular-nums).
 */
export function buildThermalReceiptHtml(receipt: ThermalReceiptPayload): string {
  const itemsHtml = receipt.items
    .map(
      (item, idx) => `
      <div class="item">
        <div class="item-title">${idx + 1}. ${escapeHtml(item.desc)}</div>
        <div class="item-row">
          <span class="num">${item.qty} x ${formatThermalLyd(item.unitPrice)}</span>
          <span class="num bold">${formatThermalLyd(item.total)} د.ل</span>
        </div>
      </div>`
    )
    .join('');

  const discountRow =
    receipt.discount > 0
      ? `<div class="summary-row"><span>الخصم:</span><span class="num">-${formatThermalLyd(receipt.discount)} د.ل</span></div>`
      : '';
  const notesBlock = receipt.notes
    ? `<div class="notes">ملاحظة: ${escapeHtml(receipt.notes.slice(0, 160))}</div>`
    : '';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>إيصال ${escapeHtml(receipt.invoiceId)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  * { box-sizing: border-box; color: #000 !important; background: #fff !important; box-shadow: none !important; }
  html, body {
    margin: 0; padding: 0; width: 72mm; background: #fff; color: #000;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif; font-size: 12px; line-height: 1.4; direction: rtl;
  }
  .receipt { width: 72mm; padding: 2mm 1mm; }
  .center { text-align: center; }
  .bold { font-weight: 700; }
  .company { font-size: 15px; font-weight: 800; margin-bottom: 2px; }
  .sub { font-size: 11px; margin-bottom: 2px; }
  .divider { border-top: 1px dashed #000; margin: 6px 0; }
  .meta-row, .item-row, .summary-row {
    display: flex; justify-content: space-between; align-items: baseline; gap: 6px;
  }
  .meta-row { font-size: 11px; margin-bottom: 2px; }
  .item { padding: 4px 0; border-bottom: 1px dotted #000; }
  .item-title, .notes, .sub { white-space: pre-line; }
  .item-title { font-weight: 700; font-size: 12px; word-break: break-word; margin-bottom: 2px; }
  .item-row { font-size: 11px; }
  .num { font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: embed; white-space: nowrap; }
  .summary-row { font-size: 12px; margin: 3px 0; }
  .net-row { font-size: 14px; font-weight: 800; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 0; margin: 4px 0; }
  .tafqeet { font-size: 11px; font-weight: 700; margin-top: 4px; text-align: center; }
  .notes { font-size: 10px; margin-top: 5px; border-top: 1px dashed #000; padding-top: 4px; }
  .footer { font-size: 10px; text-align: center; margin-top: 8px; }
</style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="company">${escapeHtml(receipt.companyNameAr)}</div>
      ${receipt.companySubtitle ? `<div class="sub">${escapeHtml(receipt.companySubtitle)}</div>` : ''}
      ${receipt.companyPhones ? `<div class="sub num">${escapeHtml(receipt.companyPhones)}</div>` : ''}
    </div>
    <div class="divider"></div>
    <div class="center bold">${escapeHtml(receipt.invoiceTypeLabel)}</div>
    <div class="meta-row"><span>رقم الفاتورة:</span><span class="num bold">${escapeHtml(receipt.invoiceId)}</span></div>
    <div class="meta-row"><span>التاريخ والوقت:</span><span class="num">${escapeHtml(receipt.dateStr)} ${escapeHtml(receipt.timeStr)}</span></div>
    <div class="meta-row"><span>العميل:</span><span class="bold">${escapeHtml(receipt.customerName)}</span></div>
    <div class="divider"></div>
    <div>${itemsHtml}</div>
    <div class="divider"></div>
    <div class="summary-row"><span>المجموع الفرعي:</span><span class="num">${formatThermalLyd(receipt.subtotal)} د.ل</span></div>
    ${discountRow}
    <div class="summary-row net-row"><span>الصافي النهائي:</span><span class="num">${formatThermalLyd(receipt.netTotal)} د.ل</span></div>
    <div class="tafqeet">${escapeHtml(receipt.tafqeet)}</div>
    ${notesBlock}
    ${receipt.footer ? `<div class="footer" style="white-space: pre-wrap">${escapeHtml(receipt.footer)}</div>` : ''}
    <div class="footer">شكراً لتعاملكم معنا • ${escapeHtml(receipt.companyNameAr)}</div>
  </div>
</body>
</html>`;
}

/** Prints 80mm thermal HTML inside an isolated hidden iframe so main A4 layout & CSS remain untouched. */
export async function printThermalReceiptInIsolatedIframe(receipt: ThermalReceiptPayload): Promise<void> {
  await printHtmlInIsolatedIframe(buildThermalReceiptHtml(receipt));
}

/** Prints a complete HTML document from a hidden frame, leaving the page and its print styles alone. */
export async function printHtmlInIsolatedIframe(html: string): Promise<void> {
  if (typeof document === 'undefined') {
    throw new Error('الطباعة عبر المتصفح غير متاحة خارج بيئة المتصفح.');
  }
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  try {
    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;
    if (!frameDoc || !frameWin) {
      throw new Error('تعذر إنشاء إطار الطباعة المعزول.');
    }
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    await new Promise<void>((resolve) => setTimeout(resolve, 60));
    frameWin.addEventListener('afterprint', cleanup, { once: true });
    frameWin.focus();
    frameWin.print();
    window.setTimeout(cleanup, 1800);
  } catch (err) {
    cleanup();
    throw err;
  }
}
