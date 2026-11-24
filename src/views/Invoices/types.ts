export interface InvoiceItem {
  id?: string | number;
  desc?: string;
  name?: string;
  serialNumber?: string;
  sn?: string;
  chassis?: string;
  length?: string | number;
  width?: string | number;
  height?: string | number;
  unitPrice?: number;
  qty?: number;
  total?: number;
  specialty?: string;
  technicianName?: string;
  isCustom?: boolean;
  materials?: Array<{ isVisible?: boolean; [key: string]: unknown }>;
  attachments?: Array<{ name: string; type: string; size?: number; data?: string; hasData?: boolean }>;
}

export interface InvoiceCreator {
  id?: string;
  name?: string;
  displayName?: string;
  jobTitle?: string;
  signature?: string;
  stamp?: string;
}

export interface Invoice {
  id: string;
  type: 'مبدئية' | 'نهائية' | 'إنتاجية' | string;
  customerName: string;
  date: string;
  items: InvoiceItem[];
  total?: number;
  discount?: number;
  netTotal?: number;
  totalAmount?: number;
  remainingAmount?: number;
  notes?: string;
  terms?: string;
  sourceTab?: string;
  isDraft?: boolean;
  deletedAt?: string;
  createdBy?: InvoiceCreator;
  attachments?: Array<{ name: string; type: string; size?: number; data?: string }>;
}

export interface ShippingOrderItem {
  serialNumber?: string;
  sn?: string;
  desc: string;
  name?: string;
  chassis?: string;
  length?: string;
  width?: string;
  height?: string;
  contents?: string;
  customerName?: string;
  workOrderId?: string;
}

export interface ShippingOrderDriver {
  id?: string;
  name: string;
  phone?: string;
  truckNumber?: string;
  truckType?: string;
}

export interface ShippingOrderIssuedBy {
  id?: string;
  name?: string;
  jobTitle?: string;
  signature?: string;
  stamp?: string;
}

export interface ShippingOrder {
  id: string;
  _originalId?: string;
  _isNew?: boolean;
  _isCustomOrder?: boolean;
  _originalSNs?: string[];
  date: string;
  driver?: ShippingOrderDriver | null;
  driverName?: string;
  driverId?: string;
  destination: string;
  customerName: string;
  items: ShippingOrderItem[];
  attachments?: Array<{ name: string; type: string; size?: number; data?: string }>;
  issuedBy?: ShippingOrderIssuedBy;
}

export interface OutboundGeneralRecord {
  id: string;
  date: string;
  customerName: string;
  subject: string;
  original: Record<string, unknown>;
  sourceType: 'invoice' | 'tech_invoice' | 'shipping' | 'letter';
}

export interface SortConfig {
  key: string;
  direction: 'asc' | 'desc';
}

export interface AvailableFactoryProduct extends InvoiceItem {
  serialNumber: string;
  workOrderId: string;
  customerName: string;
  isReady: boolean;
  isSold: boolean;
  invoiceId?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  notes?: string;
}

export interface WorkOrderItem {
  serialNumber?: string;
  sn?: string;
  desc?: string;
  name?: string;
  chassis?: string;
  length?: string | number;
  width?: string | number;
  height?: string | number;
  status?: string;
  mfgStatus?: string;
  isSold?: boolean;
  saleStatus?: string;
  customerName?: string;
  shippingStatus?: string;
  shippingOrderId?: string;
  shippingOrderDate?: string;
  [key: string]: unknown;
}

export interface WorkOrder {
  id: string;
  customerName?: string;
  items?: WorkOrderItem[];
  [key: string]: unknown;
}

export interface AppUser {
  id: string;
  username?: string;
  displayName: string;
  jobTitle?: string;
  signature?: string;
  stamp?: string;
}

export interface NewShippingCustomerForm {
  name: string;
  phone: string;
  notes: string;
}

export type { Letter } from '../../types';
