import React from 'react';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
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
}) => (
  <CompanyPrintHeader
    appSettings={appSettings}
    mode={isHR ? 'hr' : undefined}
    showDividerOverride={showBorder}
    className={className}
  />
);
