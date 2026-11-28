import React from 'react';
import { resolveStorageAssetUrl } from '../../../api/storageApi';

export interface ShippingOrderApprovalBoxProps {
  title: string;
  companyNameAr?: string;
  issuerName?: string;
  issuerJobTitle?: string;
  issuerSignature?: string;
  issuerStamp?: string;
  includeStampAndSignature: boolean;
}

/**
 * Shared approval box for both driver and customer copies of ShippingOrderPrintTemplate.
 * Keeps manual signature and stamp space intact when `includeStampAndSignature` is false.
 */
export const ShippingOrderApprovalBox: React.FC<ShippingOrderApprovalBoxProps> = ({
  title,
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
    <div className="border-2 border-slate-800 rounded-xl p-4 bg-white relative flex flex-col justify-between min-h-[175px]">
      <div className="text-xs font-bold text-slate-800 mb-1 border-b border-slate-200 pb-1.5 flex justify-between items-center">
        <span>{title}</span>
        <span className="font-semibold text-slate-500">{companyNameAr || 'إدارة المصنع'}</span>
      </div>
      <div className="flex justify-between items-center gap-2 relative flex-1 pt-1">
        <div className="z-10 space-y-1">
          <div className="text-[11px] text-slate-400 font-medium">المسؤول المعتمد:</div>
          <div className="font-black text-slate-900 text-base">{issuerName || 'إدارة المصنع'}</div>
          <div className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded inline-block">
            {issuerJobTitle || 'مسؤول الحركة والتسليم'}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {includeStampAndSignature ? (
            <>
              <div className="flex flex-col items-center justify-center min-w-[120px] min-h-[80px]">
                {showSignatureImg ? (
                  <img
                    src={resolveStorageAssetUrl(issuerSignature)}
                    crossOrigin="anonymous"
                    alt="توقيع المصنع"
                    className="max-h-20 max-w-[140px] object-contain relative z-20"
                  />
                ) : (
                  <div className="border-b-2 border-slate-800 w-32 mb-1 text-center pt-6">
                    <span className="text-[10px] text-slate-400">التوقيع</span>
                  </div>
                )}
              </div>
              {issuerStamp && (
                <div className="w-24 h-24 flex items-center justify-center shrink-0">
                  {showStampImg ? (
                    <img
                      src={resolveStorageAssetUrl(issuerStamp)}
                      crossOrigin="anonymous"
                      alt="ختم المصنع"
                      className="w-full h-full object-contain pointer-events-none select-none z-10 opacity-90"
                      style={{ mixBlendMode: 'multiply', transform: 'rotate(-5deg)' }}
                    />
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="min-w-[120px] min-h-[80px]" aria-hidden="true" />
              <div className="w-24 h-24 shrink-0" aria-hidden="true" />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
