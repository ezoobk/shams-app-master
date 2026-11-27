import type { Invoice } from '../../../types';

export interface InvoiceEditorViewProps {
  editingInvoice: Invoice;
  setEditingInvoice: (inv: Invoice | null) => void;
  setViewState: (state: string, targetTab?: string) => void;
  setActiveTab?: (tab: string) => void;
}

export interface NewInvoiceCustomerForm {
  name: string;
  phone: string;
  notes: string;
}

export type InvoiceClauseModalType = 'notes' | 'terms' | null;
export type InvoiceItemPickerType = 'materials' | 'estimatesOrProducts' | null;

export interface InvoiceTotalsResult {
  subtotal: number;
  discount: number;
  netTotal: number;
}
