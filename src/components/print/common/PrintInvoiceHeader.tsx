import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useOptionalCustomers } from '../../../context/CustomersContext';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatInvoiceCustomerSalutation, resolvePrintHeaderConfig } from '../printHeader';
import type { AppSettings } from '../../../types/index';

export interface PrintInvoiceHeaderProps {
  docId: string;
  date: string;
  customer?: string;
  /** Used to find the customer's phone; invoices saved without it are matched by exact name. */
  customerId?: string;
  type: string;
  appSettings: AppSettings;
}

export const PrintInvoiceHeader: React.FC<PrintInvoiceHeaderProps> = ({
  docId,
  date,
  customer,
  customerId,
  type,
  appSettings,
}) => {
  const authCtx = useAuth();
  const headerConfig = resolvePrintHeaderConfig(appSettings, authCtx?.tenantProfile ?? null);
  const isProductivity = type === 'إنتاجية';
  const salutationText = customer
    ? formatInvoiceCustomerSalutation(customer, headerConfig.customerSalutationStyle, isProductivity)
    : '';
  const customers = useOptionalCustomers();
  const customerPhone = (() => {
    if (!headerConfig.showCustomerPhone || !customer || isProductivity) return '';
    const name = customer.trim();
    const match = customerId
      ? customers.find((c) => String(c.id) === customerId)
      : customers.find((c) => String(c.name || '').trim() === name);
    return String(match?.phone || '').trim();
  })();

  return (
    <div className="border-b-2 border-slate-800 pb-6 mb-8 mt-4">
      <CompanyPrintHeader appSettings={appSettings} mode="standard" showDividerOverride={false} />

      <div className="flex justify-between items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mt-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 mb-2">
            {isProductivity ? 'فاتورة مستحقات إنتاجية (أعمال فنيين)' : `فاتورة ${type}`}
          </h1>
          <div className="text-lg text-slate-700">
            رقم المستند: <span className="font-mono font-bold text-slate-900">{docId}</span>
          </div>
          <div className="text-lg text-slate-700">
            التاريخ: <span className="font-semibold text-slate-900">{new Date(date).toLocaleDateString('ar-LY')}</span>
          </div>
        </div>
        {salutationText && (
          <div className="text-left">
            <div className="text-xl font-bold text-slate-900 mb-1">{salutationText}</div>
            {customerPhone && (
              <div className="text-lg text-slate-700">
                رقم الهاتف: <span dir="ltr" className="font-mono font-semibold text-slate-900">{customerPhone}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
