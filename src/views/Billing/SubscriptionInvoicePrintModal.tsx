import React, { useEffect } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';

interface SubscriptionInvoicePrintModalProps {
  invoice: SubscriptionInvoiceView | null;
  onClose: () => void;
}

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'شهري (30 يوماً)',
  quarterly: 'ربع سنوي (90 يوماً)',
  semiannual: 'نصف سنوي (180 يوماً)',
  yearly: 'سنوي (365 يوماً)',
};

const METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'تحويل مصرفي',
  voucher: 'قسيمة تفعيل فورية',
  tadawul: 'تداول',
  sadad: 'سداد',
  edfa3ly: 'إدفع لي',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatArDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ar-LY');
}

function formatMoney(amount: number, currency: string): string {
  return `${Number(amount || 0).toFixed(3)} ${currency || 'د.ل'}`;
}

function buildInvoicePrintHtml(inv: SubscriptionInvoiceView): string {
  const methodLabel = METHOD_LABELS[inv.paymentMethod] || inv.paymentMethod;
  const cycleLabel = CYCLE_LABELS[inv.billingCycle] || inv.billingCycle;

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>فاتورة اشتراك ${escapeHtml(inv.invoiceNumber)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e293b; padding-bottom: 16px; margin-bottom: 20px; }
    .brand h1 { margin: 0; font-size: 20px; color: #0f172a; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    .meta { text-align: left; font-size: 12px; }
    .meta .inv-num { font-size: 16px; font-weight: 800; font-family: monospace; color: #1d4ed8; }
    .badge { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 999px; background: #dcfce7; color: #166534; font-weight: 700; font-size: 11px; }
    .box-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; font-size: 12px; line-height: 1.7; background: #f8fafc; }
    .box-title { font-weight: 800; color: #334155; margin-bottom: 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
    th { background: #0f172a; color: #fff; padding: 10px 12px; text-align: right; }
    td { border-bottom: 1px solid #e2e8f0; padding: 12px; }
    .totals { width: 300px; margin-right: auto; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 13px; }
    .total-row { display: flex; justify-content: space-between; padding: 4px 0; }
    .total-final { border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; font-weight: 900; font-size: 15px; color: #1d4ed8; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>${escapeHtml(PLATFORM_NAME_AR)}</h1>
      <p>إدارة الاشتراكات والفوترة الإلكترونية — ليبيا</p>
    </div>
    <div class="meta">
      <div class="inv-num">${escapeHtml(inv.invoiceNumber)}</div>
      <div>تاريخ الإصدار: ${escapeHtml(formatArDate(inv.issuedAt))}</div>
      <div class="badge">مدفوعة رسمياً (PAID)</div>
    </div>
  </div>
  <div class="box-grid">
    <div class="box">
      <div class="box-title">بيانات الشركة المستفيدة</div>
      <div><strong>اسم الشركة:</strong> ${escapeHtml(inv.tenantNameSnapshot || '—')}</div>
      <div><strong>المعرّف:</strong> <span dir="ltr">${escapeHtml(inv.tenantSlugSnapshot || '—')}</span></div>
    </div>
    <div class="box">
      <div class="box-title">تفاصيل السداد</div>
      <div><strong>طريقة الدفع:</strong> ${escapeHtml(methodLabel)}</div>
      <div><strong>مرجع السداد:</strong> ${escapeHtml(inv.paymentReferenceSnapshot || '—')}</div>
      <div><strong>تاريخ السداد:</strong> ${escapeHtml(formatArDate(inv.paidAt))}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>الباقة والوصف</th>
        <th>دورة الفوترة</th>
        <th>فترة الاشتراك المغطاة</th>
        <th>الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>${escapeHtml(inv.planNameArSnapshot)}</strong> (${escapeHtml(inv.planCode.toUpperCase())})</td>
        <td>${escapeHtml(cycleLabel)}</td>
        <td>من ${escapeHtml(formatArDate(inv.periodStart))} إلى ${escapeHtml(formatArDate(inv.periodEnd))}</td>
        <td><strong>${escapeHtml(formatMoney(inv.totalAmount, inv.currency))}</strong></td>
      </tr>
    </tbody>
  </table>
  <div class="totals">
    <div class="total-row"><span>المجموع الفرعي:</span><span>${escapeHtml(formatMoney(inv.subtotal, inv.currency))}</span></div>
    <div class="total-row"><span>الخصم:</span><span>${escapeHtml(formatMoney(inv.discountAmount, inv.currency))}</span></div>
    <div class="total-row total-final"><span>الإجمالي المدفوع:</span><span>${escapeHtml(formatMoney(inv.totalAmount, inv.currency))}</span></div>
  </div>
  <div class="footer">صدرت هذه الفاتورة إلكترونياً من ${escapeHtml(PLATFORM_NAME_AR)} وتُعد مستنداً رسمياً لتفعيل الاشتراك.</div>
</body>
</html>`;
}

export const SubscriptionInvoicePrintModal: React.FC<SubscriptionInvoicePrintModalProps> = ({
  invoice,
  onClose,
}) => {
  useEffect(() => {
    if (!invoice) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoice, onClose]);

  if (!invoice) return null;

  const handlePrint = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(buildInvoicePrintHtml(invoice));
    doc.close();

    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    iframe.contentWindow.onafterprint = cleanup;
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(cleanup, 3000);
    }, 150);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4" dir="rtl">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            <div className="text-xs text-slate-300">فاتورة اشتراك رسمية</div>
            <div className="text-base font-black font-mono tabular-nums">{invoice.invoiceNumber}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              طباعة / حفظ PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-5 text-sm overflow-y-auto flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="text-lg font-black text-slate-900">{PLATFORM_NAME_AR}</div>
              <div className="text-xs text-slate-500 mt-0.5">تاريخ الإصدار: {formatArDate(invoice.issuedAt)}</div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              مدفوعة ({invoice.status === 'paid' ? 'PAID' : invoice.status})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-xs">
              <div className="font-black text-slate-700 mb-1">الشركة المستفيدة</div>
              <div>الاسم: <span className="font-bold text-slate-900">{invoice.tenantNameSnapshot || '—'}</span></div>
              <div>المعرّف: <span className="font-mono text-slate-700">{invoice.tenantSlugSnapshot || '—'}</span></div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-xs">
              <div className="font-black text-slate-700 mb-1">تفاصيل السداد</div>
              <div>الطريقة: <span className="font-bold text-slate-900">{METHOD_LABELS[invoice.paymentMethod] || invoice.paymentMethod}</span></div>
              <div>المرجع: <span className="font-bold text-slate-800">{invoice.paymentReferenceSnapshot || '—'}</span></div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 text-xs font-black text-slate-700 flex justify-between">
              <span>تفاصيل الباقة والفترة</span>
              <span>الإجمالي</span>
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-black text-slate-900">{invoice.planNameArSnapshot}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  الدورة: {CYCLE_LABELS[invoice.billingCycle] || invoice.billingCycle} • من {formatArDate(invoice.periodStart)} إلى {formatArDate(invoice.periodEnd)}
                </div>
              </div>
              <div className="text-lg font-black text-blue-700">{formatMoney(invoice.totalAmount, invoice.currency)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
