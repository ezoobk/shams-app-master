import React from 'react';
import { resolveStorageAssetUrl } from '../../../api/storageApi';

export interface InvoiceApprovalBoxProps {
  companyNameAr?: string;
  issuerName: string;
  issuerJobTitle: string;
  issuerSignature: string;
  issuerStamp: string;
  includeStampAndSignature: boolean;
}

/**
 * Renders the invoice approval card, preserving exact manual signature & stamp space when hidden.
 */
export const InvoiceApprovalBox: React.FC<InvoiceApprovalBoxProps> = ({
  companyNameAr,
  issuerName,
  issuerJobTitle,
  issuerSignature,
  issuerStamp,
  includeStampAndSignature,
}) => {
  const showSignatureImg = includeStampAndSignature && Boolean(issuerSignature);
  const showStampImg = includeStampAndSignature && Boolean(issuerStamp);

  return (
    <div className="mt-8 pt-4 border-t-2 border-slate-300 break-inside-avoid flex justify-end">
      <div className="w-full max-w-2xl border-2 border-slate-800 rounded-xl p-4 bg-white relative overflow-hidden flex flex-col justify-between shadow-xs">
        <div className="font-bold text-slate-900 text-sm mb-3 border-b border-slate-200 pb-1.5 flex justify-between items-center">
          <span>اعتماد وإصدار الفاتورة</span>
          <span className="text-xs font-semibold text-slate-500">{companyNameAr || 'إدارة الشركة'}</span>
        </div>

        <div className="grid grid-cols-3 gap-4 items-center pt-1">
          <div className="space-y-1.5 text-right">
            <div className="text-xs text-slate-500 font-medium">المسؤول المعتمد:</div>
            <div className="font-black text-slate-900 text-base leading-snug">{issuerName || 'المدير العام'}</div>
            <div className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md inline-block">
              {issuerJobTitle || 'المدير العام'}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center border-r border-l border-slate-100 px-2">
            <span className="text-[11px] text-slate-400 font-bold mb-1">التوقيع المعتمد</span>
            {includeStampAndSignature ? (
              <div className="h-24 w-full flex items-center justify-center">
                {showSignatureImg ? (
                  <img
                    src={resolveStorageAssetUrl(issuerSignature)}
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
            ) : (
              <div className="h-24 w-full" aria-hidden="true" />
            )}
          </div>

          <div className="flex flex-col items-center justify-center">
            <span className="text-[11px] text-slate-400 font-bold mb-1">الختم الرسمي</span>
            {includeStampAndSignature ? (
              <div className="h-28 w-28 sm:h-32 sm:w-32 flex items-center justify-center">
                {showStampImg ? (
                  <img
                    src={resolveStorageAssetUrl(issuerStamp)}
                    crossOrigin="anonymous"
                    alt="الختم الرسمي"
                    className="w-full h-full object-contain pointer-events-none select-none opacity-95"
                    style={{ mixBlendMode: 'multiply', transform: 'rotate(-4deg)' }}
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                    مكان الختم
                  </div>
                )}
              </div>
            ) : (
              <div className="h-28 w-28 sm:h-32 sm:w-32" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
