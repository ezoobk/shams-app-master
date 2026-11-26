import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { formatCurrency } from '../../../utils/formatters';
import shamsLogo from '../../../assets/shamsLogo.png';
import { isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, AttachmentItem } from '../../../types/index';

export interface EstimateMaterial {
  worksOf?: string;
  price?: number;
  qty?: number;
  itemName?: string;
  fullName?: string;
  name?: string;
}

export interface EstimatePrintData {
  id: string;
  desc: string;
  lastUpdated?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  notes?: string;
  materials: EstimateMaterial[];
  totalCost: number;
  sellPrice: number;
  attachments?: AttachmentItem[];
}

export interface EstimatePrintTemplateProps {
  data: EstimatePrintData;
  appSettings: AppSettings;
  worksOf: Array<{ id: string; name: string }>;
  excludedPages: string[];
}

export const EstimatePrintTemplate: React.FC<EstimatePrintTemplateProps> = ({
  data,
  appSettings,
  worksOf,
  excludedPages,
}) => {
  return (
    <>
      <PrintPageWrapper
        id="est-main"
        title={`تقدير تكلفة: ${data.desc}`}
        isExcluded={excludedPages.includes('est-main')}
      >
        <div className="flex justify-between items-center border-b-2 border-slate-800 pb-6 mb-8 mt-4">
          <div className="flex-1 text-right">
            <h2 className="text-2xl font-black text-slate-800 leading-snug whitespace-pre-wrap">{appSettings.companyNameAr}</h2>
          </div>
          <div className="mx-8 flex-shrink-0">
            <img
              src={resolveStorageAssetUrl(appSettings.logoBase64) || shamsLogo}
              crossOrigin="anonymous"
              alt="Company Logo"
              className="h-24 w-auto object-contain"
              style={{ maxHeight: '6rem', maxWidth: '16rem', objectFit: 'contain' }}
            />
          </div>
          <div className="flex-1 text-left" dir="ltr">
            <h2 className="text-xl font-black text-slate-800 leading-snug whitespace-pre-wrap">{appSettings.companyNameEn}</h2>
          </div>
        </div>

        <div className="flex justify-between items-end mb-6">
          <h1 className="text-2xl font-black text-slate-900">عرض سريع / تقدير تكلفة</h1>
          <div className="text-lg text-slate-700">تاريخ التحديث: <span className="font-semibold text-slate-900">{new Date(data.lastUpdated || data.id).toLocaleDateString('ar-LY')}</span></div>
        </div>

        <div className="bg-slate-100 p-4 border border-slate-300 rounded mb-6 text-lg">
          <div className="grid grid-cols-2 gap-4">
            <div>المنتج / الوصف: <span className="font-bold">{data.desc}</span></div>
            <div>الشاصية: <span className="font-bold">{data.chassis}</span></div>
            <div>الأبعاد: <span className="font-bold">{data.length}x{data.width}x{data.height}m</span></div>
            {data.notes && <div className="col-span-2 bg-yellow-100 p-2 rounded text-yellow-900">ملاحظات: <span className="font-bold">{data.notes}</span></div>}
          </div>
        </div>

        <h3 className="text-xl font-bold mb-4">قائمة المواد المطلوبة (ذات القيمة):</h3>
        {worksOf.map(w => {
          const sectionMats = (data.materials || []).filter(m => m.worksOf === w.id && (Number(m.price) > 0 || Number(m.qty) > 0));
          if (sectionMats.length === 0) return null;
          return (
            <div key={w.id} className="mb-6">
              <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">{w.name}</h3>
              <table className="w-full text-right border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-400">
                    <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                    <th className="p-2 border-l border-slate-400 w-1/4">البند</th>
                    <th className="p-2 border-l border-slate-400 w-1/4">المادة</th>
                    <th className="p-2 border-l border-slate-400 text-center w-24">الكمية</th>
                    <th className="p-2 border-l border-slate-400 text-center w-32">السعر</th>
                    <th className="p-2 text-center w-32">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {sectionMats.map((mat, i) => (
                    <tr key={i} className="border-b border-slate-300">
                      <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                      <td className="p-2 border-l border-slate-300 font-bold">{mat.itemName || '-'}</td>
                      <td className="p-2 border-l border-slate-300">{mat.fullName || mat.name || '--- لم يحدد ---'}</td>
                      <td className="p-2 border-l border-slate-300 text-center font-bold">{mat.qty}</td>
                      <td className="p-2 border-l border-slate-300 text-center font-bold dir-ltr">{formatCurrency(mat.price)}</td>
                      <td className="p-2 text-center font-bold dir-ltr text-blue-800 bg-slate-50">{formatCurrency((mat.qty || 0) * (mat.price || 0))}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={5} className="p-2 border-t border-l border-slate-400 font-bold text-left bg-slate-100 text-slate-700">إجمالي القسم:</td>
                    <td className="p-2 border-t border-slate-400 font-black text-center dir-ltr text-slate-900 bg-slate-200">
                      {formatCurrency(sectionMats.reduce((sum, mat) => sum + ((mat.qty || 0) * (mat.price || 0)), 0))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          );
        })}

        {(data.materials || []).filter(m => !m.worksOf && (Number(m.price) > 0 || Number(m.qty) > 0)).length > 0 && (
          <div className="mb-6">
            <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">أخرى</h3>
            <table className="w-full text-right border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-400">
                  <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                  <th className="p-2 border-l border-slate-400 w-1/4">البند</th>
                  <th className="p-2 border-l border-slate-400 w-1/4">المادة</th>
                  <th className="p-2 border-l border-slate-400 text-center w-24">الكمية</th>
                  <th className="p-2 border-l border-slate-400 text-center w-32">السعر</th>
                  <th className="p-2 text-center w-32">الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {(data.materials || []).filter(m => !m.worksOf && (Number(m.price) > 0 || Number(m.qty) > 0)).map((mat, i) => (
                  <tr key={i} className="border-b border-slate-300">
                    <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                    <td className="p-2 border-l border-slate-300 font-bold">{mat.itemName || '-'}</td>
                    <td className="p-2 border-l border-slate-300">{mat.fullName || mat.name || '--- لم يحدد ---'}</td>
                    <td className="p-2 border-l border-slate-300 text-center font-bold">{mat.qty}</td>
                    <td className="p-2 border-l border-slate-300 text-center font-bold dir-ltr">{formatCurrency(mat.price)}</td>
                    <td className="p-2 text-center font-bold dir-ltr text-blue-800 bg-slate-50">{formatCurrency((mat.qty || 0) * (mat.price || 0))}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={5} className="p-2 border-t border-l border-slate-400 font-bold text-left bg-slate-100 text-slate-700">إجمالي القسم:</td>
                  <td className="p-2 border-t border-slate-400 font-black text-center dir-ltr text-slate-900 bg-slate-200">
                    {formatCurrency((data.materials || []).filter(m => !m.worksOf && (Number(m.price) > 0 || Number(m.qty) > 0)).reduce((sum, mat) => sum + ((mat.qty || 0) * (mat.price || 0)), 0))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-8 flex justify-end break-inside-avoid">
          <div className="bg-slate-100 p-4 border border-slate-300 rounded-lg w-1/2 shadow-sm">
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold text-slate-700">التكلفة الإجمالية:</span>
              <span className="font-black text-xl text-red-600 dir-ltr">{formatCurrency(data.totalCost)}</span>
            </div>
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold text-slate-700">سعر البيع المقترح:</span>
              <span className="font-black text-xl text-blue-600 dir-ltr">{formatCurrency(data.sellPrice)}</span>
            </div>
          </div>
        </div>
      </PrintPageWrapper>

      {data.attachments && data.attachments.filter((att) => isImageAttachment(att)).map((att, attIdx) => (
        <PrintPageWrapper
          key={`est-att-${attIdx}`}
          id={`est-att-${attIdx}`}
          title="مرفق تقدير"
          isExcluded={excludedPages.includes(`est-att-${attIdx}`)}
          className="print:break-before-page w-full h-[95vh] print:h-[95vh] flex flex-col items-center justify-center p-8"
        >
          <h2 className="text-2xl font-bold mb-6 text-center text-slate-800 w-full border-b pb-4">مرفق التقدير: {data.desc}</h2>
          <img src={resolveStorageAssetUrl(att.data)} crossOrigin="anonymous" alt={att.name} className="max-w-full max-h-full object-contain" style={{ maxHeight: '85vh' }} />
        </PrintPageWrapper>
      ))}
    </>
  );
};
