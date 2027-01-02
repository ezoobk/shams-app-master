import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import { batchHasList, batchQtyOf, isBatchLine } from '../../../config/productionBatch';
import type { AppSettings, EstimateMaterial, WorkOrderItem } from '../../../types/index';
import { PrintProductSpecs } from '../PrintProductSpecs';
import { itemSections } from '../../../utils/itemSections';

export interface WorkOrderPrintData {
  id: string;
  date: string;
  customerName?: string;
  notes?: string;
  items: WorkOrderItem[];
}

export interface WorkOrderPrintTemplateProps {
  data: WorkOrderPrintData;
  appSettings: AppSettings;
  worksOf: Array<{ id: string; name: string }>;
  excludedPages: string[];
}

/** One section's materials; a batch shows the quantity of a piece and of the whole batch. */
const MaterialsTable: React.FC<{ title: string; item: WorkOrderItem; rows: EstimateMaterial[] }> = ({ title, item, rows }) => {
  // Rows left empty in the estimate used to print as «لم يحدد / 0».
  const filled = rows.filter((m) => (m.fullName || m.name || '').trim() || Number(m.qty) > 0);
  if (filled.length === 0) return null;
  const batch = isBatchLine(item);
  const cell = 'p-2 border-l border-slate-300';
  const head = 'p-2 border-l border-slate-400';
  return (
    <div className="mb-6">
      <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">{title}</h3>
      <table className="w-full text-right border-collapse border border-slate-400">
        <thead>
          <tr className="bg-slate-100 border-y border-slate-400">
            <th className={`${head} w-12 text-center`}>#</th>
            <th className={`${head} w-1/3`}>البند</th>
            <th className={`${head} w-1/3`}>المادة</th>
            <th className={`${head} text-center w-20`}>الوحدة</th>
            {batch && <th className={`${head} text-center w-24`}>للقطعة</th>}
            <th className="p-2 text-center w-24">{batch ? 'للدفعة' : 'الكمية'}</th>
          </tr>
        </thead>
        <tbody>
          {filled.map((mat, i) => (
            <tr key={i} className="border-b border-slate-300">
              <td className={`${cell} text-center`}>{i + 1}</td>
              <td className={`${cell} font-bold whitespace-pre-line`}>{mat.itemName || '-'}</td>
              <td className={cell}>{mat.fullName || mat.name || '--- لم يحدد ---'}</td>
              <td className={`${cell} text-center`}>{mat.unit || '-'}</td>
              {batch && <td className={`${cell} text-center`}>{mat.qty}</td>}
              <td className="p-2 text-center font-bold">
                {batch ? Math.round((Number(mat.qty) || 0) * batchQtyOf(item) * 1000) / 1000 : mat.qty}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const WorkOrderPrintTemplate: React.FC<WorkOrderPrintTemplateProps> = ({
  data,
  appSettings,
  worksOf,
  excludedPages,
}) => {
  /** A batch of several products starts with a page listing them. */
  const showList = batchHasList(data.items);

  return (
    <>
      {showList && (
        <PrintPageWrapper id="wo-batch-list" title="أصناف الدفعة" isExcluded={excludedPages.includes('wo-batch-list')}>
          <CompanyPrintHeader appSettings={appSettings} mode="compact" />
          <div className="flex justify-between items-end mb-6">
            <h1 className="text-2xl font-black text-slate-900">أمر تصنيع دفعة: <span className="font-mono" dir="ltr">{data.id}</span></h1>
            <div className="text-lg text-slate-700">تاريخ الأمر: <span className="font-semibold text-slate-900">{new Date(data.date).toLocaleDateString('ar-LY')}</span></div>
          </div>
          {(data.customerName || data.notes) && (
            <div className="mb-4 text-lg">
              {data.customerName && <div>العميل: <span className="font-bold">{data.customerName}</span></div>}
              {data.notes && <div className="whitespace-pre-line">{data.notes}</div>}
            </div>
          )}
          <table className="w-full text-right border-collapse border border-slate-400">
            <thead>
              <tr className="bg-slate-200 border-y border-slate-400">
                <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                <th className="p-2 border-l border-slate-400 w-44">الرقم</th>
                <th className="p-2 border-l border-slate-400">الصنف والمواصفات</th>
                <th className="p-2 text-center w-24">الكمية</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, i) => (
                <tr key={item.serialNumber} className="border-b border-slate-300 break-inside-avoid">
                  <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                  <td className="p-2 border-l border-slate-300 font-mono font-bold"><span dir="ltr">{item.serialNumber}</span></td>
                  <td className="p-2 border-l border-slate-300">
                    <div className="font-bold whitespace-pre-line">{item.desc}</div>
                    <PrintProductSpecs item={item} appSettings={appSettings} variant="inline" className="text-sm text-slate-700" />
                  </td>
                  <td className="p-2 text-center font-bold">{batchQtyOf(item)}</td>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className="p-2 border-l border-slate-300" colSpan={3}>الإجمالي</td>
                <td className="p-2 text-center">{data.items.reduce((s, i) => s + batchQtyOf(i), 0)}</td>
              </tr>
            </tbody>
          </table>
        </PrintPageWrapper>
      )}
      {data.items.map((item, idx) => (
        <PrintPageWrapper
          key={item.serialNumber}
          id={`wo-${item.serialNumber}`}
          title={`أمر تصنيع: ${item.desc}`}
          isExcluded={excludedPages.includes(`wo-${item.serialNumber}`)}
          className={idx > 0 || showList ? 'print:break-before-page mt-16' : ''}
        >
          <CompanyPrintHeader appSettings={appSettings} mode="compact" />
          <div className="flex justify-between items-end mb-6">
            <h1 className="text-2xl font-black text-slate-900">أمر تصنيع (Work Order)</h1>
            <div className="text-lg text-slate-700">تاريخ الأمر: <span className="font-semibold text-slate-900">{new Date(data.date).toLocaleDateString('ar-LY')}</span></div>
          </div>
          <div className="bg-slate-100 p-4 border border-slate-300 rounded mb-6 text-lg">
            <div className="grid grid-cols-2 gap-4">
              <div>المنتج / الوصف: <span className="font-bold whitespace-pre-line">{item.desc}</span></div>
              <div>{isBatchLine(item) ? 'رقم الدفعة' : 'الرقم التسلسلي'}: <span className="font-mono font-bold">{item.serialNumber}</span></div>
              <PrintProductSpecs item={item} appSettings={appSettings} />
              <div className="col-span-2">الكمية المطلوبة: <span className="font-bold">{batchQtyOf(item)}</span></div>
              {item.notes && <div className="col-span-2 bg-yellow-100 p-2 rounded text-yellow-900">ملاحظات: <span className="font-bold whitespace-pre-line">{item.notes}</span></div>}
            </div>
          </div>
          <h3 className="text-xl font-bold mb-4">قائمة المواد المطلوبة للتصنيع:</h3>
          {itemSections(item, worksOf).map(w => (
            <MaterialsTable key={w.id} title={w.name} item={item} rows={item.materials.filter(m => m.worksOf === w.id)} />
          ))}
          <MaterialsTable title="أخرى" item={item} rows={item.materials.filter(m => !m.worksOf)} />
        </PrintPageWrapper>
      ))}
      {data.items.map((item) =>
        item.attachments && item.attachments.filter((att) => isImageAttachment(att)).map((att, attIdx) => (
          <PrintPageWrapper
            key={`wo-att-${item.serialNumber || attIdx}-${attIdx}`}
            id={`wo-att-${item.serialNumber}-${attIdx}`}
            title={`مرفق صورة (${attIdx + 1}) - ${item.desc}`}
            isExcluded={excludedPages.includes(`wo-att-${item.serialNumber}-${attIdx}`)}
            className="print:break-before-page w-full h-[95vh] print:h-[95vh] flex flex-col items-center justify-center p-8"
          >
            <h2 className="text-2xl font-bold mb-6 text-center text-slate-800 w-full border-b pb-4">مرفق: {item.desc} {item.serialNumber ? `(SN: ${item.serialNumber})` : ''}</h2>
            <img src={resolveStorageAssetUrl(att.data)} crossOrigin="anonymous" alt={att.name} className="max-w-full max-h-full object-contain" style={{ maxHeight: '85vh' }} />
          </PrintPageWrapper>
        ))
      )}
    </>
  );
};
