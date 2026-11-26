import React from 'react';
import shamsLogo from '../../../assets/shamsLogo.png';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings } from '../../../types/index';

export interface PrintWOHeaderProps {
  appSettings: AppSettings;
}

export const PrintWOHeader: React.FC<PrintWOHeaderProps> = ({ appSettings }) => (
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
);
