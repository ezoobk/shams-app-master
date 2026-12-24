import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { DIRECTION_LABELS_AR, PAYMENT_METHOD_LABELS_AR } from '../../../config/payments';
import type { AppSettings } from '../../../types/index';
import type { PaymentReceiptView, PaymentView } from '../../../api/paymentsApi';

/** A bare payment prints as before; the receipt view adds invoice and account balances. */
export interface PaymentVoucherPrintData extends Partial<Omit<PaymentReceiptView, 'payment'>> {
  payment: PaymentView;
}

export interface PaymentVoucherPrintTemplateProps {
  data: PaymentVoucherPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

const money = (n: number) => <span className="font-bold font-mono dir-ltr inline-block">{formatCurrency(n)}</span>;

/**
 * Receipt voucher (سند قبض) or payment voucher (سند صرف). When the voucher settles an invoice it shows the
 * invoice total, what was paid before, this payment and what remains, so the customer keeps proof of each
 * instalment.
 */
export const PaymentVoucherPrintTemplate: React.FC<PaymentVoucherPrintTemplateProps> = ({ data, appSettings, excludedPages }) => {
  const p = data.payment;
  const direction = p.direction ?? (p.partyType === 'supplier' ? 'out' : 'in');
  const isReceipt = direction === 'in';
  const title = DIRECTION_LABELS_AR[direction];
  const doc = data.document ?? null;
  const docRef = p.invoiceId || p.purchaseInvoiceId;
  const docLabel = p.purchaseInvoiceId ? 'فاتورة مشتريات' : 'فاتورة';
  const company = (appSettings.companyNameAr || '').split('\n')[0].trim();
  const spread = data.allocations ?? [];
  const unallocated = data.unallocated ?? 0;
  const spreadLabel = spread[0]?.kind === 'purchase_invoice' ? 'فاتورة مشتريات' : 'فاتورة';
  const purpose = docRef
    ? `سداد ${doc && doc.remainingAfter > 0 ? 'جزء من ' : ''}${docLabel} رقم ${doc?.externalNumber || docRef}`
    : spread.length > 0
      ? `سداد ${spread.length === 1 ? spreadLabel : `${spread.length} فواتير`} (الأقدم أولاً)${
          unallocated > 0 ? ` والباقي ${formatCurrency(unallocated)} رصيد على الحساب` : ''
        }`
      : p.category
      ? p.category
      : p.partyType === 'other'
        ? '—'
        : 'دفعة على الحساب';

  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: isReceipt ? 'استلمنا من السيد/السادة:' : 'صُرف إلى السيد/السادة:',
      value: (
        <span>
          <span className="font-bold">{p.partyName}</span>
          {data.partyPhone && <span className="font-mono text-slate-600 ms-3 dir-ltr inline-block">{data.partyPhone}</span>}
        </span>
      ),
    },
    {
      label: 'مبلغاً وقدره:',
      value: (
        <span>
          <span className="font-black text-lg font-mono dir-ltr inline-block">{formatCurrency(p.amount)}</span>
          <span className="block text-sm text-slate-700 mt-0.5">({numberToArabicWords(p.amount)})</span>
        </span>
      ),
    },
    { label: 'طريقة الدفع:', value: PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method },
  ];
  if (p.reference) rows.push({ label: 'المرجع / رقم الصك:', value: <span className="font-mono">{p.reference}</span> });
  rows.push({ label: 'وذلك عن:', value: purpose });
  if (p.category && docRef) rows.push({ label: 'البند:', value: p.category });
  if (p.notes) rows.push({ label: 'ملاحظات:', value: p.notes });

  return (
    <PrintPageWrapper id="payment-voucher" title={title} isExcluded={excludedPages.includes('payment-voucher')}>
      <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="compact" />
      <div className="flex justify-between items-end mb-5 border-b-2 border-slate-800 pb-3">
        <div className="text-sm text-slate-700">
          الرقم: <span className="font-mono font-bold">{p.id}</span>
        </div>
        <h1 className="text-2xl font-black text-slate-900 underline">{title}</h1>
        <div className="text-sm text-slate-700">التاريخ: {new Date(p.date).toLocaleDateString('ar-LY')}</div>
      </div>

      <div className="border border-slate-400 rounded-xl divide-y divide-slate-300 mb-5">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-4 p-3 text-base">
            <div className="w-48 shrink-0 font-bold text-slate-600">{row.label}</div>
            <div className="flex-1 text-slate-900 whitespace-pre-line">{row.value}</div>
          </div>
        ))}
      </div>

      {doc && (
        <table className="w-full text-center border-collapse mb-5 text-sm">
          <thead>
            <tr className="bg-slate-200 border-y border-slate-800">
              <th className="p-2 border-l border-slate-400">{docLabel}</th>
              <th className="p-2 border-l border-slate-400">قيمة الفاتورة</th>
              <th className="p-2 border-l border-slate-400">المدفوع سابقاً</th>
              <th className="p-2 border-l border-slate-400">قيمة هذه الدفعة</th>
              <th className="p-2">المتبقي بعد الدفعة</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-400">
              <td className="p-2 border-l border-slate-300 font-mono text-xs break-all">
                {doc.externalNumber || doc.id}
                <div className="text-[11px] text-slate-500">{new Date(doc.date).toLocaleDateString('ar-LY')}</div>
              </td>
              <td className="p-2 border-l border-slate-300">{money(doc.netTotal)}</td>
              <td className="p-2 border-l border-slate-300">{money(doc.paidBefore)}</td>
              <td className="p-2 border-l border-slate-300 bg-emerald-50">{money(p.amount)}</td>
              <td className="p-2 bg-red-50">
                {money(doc.remainingAfter)}
                {doc.remainingAfter <= 0 && <div className="text-[11px] font-bold text-emerald-700">مسددة بالكامل</div>}
              </td>
            </tr>
          </tbody>
        </table>
      )}

      {spread.length > 0 && (
        <table className="w-full text-center border-collapse mb-5 text-sm">
          <thead>
            <tr className="bg-slate-200 border-y border-slate-800">
              <th className="p-2 border-l border-slate-400">{spreadLabel}</th>
              <th className="p-2 border-l border-slate-400">قيمة الفاتورة</th>
              <th className="p-2 border-l border-slate-400">المدفوع سابقاً</th>
              <th className="p-2 border-l border-slate-400">المخصص من هذه الدفعة</th>
              <th className="p-2">المتبقي بعد الدفعة</th>
            </tr>
          </thead>
          <tbody>
            {spread.map((a) => (
              <tr key={a.id} className="border-b border-slate-400">
                <td className="p-2 border-l border-slate-300 font-mono text-xs break-all">
                  {a.externalNumber || a.id}
                  {a.date && <div className="text-[11px] text-slate-500">{new Date(a.date).toLocaleDateString('ar-LY')}</div>}
                </td>
                <td className="p-2 border-l border-slate-300">{money(a.netTotal)}</td>
                <td className="p-2 border-l border-slate-300">{money(a.paidBefore)}</td>
                <td className="p-2 border-l border-slate-300 bg-emerald-50">{money(a.amount)}</td>
                <td className="p-2 bg-red-50">
                  {money(a.remainingAfter)}
                  {a.remainingAfter <= 0 && <div className="text-[11px] font-bold text-emerald-700">مسددة بالكامل</div>}
                </td>
              </tr>
            ))}
            {unallocated > 0 && (
              <tr className="border-b border-slate-400 bg-indigo-50">
                <td className="p-2 border-l border-slate-300 font-bold" colSpan={3}>
                  {isReceipt ? 'رصيد دائن محفوظ على الحساب' : 'دفعة مقدمة محفوظة للمورد'}
                </td>
                <td className="p-2 border-l border-slate-300 font-bold">{money(unallocated)}</td>
                <td className="p-2">—</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      {data.accountBalance !== undefined && data.accountBalance !== null && (
        <div className="flex justify-end mb-5">
          <div className="bg-slate-100 border border-slate-300 rounded-lg px-4 py-2 text-sm">
            <span className="font-bold text-slate-700">
              {p.partyType === 'account'
                ? 'رصيد الحساب حتى تاريخه: '
                : isReceipt
                  ? 'إجمالي المستحق على الحساب حتى تاريخه: '
                  : 'إجمالي المستحق للمورد حتى تاريخه: '}
            </span>
            {money(data.accountBalance)}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-8 text-center text-sm font-bold text-slate-700 mt-12">
        <div>
          <div className="mb-1">{isReceipt ? 'المستلم' : 'المسلِّم (أمين الخزينة)'}</div>
          <div className="text-xs font-normal text-slate-500 mb-10">
            {p.createdBy || ''}
            {company ? ` — ${company}` : ''}
          </div>
          <div className="border-t border-slate-500 mx-8 pt-1 text-xs font-normal text-slate-500">التوقيع</div>
        </div>
        <div>
          <div className="mb-1">{isReceipt ? 'المسلِّم (الدافع)' : 'المستلم'}</div>
          <div className="text-xs font-normal text-slate-500 mb-10">{p.partyName}</div>
          <div className="border-t border-slate-500 mx-8 pt-1 text-xs font-normal text-slate-500">التوقيع</div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
