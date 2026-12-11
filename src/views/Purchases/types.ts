import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import type { PurchaseItem } from '../../types';
import type { PaymentStatus } from '../../config/payments';

export type PurchasesViewMode = ResponsiveViewMode;

export type PurchasesSortBy = 'date' | 'date_asc' | 'total' | 'total_asc' | 'user';

export type PurchasesFilterStatus = '' | 'completed' | 'draft';

export type PurchasesFilterPaymentStatus = '' | PaymentStatus;

export interface PurchasesFilterState {
  searchTerm: string;
  filterSupplier: string;
  filterUser: string;
  filterStatus: PurchasesFilterStatus;
  filterPaymentStatus: PurchasesFilterPaymentStatus;
  sortBy: PurchasesSortBy;
}

export interface AttachmentFile {
  name: string;
  type: string;
  data?: string;
  url?: string;
  storageKey?: string;
  hasData?: boolean;
  size?: number;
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
