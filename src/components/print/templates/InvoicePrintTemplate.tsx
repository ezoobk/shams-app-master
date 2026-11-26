import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { PrintInvoiceHeader } from '../common/PrintInvoiceHeader';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import type {
  AppSettings,
  AuditLogEntry,
  Invoice,
  InvoiceCreator,
  InvoiceItem,
  PrintStatsRecord,
  User,
  WorksOf,
} from '../../../types/index';

interface GroupedInvoiceItem extends InvoiceItem {
  requestedQty: number;
  serialNumbers: string[];
}

export interface InvoicePrintTemplateProps {
  data: Invoice & { isDraft?: boolean; createdBy?: InvoiceCreator | string };
  appSettings: AppSettings;
  worksOf: WorksOf[];
  excludedPages: string[];
  users: User[];
  logs: AuditLogEntry[];
  currentUser: User | null;
  printStats?: Record<string, PrintStatsRecord>;
}

export const InvoicePrintTemplate: React.FC<InvoicePrintTemplateProps> = ({
  data,
  appSettings,
  worksOf,
  excludedPages,
  users,
  logs,
  currentUser,
  printStats,
}) => {
  const groupedPrintItems: GroupedInvoiceItem[] = data.items ? Object.values(data.items.reduce<Record<string, GroupedInvoiceItem>>((acc, item) => {
    const key = data.type === 'إنتاجية'
      ? `tech_${item.serialNumber || ''}_${item.desc}_${item.specialty || ''}_${item.sellPrice}`
      : `${item.desc}_${item.notes || ''}_${item.chassis}_${item.length}_${item.width}_${item.height}_${item.sellPrice}`;
    if (!acc[key]) { acc[key] = { ...item, requestedQty: 0, serialNumbers: [] }; }
    acc[key].requestedQty += Number(item.requestedQty || 1);
    if (item.serialNumber) acc[key].serialNumbers.push(item.serialNumber);
    return acc;
  }, {})) : [];

  return (
    <>
      <PrintPageWrapper id="main-invoice" title="الفاتورة الرئيسية" isExcluded={excludedPages.includes('main-invoice')}>
        <PrintInvoiceHeader docId={data.id} date={data.date} customer={data.customerName} type={data.type} appSettings={appSettings} />
        <table className="w-full text-right border-collapse mb-8">
          <thead>
            <tr className="bg-slate-200 border-y border-slate-800">
              <th className="p-3 border-l border-slate-400 text-center w-12">#</th>
              <th className="p-3 border-l border-slate-400 w-1/2">البيان / المنتج</th>
              <th className="p-3 border-l border-slate-400 text-center">الكمية</th>
              <th className="p-3 border-l border-slate-400 text-center">سعر الوحدة</th>
              <th className="p-3 text-center">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            {groupedPrintItems.map((item, i) => (
              <tr key={i} className="border-b border-slate-300">
                <td className="p-3 border-l border-slate-300 text-center">{i + 1}</td>
                <td className="p-3 border-l border-slate-300">
                  <div className="font-bold text-lg">{item.desc}</div>
                  {!item.isCustom && !item.isMaterial && item.chassis && (
                    <>
                      <div className="text-sm text-slate-700 mt-1">الشاصية: <span className="font-semibold">{item.chassis}</span> | الأبعاد: <span className="font-semibold">{item.length}x{item.width}x{item.height}m</span></div>
                      {(data.type === 'نهائية' || data.type === 'إنتاجية') && item.serialNumbers?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-sm font-mono text-slate-700 bg-slate-100 inline-block px-2 py-0.5 rounded font-bold">S/N: {item.serialNumbers.join(', ')}</span>
                          {item.mfgStatus && <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">الحالة: {item.mfgStatus}</span>}
                          {item.specialty && <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">المجال: {item.specialty}</span>}
                        </div>
                      )}
                    </>
                  )}
                  {(item.isMaterial || item.isCustom) && item.unit && (
                    <div className="text-xs text-slate-500 mt-0.5 font-medium">الوحدة: {item.unit}</div>
                  )}
                  {item.notes && (
                    <div className="text-xs text-slate-600 mt-1 font-medium bg-slate-50 border border-slate-200/80 p-1.5 rounded">
                      <span className="font-bold text-slate-700">ملاحظة:</span> {item.notes}
                    </div>
                  )}
                </td>
                <td className="p-3 text-center border-l border-slate-300 font-bold text-lg align-middle">{item.requestedQty}</td>
                <td className="p-3 text-center border-l border-slate-300 dir-ltr font-semibold align-middle">{formatCurrency(item.sellPrice)}</td>
                <td className="p-3 text-center font-bold dir-ltr align-middle">{formatCurrency((item.sellPrice || 0) * item.requestedQty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex gap-6">
          <div className="flex-1 flex flex-col gap-4">
            {data.notes && (
              <div className="border border-slate-300 rounded p-3 bg-slate-50 flex-1">
                <h3 className="font-bold border-b border-slate-300 pb-1 mb-2">ملاحظات</h3>
                <div className="text-sm whitespace-pre-wrap">{data.notes}</div>
              </div>
            )}
            {data.terms && (
              <div className="border border-slate-300 rounded p-3 bg-slate-50 flex-1">
                <h3 className="font-bold border-b border-slate-300 pb-1 mb-2">الشروط والأحكام</h3>
                <div className="text-sm whitespace-pre-wrap">{data.terms}</div>
              </div>
            )}
          </div>
          <div className="w-1/2 shrink-0 border-2 border-slate-800 rounded p-4 h-max">
            <div className="flex justify-between mb-2">
              <span className="font-semibold">المجموع:</span>
              <span className="dir-ltr">{formatCurrency(data.total)}</span>
            </div>
            <div className="flex justify-between mb-2 text-red-600 border-b border-slate-300 pb-2">
              <span className="font-semibold">التخفيض:</span>
              <span className="dir-ltr">- {formatCurrency(data.discount || 0)}</span>
            </div>
            <div className="flex justify-between pt-2 text-xl font-bold">
              <span>الصافي:</span>
              <span className="dir-ltr">{formatCurrency(data.netTotal)}</span>
            </div>
            <div className="mt-4 pt-4 border-t border-slate-300 text-sm font-bold text-center bg-slate-100 p-2 rounded">
              {numberToArabicWords(data.netTotal)}
            </div>
          </div>
        </div>

        {/* Official Signatures & Stamp Approval Row */}
        {(() => {
          const rawIssuer = data.createdBy;

          // 1. البحث عن المنشئ الأصلي للفاتورة من سجل المستخدمين
          let creatorUser = (users || []).find((u) =>
            (typeof rawIssuer === 'object' && rawIssuer?.id && u.id === rawIssuer.id) ||
            (typeof rawIssuer === 'object' && rawIssuer?.name && (u.displayName === rawIssuer.name || u.username === rawIssuer.name)) ||
            (typeof rawIssuer === 'string' && (u.id === rawIssuer || u.displayName === rawIssuer || u.username === rawIssuer))
          );

          // 2. إذا لم يكن المنشئ مسجلاً في الفاتورة (فاتورة قديمة)، نبحث في سجل النشاطات عن من أنشأها
          if (!creatorUser && data?.id) {
            const creationLog = (logs || []).find(l => l.actionType === 'create' && l.entityId === data.id);
            if (creationLog) {
              creatorUser = (users || []).find(u => u.id === creationLog.userId || u.displayName === creationLog.userDisplayName || u.username === creationLog.userName);
            }
          }

          // 3. فقط إذا كانت مسودة جديدة تماماً ولم يتم حفظها نعتمد المستخدم الحالي كمنشئ
          const fallbackUser = data?.isDraft ? currentUser : null;
          const resolvedUser = creatorUser || fallbackUser;

          const issuerName = (typeof rawIssuer === 'object' && rawIssuer?.name)
            ? rawIssuer.name
            : (typeof rawIssuer === 'string' && rawIssuer ? rawIssuer : (resolvedUser?.displayName || resolvedUser?.username || 'المدير العام'));

          const issuerJobTitle = (typeof rawIssuer === 'object' && rawIssuer?.jobTitle)
            ? rawIssuer.jobTitle
            : (resolvedUser?.jobTitle || 'المدير العام');

          const issuerSignature = (typeof rawIssuer === 'object' && rawIssuer?.signature?.trim())
            ? rawIssuer.signature
            : (resolvedUser?.signature || '');

          const issuerStamp = (typeof rawIssuer === 'object' && rawIssuer?.stamp?.trim())
            ? rawIssuer.stamp
            : (resolvedUser?.stamp || '');

          const issuer = {
            name: issuerName,
            jobTitle: issuerJobTitle,
            signature: issuerSignature,
            stamp: issuerStamp
          };

          return (
            <div className="mt-8 pt-4 border-t-2 border-slate-300 break-inside-avoid flex justify-end">
              {/* Official Company Approval, Signature & Stamp - No collision layout */}
              <div className="w-full max-w-2xl border-2 border-slate-800 rounded-xl p-4 bg-white relative overflow-hidden flex flex-col justify-between shadow-xs">
                <div className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-200 pb-1.5 flex justify-between items-center">
                  <span>اعتماد وإصدار الفاتورة</span>
                  <span className="text-xs font-semibold text-slate-500">{appSettings.companyNameAr || 'إدارة الشركة'}</span>
                </div>

                <div className="grid grid-cols-3 gap-4 items-center pt-1">
                  {/* Creator / Issuer Info */}
                  <div className="space-y-1.5 text-right">
                    <div className="text-xs text-slate-500 font-medium">المسؤول المعتمد:</div>
                    <div className="font-black text-slate-900 text-base leading-snug">{issuer.name || 'المدير العام'}</div>
                    <div className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md inline-block">
                      {issuer.jobTitle || 'المدير العام'}
                    </div>
                  </div>

                  {/* Official Signature - Separate dedicated area */}
                  <div className="flex flex-col items-center justify-center border-r border-l border-slate-100 px-2">
                    <span className="text-[11px] text-slate-400 font-bold mb-1">التوقيع المعتمد</span>
                    <div className="h-24 w-full flex items-center justify-center">
                      {issuer.signature ? (
                        <img
                          src={resolveStorageAssetUrl(issuer.signature)}
                          crossOrigin="anonymous"
                          alt="التوقيع المعتمد"
                          className="max-h-24 max-w-[190px] object-contain select-none"
                        />
                      ) : (
                        <div className="text-center z-10 w-36">
                          <div className="border-b-2 border-slate-700 w-full mb-1"></div>
                          <span className="text-[10px] text-slate-400 font-semibold">التوقيع المعتمد</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Official Stamp - Separate dedicated area */}
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-[11px] text-slate-400 font-bold mb-1">الختم الرسمي</span>
                    <div className="h-28 w-28 sm:h-32 sm:w-32 flex items-center justify-center">
                      {issuer.stamp ? (
                        <img
                          src={resolveStorageAssetUrl(issuer.stamp)}
                          crossOrigin="anonymous"
                          alt="الختم الرسمي"
                          className="w-full h-full object-contain pointer-events-none select-none opacity-95"
                          style={{
                            mixBlendMode: 'multiply',
                            transform: 'rotate(-4deg)'
                          }}
                        />
                      ) : (
                        <div className="w-24 h-24 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                          مكان الختم
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Footer Print Metadata Note */}
        {(() => {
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
        })()}
      </PrintPageWrapper>

      {/* Specifications Attachments */}
      {data.items.map((item, idx) => {
        if (item.isCustom || item.isMaterial) return null;
        const visibleMaterials = (item.materials || []).filter((m) => m.isVisible !== false);
        if (visibleMaterials.length === 0) return null;

        return (
          <PrintPageWrapper
            key={`attach-${idx}`}
            id={`spec-${idx}`}
            title={`مواصفات: ${item.desc}`}
            isExcluded={excludedPages.includes(`spec-${idx}`)}
            className="print:break-before-page mt-16 pt-8 border-t-2 border-dashed border-slate-400"
          >
            <h2 className="text-2xl font-bold mb-6 text-center bg-slate-800 text-white py-2 rounded">مواصفات وتفاصيل البند</h2>
            <div className="bg-slate-50 p-4 border border-slate-300 rounded mb-6 text-lg">
              <div className="grid grid-cols-2 gap-4">
                <div>المنتج / الوصف: <span className="font-bold">{item.desc}</span></div>
                <div>الشاصية: <span className="font-bold">{item.chassis}</span></div>
                <div>الأبعاد: <span className="font-bold">{item.length}x{item.width}x{item.height}m</span></div>
                {data.type === 'مبدئية' && <div>الكمية: <span className="font-bold">{item.requestedQty}</span></div>}
                {data.type === 'نهائية' && <div>الرقم التسلسلي: <span className="font-bold font-mono">{item.serialNumber}</span></div>}
              </div>
            </div>
            {worksOf.map(w => {
              const sectionMats = visibleMaterials.filter((m) => m.worksOf === w.id && Number(m.qty) > 0 && m.name && m.name.trim() !== '');
              if (sectionMats.length === 0) return null;
              return (
                <div key={w.id} className="mb-6">
                  <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">{w.name}</h3>
                  <table className="w-full text-right border-collapse border border-slate-400">
                    <thead>
                      <tr className="bg-slate-100 border-y border-slate-400">
                        <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                        <th className="p-2 border-l border-slate-400">البيان / المواصفات</th>
                        <th className="p-2 text-center w-32">الكمية</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectionMats.map((mat, i) => (
                        <tr key={i} className="border-b border-slate-300">
                          <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                          <td className="p-2 border-l border-slate-300 font-semibold">{mat.itemName} {(mat.itemName && (mat.fullName || mat.name)) ? '-' : ''} {mat.fullName || mat.name}</td>
                          <td className="p-2 text-center font-bold text-lg">{mat.qty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
            {visibleMaterials.filter((m) => !m.worksOf && Number(m.qty) > 0 && m.name && m.name.trim() !== '').length > 0 && (
              <div className="mb-6">
                <h3 className="text-lg font-bold mb-0 p-2 bg-slate-200 border border-slate-400 border-b-0 rounded-t">أخرى</h3>
                <table className="w-full text-right border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 border-y border-slate-400">
                      <th className="p-2 border-l border-slate-400 w-12 text-center">#</th>
                      <th className="p-2 border-l border-slate-400">البيان / المواصفات</th>
                      <th className="p-2 text-center w-32">الكمية</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMaterials.filter((m) => !m.worksOf && Number(m.qty) > 0 && m.name && m.name.trim() !== '').map((mat, i) => (
                      <tr key={i} className="border-b border-slate-300">
                        <td className="p-2 border-l border-slate-300 text-center">{i + 1}</td>
                        <td className="p-2 border-l border-slate-300 font-semibold">{mat.itemName} {(mat.itemName && (mat.fullName || mat.name)) ? '-' : ''} {mat.fullName || mat.name}</td>
                        <td className="p-2 text-center font-bold text-lg">{mat.qty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PrintPageWrapper>
        );
      })}

      {/* Image Attachments */}
      {data.items.map((item) =>
        item.attachments && item.attachments.filter((att) => isImageAttachment(att)).map((att, attIdx) => (
          <PrintPageWrapper
            key={`inv-att-${item.id || attIdx}`}
            id={`att-${item.id}-${attIdx}`}
            title={`مرفق الفاتورة`}
            isExcluded={excludedPages.includes(`att-${item.id}-${attIdx}`)}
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
