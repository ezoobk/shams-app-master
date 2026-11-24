import type {
  Invoice,
  InvoiceItem,
  InvoiceCreator,
  ShippingOrder,
  ShippingOrderItem,
  ShippingOrderDriver,
  ShippingOrderIssuedBy,
  WorkOrder,
  WorkOrderItem,
  Customer,
  Letter,
} from '../../types';

export type {
  Invoice,
  InvoiceItem,
  InvoiceCreator,
  ShippingOrder,
  ShippingOrderItem,
  ShippingOrderDriver,
  ShippingOrderIssuedBy,
  WorkOrder,
  WorkOrderItem,
  Customer,
  Letter,
};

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
