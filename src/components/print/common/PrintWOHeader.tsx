import React from 'react';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import type { AppSettings } from '../../../types/index';

export interface PrintWOHeaderProps {
  appSettings: AppSettings;
}

export const PrintWOHeader: React.FC<PrintWOHeaderProps> = ({ appSettings }) => (
  <CompanyPrintHeader appSettings={appSettings} mode="compact" />
);
