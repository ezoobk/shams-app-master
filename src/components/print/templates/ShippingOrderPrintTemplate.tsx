import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { PrintCompanyHeader } from '../common/PrintCompanyHeader';
import { isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import type {
  AppSettings,
  AttachmentItem,
  AuditLogEntry,
  PrintStatsRecord,
  ShippingOrderIssuedBy,
  User,
} from '../../../types/index';

export interface ShippingOrderDriver {
  name?: string;
  license?: string;
  truckNumber?: string;
  trailerNumber?: string;
}

export interface ShippingOrderItem {
  desc?: string;
  name?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  contents?: string;
  serialNumber?: string;
}

export interface ShippingOrderPrintData {
  id: string;
  date: string;
  destination: string;
  customerName: string;
  driver?: ShippingOrderDriver;
  items: ShippingOrderItem[];
  issuedBy?: ShippingOrderIssuedBy | string;
  issuedByJobTitle?: string;
  issuedBySignature?: string;
  issuedByStamp?: string;
  attachments?: AttachmentItem[];
}

export interface ShippingOrderPrintTemplateProps {
  data: ShippingOrderPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
  currentUser?: User | null;
  logs?: AuditLogEntry[];
  printStats?: Record<string, PrintStatsRecord>;
}

export const ShippingOrderPrintTemplate: React.FC<ShippingOrderPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
  currentUser,
  logs = [],
  printStats,
}) => {
  const soIssuer = typeof data.issuedBy === 'object' && data.issuedBy !== null
    ? data.issuedBy
    : {
        name: typeof data.issuedBy === 'string' ? data.issuedBy : '',
        jobTitle: data.issuedByJobTitle || '',
        signature: data.issuedBySignature || '',
        stamp: data.issuedByStamp || '',
      };

  const renderPrintFooter = () => {
    const docId = data?.id;
    const currentPrintStats = (docId && printStats?.[docId]) || null;
    const pastAuditCount = (logs || []).filter(l => l.actionType === 'print' && l.entityId === docId).length;
    const printCountNumber = currentPrintStats?.count || (pastAuditCount > 0 ? pastAuditCount : 1);
    const printDate = new Date();
    const dateStr = printDate.toLocaleDateString('ar-LY');
    const timeStr = printDate.toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' });
    const printedBy = currentUser?.displayName || currentUser?.username || 'المستخدم';

    return (
      <div className="mt-6 pt-2 border-t border-slate-200 flex flex-wrap justify-between items-center text-[11px] text-slate-500 font-medium break-inside-avoid">
        <div className="flex items-center gap-2">
          <span>طُبعت بواسطة: <strong className="text-slate-800">{printedBy}</strong></span>
          <span className="text-slate-300">•</span>
          <span>تاريخ ووقت الطباعة: <strong className="text-slate-800 font-mono dir-ltr">{dateStr} {timeStr}</strong></span>
        </div>
        <div className="bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full font-bold text-[10px] border border-slate-200">
          عدد مرات الطباعة: {printCountNumber}
        </div>
      </div>
    );
  };

  return (
    <>
      <PrintPageWrapper
        id="shipping-order-driver"
        title="أمر نقل - نسخة السائق"
        className="print:break-after-page"
        isExcluded={excludedPages.includes('shipping-order-driver')}
      >
        <PrintCompanyHeader appSettings={appSettings} />

        <div className="text-center mb-6">
          <h1 className="text-2xl font-black text-slate-900 mb-2 underline">أمر نقل منتجات (نسخة السائق / المصنع)</h1>
          <div className="text-slate-600">التاريخ: {new Date(data.date).toLocaleDateString('ar-LY')} | المرجع: <span className="font-mono">{data.id}</span></div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-300">
          <div>
            <h3 className="font-bold text-slate-500 mb-2 border-b pb-1">بيانات التوصيل والزبون</h3>
            <div className="space-y-1">
              <div>الوجهة: <span className="font-bold text-slate-800">{data.destination}</span></div>
              <div>اسم الزبون: <span className="font-bold text-slate-800">{data.customerName}</span></div>
            </div>
          </div>
          <div>
            <h3 className="font-bold text-slate-500 mb-2 border-b pb-1">بيانات السائق / الناقل</h3>
            <div className="space-y-1">
              <div>الاسم: <span className="font-bold text-slate-800">{data.driver?.name}</span></div>
              {data.driver?.license && <div>الرخصة: <span className="font-bold text-slate-800">{data.driver?.license}</span></div>}
              <div>السيارة: <span className="font-bold font-mono">{data.driver?.truckNumber}</span></div>
              {data.driver?.trailerNumber && <div>المقطورة: <span className="font-bold font-mono">{data.driver?.trailerNumber}</span></div>}
            </div>
          </div>
        </div>

        <table className="w-full text-right border-collapse mb-6 border-2 border-slate-800 text-sm">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-slate-800">
              <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
              <th className="p-2 border-l border-slate-400 w-1/3">المنتج والمواصفات</th>
              <th className="p-2 border-l border-slate-400">المرفقات والمحتويات الداخلية</th>
              <th className="p-2 border-l border-slate-400 text-center w-40">SN (رقم التصنيع)</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => (
              <tr key={idx} className="border-b border-slate-400">
                <td className="p-2 border-l border-slate-400 text-center font-bold">{idx + 1}</td>
                <td className="p-2 border-l border-slate-400">
                  <div className="font-bold mb-1">{item.desc || item.name}</div>
                  <div className="text-xs font-semibold text-slate-700">الشاصية: {item.chassis} | الأبعاد: {item.length}x{item.width}x{item.height}m</div>
                </td>
                <td className="p-2 border-l border-slate-400 font-semibold whitespace-pre-wrap leading-relaxed">{item.contents || '-'}</td>
                <td className="p-2 border-l border-slate-400 text-center font-mono font-bold">{item.serialNumber}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-2 border-slate-800 rounded-xl p-4 bg-slate-50 break-inside-avoid">
          <h3 className="text-lg font-bold mb-2">إقرار الناقل (السائق)</h3>
          <p className="leading-relaxed mb-6">أقر أنا الموقع أدناه السيد / <span className="font-bold">{data.driver?.name}</span>، بأنني استلمت المنتجات المذكورة أعلاه ومحتوياتها بحالة ممتازة وجاهزة للنقل إلى (<span className="font-bold">{data.destination}</span>) تحت مسؤوليتي الكاملة.</p>
          <div className="grid grid-cols-2 gap-8 items-end px-4">
            <div className="text-center flex flex-col justify-between min-h-[175px] py-1">
              <div>
                <div className="font-bold mb-1 text-slate-900 text-base">توقيع المستلم (السائق)</div>
                <div className="text-sm text-slate-600">{data.driver?.name}</div>
              </div>
              <div className="w-56 mx-auto">
                <div className="border-b-2 border-slate-800 w-full mb-1"></div>
                <span className="text-xs text-slate-400 font-medium">توقيع السائق</span>
              </div>
            </div>

            <div className="border-2 border-slate-800 rounded-xl p-4 bg-white relative flex flex-col justify-between min-h-[175px]">
              <div className="text-xs font-bold text-slate-800 mb-1 border-b border-slate-200 pb-1.5 flex justify-between items-center">
                <span>اعتماد التسليم (المصنع)</span>
                <span className="font-semibold text-slate-500">{appSettings.companyNameAr || 'إدارة المصنع'}</span>
              </div>
              <div className="flex justify-between items-center gap-2 relative flex-1 pt-1">
                <div className="z-10 space-y-1">
                  <div className="text-[11px] text-slate-400 font-medium">المسؤول المعتمد:</div>
                  <div className="font-black text-slate-900 text-base">{soIssuer.name || 'إدارة المصنع'}</div>
                  <div className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded inline-block">
                    {soIssuer.jobTitle || 'مسؤول الحركة والتسليم'}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {/* Signature */}
                  <div className="flex flex-col items-center justify-center min-w-[120px]">
                    {soIssuer.signature ? (
                      <img
                        src={resolveStorageAssetUrl(soIssuer.signature)}
                        crossOrigin="anonymous"
                        alt="توقيع المصنع"
                        className="max-h-20 max-w-[140px] object-contain relative z-20"
                      />
                    ) : (
                      <div className="border-b-2 border-slate-800 w-32 mb-1 text-center">
                        <span className="text-[10px] text-slate-400">التوقيع</span>
                      </div>
                    )}
                  </div>
                  {/* Stamp */}
                  {soIssuer.stamp && (
                    <div className="w-24 h-24 flex items-center justify-center shrink-0">
                      <img
                        src={resolveStorageAssetUrl(soIssuer.stamp)}
                        crossOrigin="anonymous"
                        alt="ختم المصنع"
                        className="w-full h-full object-contain pointer-events-none select-none z-10 opacity-90"
                        style={{
                          mixBlendMode: 'multiply',
                          transform: 'rotate(-5deg)'
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {renderPrintFooter()}
        </div>
      </PrintPageWrapper>

      <PrintPageWrapper
        id="shipping-order-customer"
        title="إيصال استلام - الزبون"
        isExcluded={excludedPages.includes('shipping-order-customer')}
      >
        <PrintCompanyHeader appSettings={appSettings} />

        <div className="text-center mb-6">
          <h1 className="text-2xl font-black text-slate-900 mb-2 underline">إيصال استلام منتجات (نسخة الزبون)</h1>
          <div className="text-slate-600">التاريخ: {new Date(data.date).toLocaleDateString('ar-LY')} | المرجع: <span className="font-mono">{data.id}</span></div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-300">
          <div>
            <h3 className="font-bold text-slate-500 mb-2 border-b pb-1">بيانات التوصيل والزبون</h3>
            <div className="space-y-1">
              <div>الوجهة: <span className="font-bold text-slate-800">{data.destination}</span></div>
              <div>اسم الزبون: <span className="font-bold text-slate-800">{data.customerName}</span></div>
            </div>
          </div>
          <div>
            <h3 className="font-bold text-slate-500 mb-2 border-b pb-1">بيانات السائق / الناقل</h3>
            <div className="space-y-1">
              <div>الاسم: <span className="font-bold text-slate-800">{data.driver?.name}</span></div>
              {data.driver?.license && <div>الرخصة: <span className="font-bold text-slate-800">{data.driver?.license}</span></div>}
              <div>السيارة: <span className="font-bold font-mono">{data.driver?.truckNumber}</span></div>
              {data.driver?.trailerNumber && <div>المقطورة: <span className="font-bold font-mono">{data.driver?.trailerNumber}</span></div>}
            </div>
          </div>
        </div>

        <table className="w-full text-right border-collapse mb-6 border-2 border-slate-800 text-sm">
          <thead>
            <tr className="bg-slate-200 border-b-2 border-slate-800">
              <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
              <th className="p-2 border-l border-slate-400 w-1/3">المنتج والمواصفات</th>
              <th className="p-2 border-l border-slate-400">المرفقات والمحتويات الداخلية</th>
              <th className="p-2 border-l border-slate-400 text-center w-40">SN (رقم التصنيع)</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => (
              <tr key={idx} className="border-b border-slate-400">
                <td className="p-2 border-l border-slate-400 text-center font-bold">{idx + 1}</td>
                <td className="p-2 border-l border-slate-400">
                  <div className="font-bold mb-1">{item.desc || item.name}</div>
                  <div className="text-xs font-semibold text-slate-700">الشاصية: {item.chassis} | الأبعاد: {item.length}x{item.width}x{item.height}m</div>
                </td>
                <td className="p-2 border-l border-slate-400 font-semibold whitespace-pre-wrap leading-relaxed">{item.contents || '-'}</td>
                <td className="p-2 border-l border-slate-400 text-center font-mono font-bold">{item.serialNumber}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-2 border-slate-800 rounded-xl p-4 bg-slate-50 break-inside-avoid">
          <h3 className="text-lg font-bold mb-2">إقرار استلام الزبون</h3>
          <p className="leading-relaxed mb-6">أقر أنا الموقع أدناه بأنني استلمت المنتجات المذكورة أعلاه بجميع مرفقاتها ومحتوياتها الموضحة في هذا الإيصال، وهي بحالة ممتازة وبدون أي عيوب أو أضرار ظاهرة.</p>
          <div className="grid grid-cols-2 gap-8 mb-4 px-4 items-end">
            <div className="space-y-4">
              <div className="flex gap-2 items-end"><span className="font-bold whitespace-nowrap">اسم المستلم:</span><div className="border-b-2 border-slate-400 border-dashed flex-1 h-6"></div></div>
              <div className="flex gap-2 items-end"><span className="font-bold whitespace-nowrap">الصفة:</span><div className="border-b-2 border-slate-400 border-dashed flex-1 h-6"></div></div>
              <div className="flex gap-2 items-end"><span className="font-bold whitespace-nowrap">تاريخ الاستلام:</span><div className="border-b-2 border-slate-400 border-dashed flex-1 h-6"></div></div>
              <div className="flex gap-2 items-end"><span className="font-bold whitespace-nowrap">التوقيع:</span><div className="border-b-2 border-slate-400 border-dashed flex-1 h-6"></div></div>
            </div>

            {/* Factory Outbound Authorization */}
            <div className="border-2 border-slate-800 rounded-xl p-4 bg-white relative flex flex-col justify-between min-h-[175px]">
              <div className="text-xs font-bold text-slate-800 mb-1 border-b border-slate-200 pb-1.5 flex justify-between items-center">
                <span>اعتماد خروج وتسليم المنتجات</span>
                <span className="font-semibold text-slate-500">{appSettings.companyNameAr || 'إدارة المصنع'}</span>
              </div>
              <div className="flex justify-between items-center gap-2 relative flex-1 pt-1">
                <div className="z-10 space-y-1">
                  <div className="text-[11px] text-slate-400 font-medium">المسؤول المعتمد:</div>
                  <div className="font-black text-slate-900 text-base">{soIssuer.name || 'إدارة المصنع'}</div>
                  <div className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded inline-block">
                    {soIssuer.jobTitle || 'مسؤول الحركة والتسليم'}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {/* Signature */}
                  <div className="flex flex-col items-center justify-center min-w-[120px]">
                    {soIssuer.signature ? (
                      <img
                        src={resolveStorageAssetUrl(soIssuer.signature)}
                        crossOrigin="anonymous"
                        alt="توقيع المصنع"
                        className="max-h-20 max-w-[140px] object-contain relative z-20"
                      />
                    ) : (
                      <div className="border-b-2 border-slate-800 w-32 mb-1 text-center">
                        <span className="text-[10px] text-slate-400">التوقيع</span>
                      </div>
                    )}
                  </div>
                  {/* Stamp */}
                  {soIssuer.stamp && (
                    <div className="w-24 h-24 flex items-center justify-center shrink-0">
                      <img
                        src={resolveStorageAssetUrl(soIssuer.stamp)}
                        crossOrigin="anonymous"
                        alt="ختم المصنع"
                        className="w-full h-full object-contain pointer-events-none select-none z-10 opacity-90"
                        style={{
                          mixBlendMode: 'multiply',
                          transform: 'rotate(-5deg)'
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {renderPrintFooter()}
        </div>
      </PrintPageWrapper>

      {data.attachments && data.attachments.filter((att) => isImageAttachment(att)).map((att, attIdx) => (
        <PrintPageWrapper
          key={`shp-att-${attIdx}`}
          id={`shp-att-${attIdx}`}
          title="مرفق أمر نقل"
          isExcluded={excludedPages.includes(`shp-att-${attIdx}`)}
          className="print:break-before-page w-full h-[95vh] print:h-[95vh] flex flex-col items-center justify-center p-8"
        >
          <PrintCompanyHeader appSettings={appSettings} />
          <h2 className="text-xl font-bold mb-4 text-center text-slate-800 w-full border-b pb-2">مرفق أمر النقل: {data.id} - صورة ({attIdx + 1})</h2>
          <img src={resolveStorageAssetUrl(att.data)} crossOrigin="anonymous" alt={att.name || `مرفق ${attIdx + 1}`} className="max-w-full max-h-full object-contain" style={{ maxHeight: '75vh' }} />
        </PrintPageWrapper>
      ))}
    </>
  );
};
