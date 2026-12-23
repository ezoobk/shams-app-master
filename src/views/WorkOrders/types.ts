import type { WorkOrder, Invoice, ShippingOrder, WorkOrderSectionStatus, EstimateMaterial } from '../../types';

export interface TechInvoiceInfo {
  id: string;
  date?: string;
  specialty: string;
  technicianName: string;
}

export interface ItemStatusResult {
  inv: Invoice | undefined;
  so: ShippingOrder | undefined;
  mfgStatus: string;
  saleStatus: string;
  shippingStatus: string;
  techInvoices: TechInvoiceInfo[];
}

export interface FlattenedWorkOrderItem {
  serialNumber: string;
  desc?: string;
  chassis?: string;
  length?: number | string;
  width?: number | string;
  height?: number | string;
  cost?: number;
  totalCost?: number;
  sellPrice?: number;
  notes?: string;
  status?: string;
  mfgStatus?: string;
  shippingStatus?: string;
  completedAt?: string;
  completionDays?: number;
  sectionStatuses?: WorkOrderSectionStatus[];
  /** Own section list of a product (its estimate was limited to some sections). */
  sectionIds?: string[] | null;
  attachments?: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }>;
  materials?: EstimateMaterial[];
  _woId: string;
  _woDate?: string;
  _wo: WorkOrder;
  _inv?: Invoice;
  _so?: ShippingOrder;
  _mfgStatus?: string;
  _saleStatus?: string;
  _shippingStatus?: string;
  _techInvoices?: TechInvoiceInfo[];
}

export interface WorkOrderSortConfig {
  key: string;
  direction: 'asc' | 'desc';
}

export interface LegacyWorkOrderRow {
  id: number;
  serialNumber: string;
  desc: string;
  chassis: string;
  length: string;
  width: string;
  height: string;
  sellPrice: string;
  mfgStatus: string;
  isSold: boolean;
  customerName: string;
}

export interface ShippingAttachmentItem {
  name: string;
  type: string;
  data: string;
}

export interface WorkOrderPrintPromptData {
  wo: WorkOrder;
  attachments: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }>;
}
