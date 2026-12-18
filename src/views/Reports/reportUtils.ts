import * as XLSX from 'xlsx';
import { calculateDurationDays, parseDateSafely } from '../../utils/formatters';
import type {
  HREndOfServiceSettlement,
  HRPayrollRecord,
  Invoice,
  PurchaseInvoice,
  WorkOrder,
  WorkOrderItem,
  WorkOrderSectionStatus,
} from '../../types';

export type DatePreset = 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'all' | 'custom';

export interface DateRangeFilter {
  preset: DatePreset;
  startDate: string; // YYYY-MM-DD or ''
  endDate: string;   // YYYY-MM-DD or ''
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const toISODate = (d: Date): string => {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

export const getPresetDates = (preset: DatePreset): { startDate: string; endDate: string } => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (preset) {
    case 'this_month': {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }
    case 'last_month': {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }
    case 'this_quarter': {
      const qStartMonth = Math.floor(m / 3) * 3;
      const start = new Date(y, qStartMonth, 1);
      const end = new Date(y, qStartMonth + 3, 0);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }
    case 'this_year': {
      return { startDate: `${y}-01-01`, endDate: `${y}-12-31` };
    }
    case 'all':
    default:
      return { startDate: '', endDate: '' };
  }
};

export const getSafeAmount = (obj: object | null | undefined, keys: string[] = ['netTotal', 'total', 'totalAmount', 'amount']): number => {
  if (!obj) return 0;
  const entries = Object.entries(obj);
  for (const k of keys) {
    const match = entries.find(([prop]) => prop === k);
    const val = match?.[1];
    if (val !== undefined && val !== null && val !== '') {
      const n = Number(val);
      if (!isNaN(n)) return n;
    }
  }
  return 0;
};

export const extractDateObj = (val: string | number | Date | null | undefined): Date | null => {
  if (!val) return null;
  const d = parseDateSafely(val);
  if (d.getTime() <= 0 || d.getFullYear() < 2000 || d.getFullYear() > 2100) return null;
  return d;
};

export const isWithinDateRange = (dateVal: string | number | Date | null | undefined, startDate: string, endDate: string): boolean => {
  if (!startDate && !endDate) return true;
  const d = extractDateObj(dateVal);
  if (!d) return false;
  const iso = toISODate(d);
  if (startDate && iso < startDate) return false;
  if (endDate && iso > endDate) return false;
  return true;
};

export const getMonthKey = (dateVal: string | number | Date | null | undefined): string | null => {
  if (typeof dateVal === 'string' && /^\d{4}-\d{2}/.test(dateVal.trim())) {
    return dateVal.trim().slice(0, 7);
  }
  const d = extractDateObj(dateVal);
  if (!d) return null;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};

const ARABIC_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export const formatMonthLabel = (ym: string): string => {
  const m = ym.match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const monthIdx = Number(m[2]) - 1;
  return `${ARABIC_MONTHS[monthIdx] || m[2]} ${m[1]}`;
};

export interface MonthlySeriesPoint {
  month: string;
  label: string;
  sales: number;
  purchases: number;
  payroll: number;
  productivity: number;
  totalExpenses: number;
  netCashFlow: number;
}

export const buildMonthlyFinancialSeries = (params: {
  invoices: Invoice[];
  purchaseInvoices: PurchaseInvoice[];
  payrollRecords: HRPayrollRecord[];
  settlements: HREndOfServiceSettlement[];
  startDate: string;
  endDate: string;
}): MonthlySeriesPoint[] => {
  const map = new Map<string, MonthlySeriesPoint>();
  const ensure = (ym: string): MonthlySeriesPoint => {
    let entry = map.get(ym);
    if (!entry) {
      entry = {
        month: ym,
        label: formatMonthLabel(ym),
        sales: 0,
        purchases: 0,
        payroll: 0,
        productivity: 0,
        totalExpenses: 0,
        netCashFlow: 0
      };
      map.set(ym, entry);
    }
    return entry;
  };

  (params.invoices || []).forEach(inv => {
    if (!inv || !isWithinDateRange(inv.date, params.startDate, params.endDate)) return;
    const ym = getMonthKey(inv.date);
    if (!ym) return;
    const amt = getSafeAmount(inv, ['netTotal', 'total', 'totalAmount']);
    if (inv.type === 'نهائية') {
      ensure(ym).sales += amt;
    } else if (inv.type === 'إنتاجية') {
      ensure(ym).productivity += amt;
    }
  });

  (params.purchaseInvoices || []).forEach(pinv => {
    if (!pinv || pinv.status === 'draft') return;
    if (!isWithinDateRange(pinv.date, params.startDate, params.endDate)) return;
    const ym = getMonthKey(pinv.date);
    if (!ym) return;
    ensure(ym).purchases += getSafeAmount(pinv, ['netTotal', 'total']);
  });

  (params.payrollRecords || []).forEach(pr => {
    if (!pr || !pr.month) return;
    const prDate = `${pr.month}-01`;
    if (!isWithinDateRange(prDate, params.startDate, params.endDate)) return;
    ensure(pr.month).payroll += Number(pr.totalNet || 0);
  });

  (params.settlements || []).forEach(st => {
    if (!st) return;
    const d = st.settlementDate || st.payoutDate;
    if (!isWithinDateRange(d, params.startDate, params.endDate)) return;
    const ym = st.month || getMonthKey(d);
    if (!ym) return;
    ensure(ym).payroll += Number(st.netPayable || 0);
  });

  return Array.from(map.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(p => {
      const totalExpenses = p.purchases + p.payroll + p.productivity;
      return {
        ...p,
        totalExpenses,
        netCashFlow: p.sales - totalExpenses
      };
    });
};

export const getWorkOrderItemCompletionDate = (item: WorkOrderItem | null | undefined): string | null => {
  if (!item) return null;
  if (Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0) {
    const dates = item.sectionStatuses
      .filter((s): s is WorkOrderSectionStatus & { completedAt: string } => Boolean(s?.isCompleted && s?.completedAt))
      .map((s) => ({ raw: String(s.completedAt), ts: parseDateSafely(s.completedAt).getTime() }))
      .filter((d) => d.ts > 0)
      .sort((a, b) => b.ts - a.ts);
    if (dates.length > 0) return dates[0].raw;
  }
  return item.completedAt || null;
};

export const getItemLeadTimeDays = (woDate: string | number | Date | null | undefined, item: WorkOrderItem | null | undefined): number | null => {
  if (typeof item?.completionDays === 'number' && !isNaN(item.completionDays) && item.completionDays >= 0) {
    return item.completionDays;
  }
  const endRaw = getWorkOrderItemCompletionDate(item);
  if (!woDate || !endRaw) return null;
  return calculateDurationDays(woDate, endRaw);
};

export interface ExcelSheetPayload {
  sheetName: string;
  rows: Record<string, unknown>[];
}

export const exportMultiSheetExcel = (fileNamePrefix: string, sheets: ExcelSheetPayload[]) => {
  const wb = XLSX.utils.book_new();
  let added = 0;

  sheets.forEach(({ sheetName, rows }) => {
    if (!rows || rows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    const safeName = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || `Sheet${added + 1}`;
    XLSX.utils.book_append_sheet(wb, ws, safeName);
    added++;
  });

  if (added === 0) {
    const ws = XLSX.utils.json_to_sheet([{ ملاحظة: 'لا توجد بيانات مطابقة للفترة المحددة' }]);
    XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
  }

  const stamp = toISODate(new Date());
  XLSX.writeFile(wb, `${fileNamePrefix}_${stamp}.xlsx`);
};

/** Production report template filter value for items built without a work template. */
export const NO_TEMPLATE_REPORT_FILTER = '__none__';

/**
 * Keeps only the work order items of one work template ('' keeps all, NO_TEMPLATE_REPORT_FILTER keeps
 * items without one); work orders left with no item are dropped.
 */
export function filterWorkOrdersByTemplate(workOrders: ReadonlyArray<WorkOrder>, templateFilter: string): WorkOrder[] {
  if (!templateFilter) return [...workOrders];
  const matches = (item: WorkOrderItem) =>
    templateFilter === NO_TEMPLATE_REPORT_FILTER ? !item.templateId : item.templateId === templateFilter;
  return workOrders
    .map((wo) => ({ ...wo, items: (wo.items || []).filter(matches) }))
    .filter((wo) => wo.items.length > 0);
}

export interface TemplateLeadTime {
  id: string;
  name: string;
  readyCount: number;
  inProgressCount: number;
  /** Average days from work order to ready, over ready items with a known lead time. */
  avgDays: number | null;
}

/** Per work template, how many items were made in the period and how long a ready one took on average. */
export function leadTimeByTemplate(
  workOrders: ReadonlyArray<WorkOrder>,
  templates: ReadonlyArray<{ id: string; name: string }>,
  startDate: string,
  endDate: string
): TemplateLeadTime[] {
  const rows = new Map<string, TemplateLeadTime & { sum: number; timed: number }>();
  workOrders.forEach((wo) => {
    if (!wo || !isWithinDateRange(wo.date, startDate, endDate)) return;
    (wo.items || []).forEach((item) => {
      const id = item.templateId ? String(item.templateId) : NO_TEMPLATE_REPORT_FILTER;
      const name =
        id === NO_TEMPLATE_REPORT_FILTER ? 'بدون قالب' : (templates.find((t) => t.id === id)?.name ?? 'قالب محذوف');
      const row = rows.get(id) ?? { id, name, readyCount: 0, inProgressCount: 0, avgDays: null, sum: 0, timed: 0 };
      const ready = (item.mfgStatus || (item.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع')) === 'جاهز';
      if (ready) {
        row.readyCount += 1;
        const days = getItemLeadTimeDays(wo.date, item);
        if (days !== null) {
          row.sum += days;
          row.timed += 1;
        }
      } else {
        row.inProgressCount += 1;
      }
      rows.set(id, row);
    });
  });
  return [...rows.values()]
    .map(({ sum, timed, ...row }) => ({ ...row, avgDays: timed > 0 ? sum / timed : null }))
    .sort((a, b) => (b.avgDays ?? -1) - (a.avgDays ?? -1));
}
