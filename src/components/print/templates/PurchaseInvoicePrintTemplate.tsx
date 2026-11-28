import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency } from '../../../utils/formatters';
import { isImageAttachment, resolveAttachmentSource } from '../../../api/storageApi';
import type { AppSettings, AttachmentItem } from '../../../types/index';

export interface PurchaseInvoiceItem {
  itemName: string;
  qty: number | string;
  unit?: string;
  unitPrice: number;
  totalPrice: number;
}

export interface PurchaseInvoicePrintData {
  id: string;
  date: string;
  supplierName: string;
  invoiceNumber?: string;
  items?: PurchaseInvoiceItem[];
  total: number;
  discount: number;
  netTotal: number;
  notes?: string;
  attachments?: AttachmentItem[];
}

export interface PurchaseInvoicePrintTemplateProps {
  data: PurchaseInvoicePrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

export const PurchaseInvoicePrintTemplate: React.FC<PurchaseInvoicePrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
}) => {
  return (
    <>
      <PrintPageWrapper
        id="main-purchase-invoice"
        title="فاتورة مشتريات"
        isExcluded={excludedPages.includes('main-purchase-invoice')}
      >
        <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="compact" />

        <div className="text-center mb-6">
          <h1 className="text-2xl font-black text-slate-900 mb-1 underline">فاتورة مشتريات</h1>
          <div className="text-slate-600 text-sm">التاريخ: {new Date(data.date).toLocaleDateString('ar-LY')} | المرجع: <span className="font-mono">{data.id}</span></div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-300">
          <div>
            <div className="text-xs text-slate-500 font-bold mb-1">المورد:</div>
            <div className="font-bold text-slate-800 text-lg">{data.supplierName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500 font-bold mb-1">رقم فاتورة المورد:</div>
            <div className="font-bold text-slate-800 font-mono text-base">{data.invoiceNumber || '-'}</div>
          </div>
        </div>

        <table className="w-full text-right border-collapse mb-6">
          <thead>
            <tr className="bg-slate-200 border-y border-slate-800">
              <th className="p-3 border-l border-slate-400 text-center w-12">#</th>
              <th className="p-3 border-l border-slate-400">الصنف / المادة</th>
              <th className="p-3 border-l border-slate-400 text-center w-28">الكمية</th>
              <th className="p-3 border-l border-slate-400 text-center w-32">سعر الوحدة</th>
              <th className="p-3 text-center w-36">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {data.items?.map((item, i) => (
              <tr key={i} className="border-b border-slate-300">
                <td className="p-3 border-l border-slate-300 text-center">{i + 1}</td>
                <td className="p-3 border-l border-slate-300 font-bold">{item.itemName}</td>
                <td className="p-3 border-l border-slate-300 text-center font-bold">{item.qty} {item.unit}</td>
                <td className="p-3 border-l border-slate-300 text-center font-mono dir-ltr">{formatCurrency(item.unitPrice)}</td>
                <td className="p-3 text-center font-mono font-bold dir-ltr">{formatCurrency(item.totalPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-72 bg-slate-100 p-4 border border-slate-300 rounded-lg space-y-2">
            <div className="flex justify-between items-center text-sm">
              <span className="font-bold text-slate-600">المجموع:</span>
              <span className="font-bold font-mono dir-ltr">{formatCurrency(data.total)}</span>
            </div>
            {data.discount > 0 && (
              <div className="flex justify-between items-center text-sm text-red-600">
                <span className="font-bold">الخصم:</span>
                <span className="font-bold font-mono dir-ltr">-{formatCurrency(data.discount)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-300 flex justify-between items-center text-base">
              <span className="font-black text-slate-800">الصافي:</span>
              <span className="font-black font-mono text-indigo-700 dir-ltr">{formatCurrency(data.netTotal)}</span>
            </div>
          </div>
        </div>

        {data.notes && (
          <div className="mt-6 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm">
            <div className="font-bold text-slate-700 mb-1">ملاحظات:</div>
            <div className="text-slate-600 whitespace-pre-wrap">{data.notes}</div>
          </div>
        )}
      </PrintPageWrapper>

      {data.attachments && data.attachments.filter((att) => isImageAttachment(att) && Boolean(resolveAttachmentSource(att))).map((att, attIdx) => (
        <PrintPageWrapper
          key={`pur-att-${attIdx}`}
          id={`pur-att-${attIdx}`}
          title="مرفق فاتورة مشتريات"
          isExcluded={excludedPages.includes(`pur-att-${attIdx}`)}
          className="print:break-before-page w-full h-[95vh] print:h-[95vh] flex flex-col items-center justify-center p-8"
        >
          <h2 className="text-2xl font-bold mb-6 text-center text-slate-800 w-full border-b pb-4">مرفق فاتورة مشتريات: {data.supplierName} ({data.invoiceNumber || data.id})</h2>
          <img src={resolveAttachmentSource(att)} crossOrigin="anonymous" alt={att.name} className="max-w-full max-h-full object-contain" style={{ maxHeight: '85vh' }} />
        </PrintPageWrapper>
      ))}
    </>
  );
};
