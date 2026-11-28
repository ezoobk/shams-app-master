import React, { createContext, useContext } from 'react';
import {
  useDatabaseCollection,
  type CollectionSetter,
  type CollectionUpdateOptions,
} from '../hooks/useDatabaseCollection';
import type { ApiResult } from '../api/client';
import type { PurchaseInvoice } from '../types';

interface PurchasesContextType {
  purchaseInvoices: PurchaseInvoice[];
  setPurchaseInvoices: (
    invoices: PurchaseInvoice[] | ((prev: PurchaseInvoice[]) => PurchaseInvoice[]),
    options?: CollectionUpdateOptions
  ) => Promise<ApiResult>;
}

const PurchasesContext = createContext<PurchasesContextType | undefined>(undefined);

export const PurchasesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [purchaseInvoices, setPurchaseInvoices] = useDatabaseCollection<PurchaseInvoice>('purchase_invoices', []);

  const updatePurchaseInvoices: CollectionSetter<PurchaseInvoice> = (invoices, options) =>
    setPurchaseInvoices(invoices, options);

  return (
    <PurchasesContext.Provider value={{ purchaseInvoices, setPurchaseInvoices: updatePurchaseInvoices }}>
      {children}
    </PurchasesContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const usePurchases = () => {
  const context = useContext(PurchasesContext);
  if (context === undefined) {
    throw new Error('usePurchases must be used within a PurchasesProvider');
  }
  return context;
};
