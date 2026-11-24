import type { PurchaseInvoice, PurchaseItem, Supplier } from '../../types';

export type PurchasesViewMode = 'card' | 'table';

export type PurchasesSortBy = 'date' | 'date_asc' | 'total' | 'total_asc' | 'user';

export type PurchasesFilterStatus = '' | 'completed' | 'draft';

export interface PurchasesFilterState {
  searchTerm: string;
  filterSupplier: string;
  filterUser: string;
  filterStatus: PurchasesFilterStatus;
  sortBy: PurchasesSortBy;
}

export interface AttachmentFile {
  name: string;
  type: string;
  data: string;
}

export interface PurchaseItemDraft extends PurchaseItem {
  id: string;
  itemName: string;
  qty: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
}
