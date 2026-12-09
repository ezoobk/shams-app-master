import type { BadgeTone } from '../../components/ui/uiClasses';
import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import type {
  AuditLogEntry,
  Estimate,
  Invoice,
  Letter,
  PurchaseInvoice,
  ShippingOrder,
  WorkOrder,
  WorkOrderItem,
} from '../../types';

export interface RecentActivityItem {
  id: string;
  date: string;
  type: string;
  category: 'workOrders' | 'invoices' | 'purchases' | 'shipping' | 'letters' | 'estimates';
  title: string;
  details?: string;
  data: WorkOrder | Invoice | PurchaseInvoice | ShippingOrder | Letter | Estimate;
  tab: string;
  subTab?: string;
}

export interface WorkOrderMovement {
  id: string;
  timestamp: string;
  actionCategory: 'create' | 'status_change' | 'sale' | 'shipping' | 'delete' | 'other';
  actionLabel: string;
  tone: BadgeTone;
  icon: LucideIcon;
  title: string;
  details?: string;
  userName?: string;
  entityId?: string;
  rawData?: AuditLogEntry | WorkOrder | WorkOrderItem | ShippingOrder | Invoice;
}

export interface DashboardViewProps {
  setActiveTab: (tab: string) => void;
  setEditingInvoice?: (inv: Partial<Invoice> | null) => void;
  setViewState?: (state: string, targetTab?: string) => void;
  setTabStates?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

export interface DashboardAttendanceTodayStats {
  total: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
  singlePunch: number;
}

export interface WorkOrderSummaryMetrics {
  activeWorkOrdersCount: number;
  readyWorkOrdersCount: number;
  thisYearWorkOrders: WorkOrder[];
  thisYearWOTotalCost: number;
  thisYearWOItemsCount: number;
}

export interface FinancialSummaryMetrics {
  finalInvoices: Invoice[];
  finalInvoicesCount: number;
  allFinalInvoicesCount: number;
  finalInvoicesTotalAmount: number;
  thisYearPurchaseInvoices: PurchaseInvoice[];
  purchaseInvoicesCount: number;
  allPurchaseInvoicesCount: number;
  totalPurchasesSum: number;
}
