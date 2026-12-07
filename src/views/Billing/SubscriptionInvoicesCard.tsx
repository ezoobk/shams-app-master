import React, { useState } from 'react';
import { FileCheck2, Printer, CheckCircle2 } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { BillingViewModeToggle } from './BillingViewModeToggle';
import { SubscriptionInvoicesCardsGrid } from './SubscriptionInvoicesCardsGrid';
import { SubscriptionInvoicePrintModal } from './SubscriptionInvoicePrintModal';

interface SubscriptionInvoicesCardProps {
  invoices: SubscriptionInvoiceView[];
  loading: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'شهري',
  quarterly: 'ربع سنوي',
  semiannual: 'نصف سنوي',
  yearly: 'سنوي',
};

const METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'تحويل مصرفي',
  voucher: 'قسيمة تفعيل',
  tadawul: 'تداول',
  sadad: 'سداد',
  edfa3ly: 'إدفع لي',
};

function formatDateAr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ar-LY');
}

export const SubscriptionInvoicesCard: React.FC<SubscriptionInvoicesCardProps> = ({
  invoices,
  loading,
  viewMode,
  onViewModeChange,
}) => {
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceView | null>(null);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-800">فواتير الاشتراك الرسمية</h3>
            <p className="text-xs text-slate-500">سجل الفواتير الصادرة تلقائياً بالدينار الليبي عند كل تفعيل أو تجديد</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-bold bg-blue-50 text-blue-700 px-3 py-1 rounded-full tabular-nums">
            {invoices.length} فواتير
          </span>
          <BillingViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-sm text-slate-500">جارٍ تحميل الفواتير...</div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          لا توجد فواتير اشتراك مصدرة حتى الآن. تصدر الفاتورة الرسمية تلقائياً فور اعتماد الإيصال أو تفعيل القسيمة.
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                <th className="py-2.5 px-3">رقم الفاتورة</th>
                <th className="py-2.5 px-3">تاريخ الإصدار</th>
                <th className="py-2.5 px-3">الباقة / الدورة</th>
                <th className="py-2.5 px-3">الفترة المغطاة</th>
                <th className="py-2.5 px-3">طريقة السداد</th>
                <th className="py-2.5 px-3">الإجمالي</th>
                <th className="py-2.5 px-3">الحالة</th>
                <th className="py-2.5 px-3">معاينة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-3 font-mono font-black text-blue-700 whitespace-nowrap">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                    {formatDateAr(inv.issuedAt)}
                  </td>
                  <td className="py-3 px-3 text-slate-800">
                    <span className="font-bold">{inv.planNameArSnapshot}</span>{' '}
                    <span className="text-xs text-slate-500">({CYCLE_LABELS[inv.billingCycle] || inv.billingCycle})</span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                    {formatDateAr(inv.periodStart)} — {formatDateAr(inv.periodEnd)}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700">
                    <div className="font-bold">{METHOD_LABELS[inv.paymentMethod] || inv.paymentMethod}</div>
                    {inv.paymentReferenceSnapshot && (
                      <div className="text-[11px] text-slate-500 font-mono">{inv.paymentReferenceSnapshot}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 font-black font-mono tabular-nums text-slate-900 whitespace-nowrap">
                    {inv.totalAmount.toFixed(3)} {inv.currency}
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      مدفوعة
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => setSelectedInvoice(inv)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      عرض / طباعة
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <SubscriptionInvoicesCardsGrid
          invoices={invoices}
          cycleLabels={CYCLE_LABELS}
          methodLabels={METHOD_LABELS}
          formatDateAr={formatDateAr}
          onSelectInvoice={setSelectedInvoice}
        />
      )}

      <SubscriptionInvoicePrintModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
    </div>
  );
};
