import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency } from '../../../utils/formatters';
import { PAYMENT_METHOD_LABELS_AR } from '../../../config/payments';
import type { AppSettings } from '../../../types/index';
import type { PaymentView } from '../../../api/paymentsApi';

export interface PaymentVoucherPrintData {
  payment: PaymentView;
}

export interface PaymentVoucherPrintTemplateProps {
  data: PaymentVoucherPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

/** Receipt voucher (سند قبض) for customer payments, payment voucher (سند صرف) for supplier payments. */
export const PaymentVoucherPrintTemplate: React.FC<PaymentVoucherPrintTemplateProps> = ({ data, appSettings, excludedPages }) => {
  const p = data.payment;
  const isReceipt = p.partyType === 'customer';
  const title = isReceipt ? 'سند قبض' : 'سند صرف';
  const docRef = p.invoiceId || p.purchaseInvoiceId;
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: isReceipt ? 'استلمنا من السيد/السادة:' : 'صُرف إلى السيد/السادة:', value: <span className="font-bold">{p.partyName}</span> },
    { label: 'مبلغاً وقدره:', value: <span className="font-black font-mono dir-ltr">{formatCurrency(p.amount)}</span> },
    { label: 'طريقة الدفع:', value: PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method },
  ];
  if (p.reference) rows.push({ label: 'المرجع / رقم الصك:', value: <span className="font-mono">{p.reference}</span> });
  rows.push({ label: 'وذلك عن:', value: docRef ? `سداد ${isReceipt ? 'فاتورة' : 'فاتورة مشتريات'} رقم ${docRef}` : 'دفعة على الحساب' });
  if (p.notes) rows.push({ label: 'ملاحظات:', value: p.notes });
  return (
    <PrintPageWrapper id="payment-voucher" title={title} isExcluded={excludedPages.includes('payment-voucher')}>
      <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="compact" />
      <div className="text-center mb-6">
        <h1 className="text-2xl font-black text-slate-900 mb-1 underline">{title}</h1>
        <div className="text-slate-600 text-sm">
          التاريخ: {new Date(p.date).toLocaleDateString('ar-LY')} | الرقم: <span className="font-mono">{p.id}</span>
        </div>
      </div>
      <div className="border border-slate-400 rounded-xl divide-y divide-slate-300 mb-10">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-4 p-3 text-base">
            <div className="w-48 shrink-0 font-bold text-slate-600">{row.label}</div>
            <div className="flex-1 text-slate-900">{row.value}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-8 text-center text-sm font-bold text-slate-700 mt-16">
        <div>
          <div className="mb-12">{isReceipt ? 'المستلم' : 'المحاسب'}</div>
          <div className="border-t border-slate-500 mx-8" />
        </div>
        <div>
          <div className="mb-12">{isReceipt ? 'الدافع' : 'المستلم'}</div>
          <div className="border-t border-slate-500 mx-8" />
        </div>
      </div>
    </PrintPageWrapper>
  );
};
