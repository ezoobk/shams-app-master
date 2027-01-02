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

export type OutboundGeneralRecord =
  | {
      id: string;
      date: string;
      customerName: string;
      subject: string;
      original: Invoice;
      sourceType: 'invoice' | 'tech_invoice';
    }
  | {
      id: string;
      date: string;
      customerName: string;
      subject: string;
      original: ShippingOrder;
      sourceType: 'shipping';
    }
  | {
      id: string;
      date: string;
      customerName: string;
      subject: string;
      original: Letter;
      sourceType: 'letter';
    };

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
  /** A batch: pieces this customer can still receive. */
  availableQty?: number;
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
