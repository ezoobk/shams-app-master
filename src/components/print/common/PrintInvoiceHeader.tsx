import React from 'react';
import { PrintCompanyHeader } from './PrintCompanyHeader';
import type { AppSettings } from '../../../types/index';

export interface PrintInvoiceHeaderProps {
  docId: string;
  date: string;
  customer?: string;
  type: string;
  appSettings: AppSettings;
}

export const PrintInvoiceHeader: React.FC<PrintInvoiceHeaderProps> = ({
  docId,
  date,
  customer,
  type,
  appSettings,
}) => (
  <div className="border-b-2 border-slate-800 pb-6 mb-8 mt-4">
    <PrintCompanyHeader appSettings={appSettings} showBorder={false} />

    <div className="flex justify-between items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mt-4">
      <div>
        <h1 className="text-2xl font-black text-slate-900 mb-2">
          {type === 'إنتاجية' ? 'فاتورة مستحقات إنتاجية (أعمال فنيين)' : `فاتورة ${type}`}
        </h1>
        <div className="text-lg text-slate-700">
          رقم المستند: <span className="font-mono font-bold text-slate-900">{docId}</span>
        </div>
        <div className="text-lg text-slate-700">
          التاريخ: <span className="font-semibold text-slate-900">{new Date(date).toLocaleDateString('ar-LY')}</span>
        </div>
      </div>
      {customer && (
        <div className="text-left">
          <div className="text-lg text-slate-700 mb-1">
            {type === 'إنتاجية' ? 'السيد الفني / ' : 'السادة / '}
            <span className="font-bold text-xl text-slate-900">{customer}</span>
            {type === 'إنتاجية' ? ' المحترم' : ' المحترمين'}
          </div>
        </div>
      )}
    </div>
  </div>
);
