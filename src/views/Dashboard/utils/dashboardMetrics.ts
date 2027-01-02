import { batchQtyOf, isBatchLine, readyQtyOf, soldQtyBySerial } from '../../../config/productionBatch';
import type {
  Estimate,
  HRDayAttendanceAnalysis,
  Invoice,
  PurchaseInvoice,
  WorkOrder,
  WorkOrderItem,
} from '../../../types';
import type {
  DashboardAttendanceTodayStats,
  FinancialSummaryMetrics,
  WorkOrderSummaryMetrics,
} from '../types';

export {
  buildRecentActivities,
  filterRecentActivities,
  type BuildRecentActivitiesInput,
} from './dashboardActivities';

export interface YearExtractableItem {
  date?: string;
  createdAt?: string;
  invoiceDate?: string;
  lastUpdated?: string;
  items?: ReadonlyArray<{ id?: string | number; date?: string; createdAt?: string; lastUpdated?: string }>;
}

export function getWorkOrderItemStatus(item: WorkOrderItem): { mfgStatus: string; saleStatus: string } {
  const mfgStatus = item.mfgStatus || item.status || 'قيد التصنيع';
  const saleStatus = item.status === 'مباع' ? 'مباعة' : 'غير مباعة';
  return { mfgStatus, saleStatus };
}

export function getEntityYear(
  item: YearExtractableItem | null | undefined,
  fallbackYear: number = new Date().getFullYear()
): number {
  if (!item) return fallbackYear;
  const candidates = [
    item.date,
    item.createdAt,
    item.invoiceDate,
    item.lastUpdated,
    ...(Array.isArray(item.items) ? item.items.map((i) => i?.date || i?.createdAt || i?.lastUpdated) : []),
  ].filter((d): d is string => Boolean(d));

  for (const d of candidates) {
    const s = String(d).trim();
    if (!s) continue;
    const yyyyMatch = s.match(/^(\d{4})/);
    if (yyyyMatch) {
      const y = parseInt(yyyyMatch[1], 10);
      if (y >= 2000 && y <= 2100) return y;
    }
    const endYyyyMatch = s.match(/(\d{4})$/);
    if (endYyyyMatch) {
      const y = parseInt(endYyyyMatch[1], 10);
      if (y >= 2000 && y <= 2100) return y;
    }
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      if (y >= 2000 && y <= 2100) return y;
    }
  }
  return fallbackYear;
}

export function getWorkOrderItemCost(item: WorkOrderItem, estimates: ReadonlyArray<Estimate>): number {
  if (!item) return 0;
  if (
    item.totalCost !== undefined &&
    item.totalCost !== null &&
    !isNaN(Number(item.totalCost)) &&
    Number(item.totalCost) > 0
  ) {
    return Number(item.totalCost);
  }
  if (Array.isArray(item.materials) && item.materials.length > 0) {
    const matSum = item.materials.reduce(
      (sum: number, mat) => sum + Number(mat.qty || 0) * Number(mat.price || 0),
      0
    );
    if (!isNaN(matSum) && matSum > 0) return matSum;
  }
  if (item.cost !== undefined && item.cost !== null && !isNaN(Number(item.cost)) && Number(item.cost) > 0) {
    return Number(item.cost);
  }
  if (item.totalCost !== undefined && item.totalCost !== null && !isNaN(Number(item.totalCost))) {
    return Number(item.totalCost);
  }
  if (item.estimateId || item.id) {
    const est = (estimates || []).find((e) => e && (e.id === item.estimateId || e.id === item.id));
    if (est && est.totalCost && !isNaN(Number(est.totalCost)) && Number(est.totalCost) > 0) {
      return Number(est.totalCost);
    }
  }
  return 0;
}

export function getWorkOrderCost(
  wo: WorkOrder & { totalCost?: number; cost?: number },
  estimates: ReadonlyArray<Estimate>
): number {
  if (!wo) return 0;
  let itemsSum = 0;
  if (Array.isArray(wo.items) && wo.items.length > 0) {
    itemsSum = wo.items.reduce((sum: number, item) => sum + getWorkOrderItemCost(item, estimates) * batchQtyOf(item), 0);
  }
  if (itemsSum > 0) return itemsSum;
  if (
    wo.totalCost !== undefined &&
    wo.totalCost !== null &&
    !isNaN(Number(wo.totalCost)) &&
    Number(wo.totalCost) > 0
  ) {
    return Number(wo.totalCost);
  }
  if (wo.cost !== undefined && wo.cost !== null && !isNaN(Number(wo.cost)) && Number(wo.cost) > 0) {
    return Number(wo.cost);
  }
  return 0;
}

export function computeWorkOrderSummaryMetrics(
  workOrders: ReadonlyArray<WorkOrder>,
  estimates: ReadonlyArray<Estimate>,
  currentYear: number,
  invoices: ReadonlyArray<Invoice> = []
): WorkOrderSummaryMetrics {
  const safeWorkOrders = workOrders || [];
  const allItems = safeWorkOrders.flatMap((wo) => wo.items || []);

  // Counted in pieces: a batch has many, and each can be finished and sold on its own.
  const soldPieces = soldQtyBySerial(invoices);
  const activeWorkOrdersCount = allItems.reduce(
    (sum, item) =>
      sum +
      (isBatchLine(item)
        ? batchQtyOf(item) - readyQtyOf(item)
        : getWorkOrderItemStatus(item).mfgStatus !== 'جاهز'
          ? 1
          : 0),
    0
  );

  const readyWorkOrdersCount = allItems.reduce((sum, item) => {
    if (isBatchLine(item)) return sum + Math.max(0, readyQtyOf(item) - (soldPieces.get(item.serialNumber) ?? 0));
    const status = getWorkOrderItemStatus(item);
    return sum + (status.mfgStatus === 'جاهز' && status.saleStatus === 'غير مباعة' ? 1 : 0);
  }, 0);

  const thisYearWorkOrders = safeWorkOrders.filter(
    (wo) => getEntityYear(wo, currentYear) === currentYear
  );

  const thisYearWOTotalCost = thisYearWorkOrders.reduce(
    (total, wo) => total + getWorkOrderCost(wo, estimates || []),
    0
  );

  const thisYearWOItemsCount = thisYearWorkOrders.reduce(
    (total, wo) => total + (Array.isArray(wo.items) ? wo.items.reduce((n, item) => n + batchQtyOf(item), 0) : 0),
    0
  );

  return {
    activeWorkOrdersCount,
    readyWorkOrdersCount,
    thisYearWorkOrders,
    thisYearWOTotalCost,
    thisYearWOItemsCount,
  };
}

export function computeFinancialSummaryMetrics(
  invoices: ReadonlyArray<Invoice>,
  purchaseInvoices: ReadonlyArray<PurchaseInvoice>,
  currentYear: number
): FinancialSummaryMetrics {
  const safeInvoices = invoices || [];
  const safePurchases = purchaseInvoices || [];

  const finalInvoices = safeInvoices.filter((inv) => {
    if (!inv || inv.type !== 'نهائية') return false;
    return getEntityYear(inv, currentYear) === currentYear;
  });

  const allFinalInvoicesCount = safeInvoices.filter((inv) => inv && inv.type === 'نهائية').length;

  const finalInvoicesTotalAmount = finalInvoices.reduce((sum, inv) => {
    const val = Number(inv?.netTotal ?? inv?.total ?? inv?.totalAmount ?? 0);
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  const thisYearPurchaseInvoices = safePurchases.filter((inv) => {
    if (!inv) return false;
    return getEntityYear(inv, currentYear) === currentYear;
  });

  const totalPurchasesSum = thisYearPurchaseInvoices.reduce((sum, inv) => {
    const val = Number(inv?.netTotal ?? inv?.total ?? 0);
    return sum + (isNaN(val) ? 0 : val);
  }, 0);

  return {
    finalInvoices,
    finalInvoicesCount: finalInvoices.length,
    allFinalInvoicesCount,
    finalInvoicesTotalAmount,
    thisYearPurchaseInvoices,
    purchaseInvoicesCount: thisYearPurchaseInvoices.length,
    allPurchaseInvoicesCount: safePurchases.length,
    totalPurchasesSum,
  };
}

export function computeAttendanceTodayStats(
  analysis: ReadonlyArray<HRDayAttendanceAnalysis>
): DashboardAttendanceTodayStats {
  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;
  let singlePunch = 0;

  (analysis || []).forEach((r) => {
    if (r.status === 'present') present++;
    else if (r.status === 'late') {
      present++;
      late++;
    } else if (r.status === 'single_punch') {
      present++;
      singlePunch++;
    } else if (r.status === 'leave') leave++;
    else if (r.status === 'absent') absent++;
  });

  return {
    total: (analysis || []).length,
    present,
    late,
    absent,
    leave,
    singlePunch,
  };
}
