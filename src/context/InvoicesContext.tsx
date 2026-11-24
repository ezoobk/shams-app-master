import React, { createContext, useContext } from 'react';
import { useDatabaseCollection } from '../hooks/useDatabaseCollection';
import type { Invoice } from '../types';

interface InvoicesContextType {
  invoices: Invoice[];
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  deletedInvoices: Invoice[];
  setDeletedInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
}

const InvoicesContext = createContext<InvoicesContextType | undefined>(undefined);

export const InvoicesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [invoices, setInvoices] = useDatabaseCollection<Invoice>('invoices', []);
  const [deletedInvoices, setDeletedInvoices] = useDatabaseCollection<Invoice>('deleted_invoices', []);

  return (
    <InvoicesContext.Provider value={{ invoices, setInvoices, deletedInvoices, setDeletedInvoices }}>
      {children}
    </InvoicesContext.Provider>
  );
};

export const useInvoices = () => {
  const context = useContext(InvoicesContext);
  if (context === undefined) {
    throw new Error('useInvoices must be used within a InvoicesProvider');
  }
  return context;
};
