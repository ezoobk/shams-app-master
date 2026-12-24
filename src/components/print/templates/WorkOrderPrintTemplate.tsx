import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, WorkOrderItem } from '../../../types/index';
import { PrintProductSpecs } from '../PrintProductSpecs';
import { itemSections } from '../../../utils/itemSections';

export interface WorkOrderPrintData {
  id: string;
  date: string;
  items: WorkOrderItem[];
}

export interface WorkOrderPrintTemplateProps {
  data: WorkOrderPrintData;
  appSettings: AppSettings;
  worksOf: Array<{ id: string; name: string }>;
  excludedPages: string[];
}

export const WorkOrderPrintTemplate: React.FC<WorkOrderPrintTemplateProps> = ({
  data,
  appSettings,
  worksOf,
  excludedPages,
}) => {
  return (
    <>
      {data.items.map((item, idx) => (
        <PrintPageWrapper
          key={item.serialNumber}
          id={`wo-${item.serialNumber}`}
          title={`أمر تصنيع: ${item.desc}`}
          isExcluded={excludedPages.includes(`wo-${item.serialNumber}`)}
          className={idx > 0 ? 'print:break-before-page mt-16' : ''}
        >
          <CompanyPrintHeader appSettings={appSettings} mode="compact" />
          <div className="flex justify-between items-end mb-6">
            <h1 className="text-2xl font-black text-slate-900">أمر تصنيع (Work Order)</h1>
            <div className="text-lg text-slate-700">تاريخ الأمر: <span className="font-semibold text-slate-900">{new Date(data.date).toLocaleDateString('ar-LY')}</span></div>
          </div>
          <div className="bg-slate-100 p-4 border border-slate-300 rounded mb-6 text-lg">
            <div className="grid grid-cols-2 gap-4">
              <div>المنتج / الوصف: <span className="font-bold whitespace-pre-line">{item.desc}</span></div>
              <div>الرقم التسلسلي: <span className="font-mono font-bold">{item.serialNumber}</span></div>
              <PrintProductSpecs item={item} appSettings={appSettings} />
              <div className="col-span-2">الكمية المطلوبة: <span className="font-bold">1</span></div>
              {item.notes && <div className="col-span-2 bg-yellow-100 p-2 rounded text-yellow-900">ملاحظات: <span className="font-bold whitespace-pre-line">{item.notes}</span></div>}
            </div>
          </div>
          <h3 className="text-xl font-bold mb-4">قائمة المواد المطلوبة للتصنيع:</h3>
          {itemSections(item, worksOf).map(w => {
            const sectionMats = item.materials.filter(m => m.worksOf === w.id);
            if (sectionMats.length === 0) return null;
            return (
              <div key={w.id} className="mb-6">
                <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">{w.name}</h3>
                <table className="w-full text-right border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 border-y border-slate-400">
                      <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                      <th className="p-2 border-l border-slate-400 w-1/3">البند</th>
                      <th className="p-2 border-l border-slate-400 w-1/3">المادة</th>
                      <th className="p-2 text-center w-24">الكمية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectionMats.map((mat, i) => (
                      <tr key={i} className="border-b border-slate-300">
                        <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                        <td className="p-2 border-l border-slate-300 font-bold whitespace-pre-line">{mat.itemName || '-'}</td>
                        <td className="p-2 border-l border-slate-300">{mat.fullName || mat.name || '--- لم يحدد ---'}</td>
                        <td className="p-2 text-center font-bold">{mat.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
          {item.materials.filter(m => !m.worksOf).length > 0 && (
            <div className="mb-6">
              <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">أخرى</h3>
              <table className="w-full text-right border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-400">
                    <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                    <th className="p-2 border-l border-slate-400 w-1/3">البند</th>
                    <th className="p-2 border-l border-slate-400 w-1/3">المادة</th>
                    <th className="p-2 text-center w-24">الكمية</th>
                  </tr>
                </thead>
                <tbody>
                  {item.materials.filter(m => !m.worksOf).map((mat, i) => (
                    <tr key={i} className="border-b border-slate-300">
                      <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                      <td className="p-2 border-l border-slate-300 font-bold whitespace-pre-line">{mat.itemName || '-'}</td>
                      <td className="p-2 border-l border-slate-300">{mat.fullName || mat.name || '--- لم يحدد ---'}</td>
                      <td className="p-2 text-center font-bold">{mat.qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
