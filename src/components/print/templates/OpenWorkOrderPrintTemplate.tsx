import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency } from '../../../utils/formatters';
import type { AppSettings } from '../../../types/index';
import {
  OPEN_ORDER_LINE_KIND_LABELS,
  type CustomerFacingLine,
  type OpenOrderPresentation,
  type OpenOrderTotals,
} from '../../../config/openWorkOrder';
import { PAYMENT_METHOD_LABELS_AR, type PaymentMethod } from '../../../config/payments';

export interface OpenWorkOrderPrintData {
  id: string;
  title: string;
  customerName: string;
  site: string;
  startDate: string | null;
  deliveryDate: string | null;
  notes: string;
  status: 'open' | 'closed';
  invoiceId: string | null;
  presentation: OpenOrderPresentation;
  /** Already in the chosen presentation, without the lines left out (openOrderPrintContent). */
  lines: CustomerFacingLine[];
  /** Some lines were left out: only the printed lines' total is shown, never the order's value or receipts. */
  partial: boolean;
  printedTotal: number;
  totals: OpenOrderTotals;
  payments: Array<{ id: string; date: string; amount: number; method: PaymentMethod }>;
}

export interface OpenWorkOrderPrintTemplateProps {
  data: OpenWorkOrderPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('ar-LY') : '—');

/** Customer copy of an open work order: the lines and presentation chosen at print time, totals and receipts. */
export const OpenWorkOrderPrintTemplate: React.FC<OpenWorkOrderPrintTemplateProps> = ({ data, appSettings, excludedPages }) => {
  const priced = data.presentation !== 'quantities';
  const showMarkupRow = data.presentation === 'cost_plus_markup' && data.totals.markup > 0;
  return (
    <PrintPageWrapper id="open-work-order" title="أمر عمل" isExcluded={excludedPages.includes('open-work-order')}>
      <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="compact" />

      <div className="text-center mb-5">
        <h1 className="text-2xl font-black text-slate-900 mb-1 underline">أمر عمل</h1>
        <div className="text-slate-600 text-sm font-mono">{data.id}</div>
        {data.status === 'closed' && data.invoiceId && (
          <div className="text-slate-600 text-sm mt-1">مغلق — الفاتورة النهائية {data.invoiceId}</div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-3 mb-5 bg-slate-50 p-4 rounded-xl border border-slate-300 text-sm">
        <div>
          <div className="text-xs text-slate-500 font-bold mb-0.5">العميل:</div>
          <div className="font-bold text-slate-800 text-base">{data.customerName}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 font-bold mb-0.5">العمل:</div>
          <div className="font-bold text-slate-800">{data.title}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 font-bold mb-0.5">الموقع:</div>
          <div className="text-slate-800">{data.site || '—'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 font-bold mb-0.5">البدء / التسليم:</div>
          <div className="text-slate-800">
            {fmtDate(data.startDate)} — {fmtDate(data.deliveryDate)}
          </div>
        </div>
      </div>

      <table className="w-full text-right border-collapse mb-5 text-sm">
        <thead>
          <tr className="bg-slate-200 border-y border-slate-800">
            <th className="p-2 border-l border-slate-400 text-center w-8">#</th>
            <th className="p-2 border-l border-slate-400 text-center w-24">التاريخ</th>
            <th className="p-2 border-l border-slate-400">البيان</th>
            <th className="p-2 border-l border-slate-400 text-center w-16">النوع</th>
            <th className="p-2 border-l border-slate-400 text-center w-16">الكمية</th>
            <th className="p-2 border-l border-slate-400 text-center w-16">الوحدة</th>
            {priced && (
              <>
                <th className="p-2 border-l border-slate-400 text-center w-24">السعر</th>
                <th className="p-2 text-center w-24">الإجمالي</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {data.lines.map((line, i) => (
            <tr key={i} className={`border-b border-slate-300 ${line.isMarkup ? 'bg-slate-50 font-bold' : ''}`}>
              <td className="p-2 border-l border-slate-300 text-center">{line.isMarkup ? '' : i + 1}</td>
              <td className="p-2 border-l border-slate-300 text-center">{line.isMarkup ? '' : fmtDate(line.date)}</td>
              <td className="p-2 border-l border-slate-300 whitespace-pre-line">{line.desc}</td>
              <td className="p-2 border-l border-slate-300 text-center">{line.kind ? OPEN_ORDER_LINE_KIND_LABELS[line.kind] : ''}</td>
              <td className="p-2 border-l border-slate-300 text-center font-mono">{line.isMarkup ? '' : line.qty}</td>
              <td className="p-2 border-l border-slate-300 text-center">{line.unit}</td>
              {priced && (
                <>
                  <td className="p-2 border-l border-slate-300 text-center font-mono dir-ltr">{line.isMarkup ? '' : formatCurrency(line.unitPrice)}</td>
                  <td className="p-2 text-center font-mono dir-ltr">{formatCurrency(line.total)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap justify-between gap-4 items-start">
        <div className="flex-1 min-w-[240px]">
          {priced && !data.partial && data.payments.length > 0 && (
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-500">
                  <th className="p-1.5 text-right">الدفعات المستلمة</th>
                  <th className="p-1.5 text-center">التاريخ</th>
                  <th className="p-1.5 text-center">الطريقة</th>
                  <th className="p-1.5 text-center">المبلغ</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.map((p, i) => (
                  <tr key={p.id} className="border-b border-slate-200">
                    <td className="p-1.5">{i === 0 ? 'عربون' : `دفعة ${i + 1}`} <span className="font-mono">{p.id}</span></td>
                    <td className="p-1.5 text-center">{fmtDate(p.date)}</td>
                    <td className="p-1.5 text-center">{PAYMENT_METHOD_LABELS_AR[p.method]}</td>
                    <td className="p-1.5 text-center font-mono dir-ltr">{formatCurrency(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data.notes && <p className="text-xs text-slate-600 mt-3 whitespace-pre-line">ملاحظات: {data.notes}</p>}
        </div>
        {priced && (
          <div className="w-72 bg-slate-100 p-4 border border-slate-300 rounded-lg space-y-1.5 text-sm">
            {!data.partial && showMarkupRow && (
              <>
                <div className="flex justify-between">
                  <span>إجمالي المصروف</span>
                  <span className="font-mono dir-ltr">{formatCurrency(data.totals.spent)}</span>
                </div>
                <div className="flex justify-between">
                  <span>نسبة الزيادة والمكسب ({data.totals.markupPercent}%)</span>
                  <span className="font-mono dir-ltr">{formatCurrency(data.totals.markup)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between font-black text-base border-t border-slate-300 pt-1.5">
              <span>{data.partial ? 'إجمالي البنود المطبوعة' : 'الإجمالي المستحق'}</span>
              <span className="font-mono dir-ltr">{formatCurrency(data.partial ? data.printedTotal : data.totals.due)}</span>
            </div>
            {!data.partial && (
              <>
                <div className="flex justify-between">
                  <span>المدفوع</span>
                  <span className="font-mono dir-ltr">{formatCurrency(data.totals.paid)}</span>
                </div>
                <div className="flex justify-between font-bold text-indigo-700">
                  <span>المتبقي</span>
                  <span className="font-mono dir-ltr">{formatCurrency(data.totals.remaining)}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </PrintPageWrapper>
  );
};
