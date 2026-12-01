import React from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';

interface SubscriptionInvoicesCardsGridProps {
  invoices: SubscriptionInvoiceView[];
  cycleLabels: Record<string, string>;
  methodLabels: Record<string, string>;
  formatDateAr: (iso: string | null | undefined) => string;
  onSelectInvoice: (inv: SubscriptionInvoiceView) => void;
}

/** Mobile-first cards view preserving invoice number, dates, plan, payment method, amount, and print action. */
export const SubscriptionInvoicesCardsGrid: React.FC<SubscriptionInvoicesCardsGridProps> = ({
  invoices,
  cycleLabels,
  methodLabels,
  formatDateAr,
  onSelectInvoice,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
    {invoices.map((inv) => (
      <div
        key={inv.id}
        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between space-y-3"
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono font-black text-blue-700 text-sm break-all">{inv.invoiceNumber}</div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                الإصدار: {formatDateAr(inv.issuedAt)}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              مدفوعة
            </span>
          </div>

          <div className="rounded-xl bg-white p-2.5 border border-slate-200/70 text-xs space-y-1">
            <div className="font-bold text-slate-800">
              {inv.planNameArSnapshot}{' '}
              <span className="text-slate-500 font-normal">({cycleLabels[inv.billingCycle] || inv.billingCycle})</span>
            </div>
            <div className="text-slate-600 font-mono tabular-nums">
              الفترة: {formatDateAr(inv.periodStart)} — {formatDateAr(inv.periodEnd)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-white p-2 border border-slate-100">
              <div className="text-[10px] text-slate-500">طريقة السداد</div>
              <div className="font-bold text-slate-700 mt-0.5">
                {methodLabels[inv.paymentMethod] || inv.paymentMethod}
              </div>
              {inv.paymentReferenceSnapshot && (
                <div className="text-[10px] text-slate-500 font-mono break-all mt-0.5">
                  {inv.paymentReferenceSnapshot}
                </div>
              )}
            </div>
            <div className="rounded-lg bg-white p-2 border border-slate-100">
              <div className="text-[10px] text-slate-500">الإجمالي</div>
              <div className="font-black font-mono tabular-nums text-slate-900 mt-0.5">
                {inv.totalAmount.toFixed(3)} {inv.currency}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectInvoice(inv)}
          className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>عرض / طباعة</span>
        </button>
      </div>
    ))}
  </div>
);
