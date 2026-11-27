import React, { useEffect, useState } from 'react';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import { getCompanyInitial } from '../../hooks/useUIPreferences';

export interface TenantBrandBadgeProps {
  logoPath?: string | null;
  companyName?: string | null;
  size?: 'sm' | 'md';
}

/**
 * Neutral tenant logo or initial badge for Sidebar and Header.
 * Never falls back to shamsLogo.png.
 */
export const TenantBrandBadge: React.FC<TenantBrandBadgeProps> = ({
  logoPath,
  companyName,
  size = 'md',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedUrl = logoPath ? resolveStorageAssetUrl(logoPath) : '';

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  const boxClass = size === 'sm' ? 'w-7 h-7 text-xs rounded-lg' : 'w-8 h-8 text-sm rounded-xl';

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={companyName || 'Company Logo'}
        onError={() => setImgFailed(true)}
        className={`${boxClass} object-contain bg-white/95 p-0.5 shrink-0 border border-slate-700/60`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${boxClass} bg-brand-primary text-white font-black flex items-center justify-center shrink-0 shadow-xs`}
    >
      {getCompanyInitial(companyName)}
    </span>
  );
};
