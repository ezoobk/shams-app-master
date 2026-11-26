import React from 'react';
import shamsLogo from '../../../assets/shamsLogo.png';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings } from '../../../types/index';

export interface PrintCompanyHeaderProps {
  appSettings: AppSettings;
  showBorder?: boolean;
  className?: string;
  isHR?: boolean;
}

export const PrintCompanyHeader: React.FC<PrintCompanyHeaderProps> = ({
  appSettings,
  showBorder = true,
  className = '',
  isHR = false,
}) => {
  return (
    <div className={`flex justify-between items-center ${showBorder ? 'border-b-2 border-slate-800 pb-6 mb-6 mt-4' : 'mb-6'} ${className}`}>
      <div className="flex-1 text-right">
        <h2 className="text-2xl font-black text-slate-800 mb-2 leading-snug whitespace-pre-wrap">{appSettings.companyNameAr}</h2>
        {!isHR && (
          <div className="text-slate-600 font-semibold space-y-1 text-sm mt-3">
            {appSettings.address && <div>{appSettings.address}</div>}
            {appSettings.cr && <div>{appSettings.cr}</div>}
            {appSettings.phones && <div dir="ltr" className="text-right">{appSettings.phones}</div>}
          </div>
        )}
      </div>
      <div className="mx-8 flex-shrink-0">
        <img
          src={resolveStorageAssetUrl(appSettings.logoBase64) || shamsLogo}
          crossOrigin="anonymous"
          alt="Company Logo"
          className="h-28 w-auto object-contain"
          style={{ maxHeight: '7rem', maxWidth: '16rem', objectFit: 'contain' }}
        />
      </div>
      <div className="flex-1 text-left" dir="ltr">
        <h2 className="text-xl font-black text-slate-800 mb-2 leading-snug whitespace-pre-wrap">{appSettings.companyNameEn}</h2>
        {!isHR && (
          <div className="text-slate-600 font-semibold space-y-1 text-sm mt-3">
            {appSettings.email && <div>{appSettings.email}</div>}
            {appSettings.website && <div>{appSettings.website}</div>}
          </div>
        )}
      </div>
    </div>
  );
};
