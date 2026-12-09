import React from 'react';
import { Printer, CheckCircle2 } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';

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
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex flex-col">
          <span className="text-xs font-normal text-ink-muted">فاتورة اشتراك رسمية</span>
          <span className="font-mono tabular-nums" dir="ltr">
            {invoice.invoiceNumber}
          </span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          <Button icon={Printer} onClick={handlePrint}>
            طباعة / حفظ PDF
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <div className="text-lg font-bold text-ink">{PLATFORM_NAME_AR}</div>
            <div className="text-xs text-ink-muted mt-0.5">
              تاريخ الإصدار: <span className="whitespace-nowrap">{formatArDate(invoice.issuedAt)}</span>
            </div>
          </div>
          <Badge tone="success">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            مدفوعة ({invoice.status === 'paid' ? 'PAID' : invoice.status})
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-control bg-surface-muted p-3.5 space-y-1 text-xs text-ink-muted">
            <div className="font-bold text-ink mb-1">الشركة المستفيدة</div>
            <div>
              الاسم: <span className="font-semibold text-ink">{invoice.tenantNameSnapshot || '—'}</span>
            </div>
            <div>
              المعرّف:{' '}
              <span className="font-mono text-ink" dir="ltr">
                {invoice.tenantSlugSnapshot || '—'}
              </span>
            </div>
          </div>
          <div className="rounded-control bg-surface-muted p-3.5 space-y-1 text-xs text-ink-muted">
            <div className="font-bold text-ink mb-1">تفاصيل السداد</div>
            <div>
              الطريقة:{' '}
              <span className="font-semibold text-ink">
                {METHOD_LABELS[invoice.paymentMethod] || invoice.paymentMethod}
              </span>
            </div>
            <div>
              المرجع: <span className="font-semibold text-ink">{invoice.paymentReferenceSnapshot || '—'}</span>
            </div>
          </div>
        </div>

        <div className="rounded-control border border-border-subtle overflow-hidden">
          <div className="bg-surface-muted px-4 py-2.5 text-xs font-semibold text-ink-muted flex justify-between">
            <span>تفاصيل الباقة والفترة</span>
            <span>الإجمالي</span>
          </div>
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-ink">{invoice.planNameArSnapshot}</div>
              <div className="text-xs text-ink-muted mt-0.5">
                الدورة: {CYCLE_LABELS[invoice.billingCycle] || invoice.billingCycle} • من{' '}
                <span className="whitespace-nowrap">{formatArDate(invoice.periodStart)}</span> إلى{' '}
                <span className="whitespace-nowrap">{formatArDate(invoice.periodEnd)}</span>
              </div>
            </div>
            <div className="text-lg font-bold text-ink whitespace-nowrap">
              {formatMoney(invoice.totalAmount, invoice.currency)}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
