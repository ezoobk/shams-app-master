import React from 'react';
import { resolveAttachmentSource } from '../../api/storageApi';
import type { TenantProfile } from '../../api/onboardingApi';
import { useAuth } from '../../context/AuthContext';
import type { AppSettings, PrintHeaderConfig, PrintHeaderItem, PrintHeaderMode } from '../../types/index';
import { resolvePrintHeaderConfig, sanitizePrintHeaderConfig } from './printHeader';

export interface CompanyPrintHeaderProps {
  appSettings: Partial<AppSettings>;
  mode?: PrintHeaderMode;
  showDividerOverride?: boolean;
  className?: string;
  tenantProfile?: Partial<TenantProfile> | null;
  configOverride?: PrintHeaderConfig;
}

function renderHeaderItem(item: PrintHeaderItem, isCompactOrHr: boolean): React.ReactNode {
  if (item.type === 'image') {
    const imgSrc = resolveAttachmentSource({
      url: item.url,
      data: item.value,
      storageKey: item.storageKey,
    });
    if (!imgSrc) return null;
    return (
      <div
        key={item.id}
        className={`flex ${
          item.align === 'center' ? 'justify-center' : item.align === 'end' ? 'justify-end' : 'justify-start'
        }`}
      >
        <img
          src={imgSrc}
          crossOrigin="anonymous"
          alt={item.label || 'Header Image'}
          className={isCompactOrHr ? 'max-h-14 w-auto object-contain' : 'max-h-20 w-auto object-contain'}
        />
      </div>
    );
  }

  const textValue = item.value.trim();
  if (!textValue) return null;
  const scaledSize = isCompactOrHr ? Math.max(8, Math.round(item.fontSizePx * 0.92)) : item.fontSizePx;

  return (
    <div
      key={item.id}
      dir={item.dir}
      className={`leading-snug whitespace-pre-wrap ${
        item.align === 'center' ? 'text-center' : item.align === 'end' ? 'text-left' : 'text-right'
      }`}
      style={{
        color: item.color,
        fontSize: `${scaledSize}px`,
        fontWeight: item.bold ? 700 : 400,
      }}
    >
      {item.label ? <span className="opacity-80">{item.label}: </span> : null}
      <span>{textValue}</span>
    </div>
  );
}

/**
 * Unified, tenant-neutral A4 print header supporting standard/compact/hr modes,
 * preprinted letterhead margin reservation, flexible header items, and zero Base64.
 */
export const CompanyPrintHeader: React.FC<CompanyPrintHeaderProps> = ({
  appSettings,
  mode,
  showDividerOverride,
  className = '',
  tenantProfile,
  configOverride,
}) => {
  const authCtx = useAuth();
  const effectiveTenant = tenantProfile ?? authCtx?.tenantProfile ?? null;
  const config = configOverride
    ? sanitizePrintHeaderConfig(configOverride)
    : resolvePrintHeaderConfig(appSettings, effectiveTenant);

  if (config.hideHeaderForPreprinted) {
    return (
      <div
        style={{ height: `${config.preprintedTopMarginMm}mm` }}
        aria-hidden="true"
        data-preprinted-spacer="true"
      />
    );
  }

  const effectiveMode = mode || config.defaultMode || 'standard';
  const isCompactOrHr = effectiveMode === 'compact' || effectiveMode === 'hr';
  const showDivider = showDividerOverride !== undefined ? showDividerOverride : config.showDivider;

  const visibleItems = config.items.filter((item) => {
    if (!item.visible) return false;
    if (effectiveMode === 'hr') {
      return item.id === 'company-ar' || item.id === 'company-en' || item.type === 'image' || item.bold;
    }
    return true;
  });

  const startItems = visibleItems.filter((i) => i.align === 'start');
  const centerItems = visibleItems.filter((i) => i.align === 'center');
  const endItems = visibleItems.filter((i) => i.align === 'end');

  const logoSrc = resolveAttachmentSource({
    url: appSettings.logoBase64,
    data: appSettings.logoBase64,
  });

  const logoElement = logoSrc ? (
    <div className="flex-shrink-0 flex items-center justify-center">
      <img
        src={logoSrc}
        crossOrigin="anonymous"
        alt={appSettings.companyNameAr || effectiveTenant?.name || 'Company Logo'}
        className={isCompactOrHr ? 'h-20 w-auto object-contain' : 'h-28 w-auto object-contain'}
        style={{
          maxHeight: isCompactOrHr ? '5rem' : '7rem',
          maxWidth: '16rem',
          objectFit: 'contain',
        }}
      />
    </div>
  ) : null;

  const spacingClass = isCompactOrHr ? 'pb-3 mb-4 mt-2' : 'pb-5 mb-6 mt-4';
  const borderClass = showDivider ? 'border-b-2 border-slate-800' : '';

  return (
    <header className={`${spacingClass} ${borderClass} ${className}`}>
      <div className="flex justify-between items-center gap-6">
        <div className="flex-1 flex items-center gap-4 min-w-0">
          {config.logoPosition === 'start' && logoElement}
          <div className="flex-1 space-y-1 min-w-0">
            {startItems.map((item) => renderHeaderItem(item, isCompactOrHr))}
          </div>
        </div>

        {(config.logoPosition === 'center' || centerItems.length > 0) && (
          <div className="flex flex-col items-center justify-center gap-1.5 flex-shrink-0">
            {config.logoPosition === 'center' && logoElement}
            {centerItems.map((item) => renderHeaderItem(item, isCompactOrHr))}
          </div>
        )}

        <div className="flex-1 flex items-center justify-end gap-4 min-w-0">
          <div className="flex-1 space-y-1 min-w-0">
            {endItems.map((item) => renderHeaderItem(item, isCompactOrHr))}
          </div>
          {config.logoPosition === 'end' && logoElement}
        </div>
      </div>
    </header>
  );
};
