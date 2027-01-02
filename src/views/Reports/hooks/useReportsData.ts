import { batchQtyOf, isBatchLine, readyQtyOf, soldQtyBySerial } from '../../../config/productionBatch';
import { useMemo, useState } from 'react';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { useAuth } from '../../../context/AuthContext';
import { useInvoices } from '../../../context/InvoicesContext';
import { usePurchases } from '../../../context/PurchasesContext';
import { useWorkOrders } from '../../../context/WorkOrdersContext';
import { useEstimates } from '../../../context/EstimatesContext';
import { useMaterials } from '../../../context/MaterialsContext';
import { useShippingOrders } from '../../../context/ShippingOrdersContext';
import { useDrivers } from '../../../context/DriversContext';
import { useHR } from '../../../context/HRContext';
import { useAuditLog, logAudit } from '../../../context/AuditLogContext';
import { calculateDurationDays } from '../../../utils/formatters';
import {
  type DatePreset,
  buildMonthlyFinancialSeries,
  exportMultiSheetExcel,
  getItemLeadTimeDays,
  getPresetDates,
  getSafeAmount,
  isWithinDateRange,
} from '../reportUtils';

/** Aggregates contexts, date range state, view mode, executive metrics, and Excel export for ReportsView. */
export function useReportsData() {
  const { hasPermission } = useAuth();
  const canViewFinancials = hasPermission('reports', 'view_financials');
  const canExport = hasPermission('reports', 'export');

  const { invoices, deletedInvoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();
  const { workOrders } = useWorkOrders();
  const { estimates, estimateCategories } = useEstimates();
  const { worksOf } = useMaterials();
  const { shippingOrders } = useShippingOrders();
  const { drivers } = useDrivers();
  const { employees, payrollRecords, transactions, leaves, settlements } = useHR();
  const { logs: auditLogs } = useAuditLog();

  const [subTab, setSubTab] = useLocalStorage<string>('shams_reports_subtab', 'executive');
  const [viewMode, setViewMode] = useResponsiveViewMode('reports_viewMode', 'table');
  const [preset, setPreset] = useState<DatePreset>('this_year');
  const initialDates = useMemo(() => getPresetDates('this_year'), []);
  const [startDate, setStartDate] = useState<string>(initialDates.startDate);
  const [endDate, setEndDate] = useState<string>(initialDates.endDate);

  const handlePresetChange = (nextPreset: DatePreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const range = getPresetDates(nextPreset);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  };

  const executiveMetrics = useMemo(() => {
    const filteredInv = (invoices || []).filter(inv => inv && isWithinDateRange(inv.date, startDate, endDate));
    const finalInvs = filteredInv.filter(inv => inv.type === 'نهائية');
    const prelimInvs = filteredInv.filter(inv => inv.type === 'مبدئية');
    const prodInvs = filteredInv.filter(inv => inv.type === 'إنتاجية');
    const filteredDeleted = (deletedInvoices || []).filter(inv => inv && isWithinDateRange(inv.date, startDate, endDate));

    const totalSales = finalInvs.reduce((s, i) => s + getSafeAmount(i, ['netTotal', 'total', 'totalAmount']), 0);
    const totalDiscounts = finalInvs.reduce((s, i) => s + Number(i.discount || 0), 0);
    const preliminaryTotal = prelimInvs.reduce((s, i) => s + getSafeAmount(i, ['netTotal', 'total', 'totalAmount']), 0);
    const totalProductivityCost = prodInvs.reduce((s, i) => s + getSafeAmount(i, ['netTotal', 'total', 'totalAmount']), 0);

    const filteredPurchases = (purchaseInvoices || []).filter(p => p && isWithinDateRange(p.date, startDate, endDate));
    const completedPurchases = filteredPurchases.filter(p => p.status !== 'draft');
    const draftPurchases = filteredPurchases.filter(p => p.status === 'draft');
    const totalPurchases = completedPurchases.reduce((s, p) => s + getSafeAmount(p, ['netTotal', 'total']), 0);

    const filteredPayrolls = (payrollRecords || []).filter(pr => pr && pr.month && isWithinDateRange(`${pr.month}-01`, startDate, endDate));
    const filteredSettlements = (settlements || []).filter(st => st && isWithinDateRange(st.settlementDate || st.payoutDate, startDate, endDate));
    const totalPayrollAndSettlements =
      filteredPayrolls.reduce((s, p) => s + Number(p.totalNet || 0), 0) +
      filteredSettlements.reduce((s, st) => s + Number(st.netPayable || 0), 0);

    const netOperatingCashFlow = totalSales - (totalPurchases + totalPayrollAndSettlements + totalProductivityCost);

    const soldSNs = new Set<string>();
    (invoices || [])
      .filter(inv => inv && inv.type === 'نهائية' && Array.isArray(inv.items))
      .forEach(inv => {
        inv.items.forEach((it) => {
          if (it.serialNumber) soldSNs.add(String(it.serialNumber).trim());
          if (Array.isArray(it.serialNumbers)) {
            it.serialNumbers.forEach((sn: string) => { if (sn) soldSNs.add(String(sn).trim()); });
          }
        });
      });

    const soldPieces = soldQtyBySerial(invoices || []);
    let readyUnsoldCount = 0;
    let inProgressWorkOrdersCount = 0;
    const leadTimes: number[] = [];
    const secDurations = new Map<string, { name: string; sum: number; count: number }>();

    const worksOfMap = new Map<string, string>();
    (worksOf || []).forEach(w => { if (w?.id) worksOfMap.set(String(w.id), w.name); });

    (workOrders || []).forEach(wo => {
      if (!wo || !isWithinDateRange(wo.date, startDate, endDate)) return;
      (wo.items || []).forEach((it) => {
        const mfg = it.mfgStatus || (it.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع');
        const sn = it.serialNumber ? String(it.serialNumber).trim() : '';
        const isSold = it.status === 'مباع' || (sn !== '' && soldSNs.has(sn));
        if (isBatchLine(it)) {
          // A batch counts by its pieces; its lead time is that of the whole batch.
          const ready = readyQtyOf(it);
          readyUnsoldCount += Math.max(0, ready - (soldPieces.get(sn) ?? 0));
          inProgressWorkOrdersCount += batchQtyOf(it) - ready;
          const lt = mfg === 'جاهز' ? getItemLeadTimeDays(wo.date, it) : null;
          if (lt !== null) leadTimes.push(lt);
        } else if (mfg === 'جاهز') {
          const lt = getItemLeadTimeDays(wo.date, it);
          if (lt !== null) leadTimes.push(lt);
          if (!isSold) readyUnsoldCount++;
        } else {
          inProgressWorkOrdersCount++;
        }

        if (Array.isArray(it.sectionStatuses)) {
          it.sectionStatuses.forEach((sec) => {
            if (!sec?.isCompleted) return;
            const key = String(sec.sectionId || sec.sectionName || '');
            if (!key) return;
            const name = worksOfMap.get(key) || sec.sectionName || key;
            let dur = typeof sec.durationDays === 'number' ? sec.durationDays : null;
            if (dur === null && wo.date && sec.completedAt) {
              dur = calculateDurationDays(wo.date, sec.completedAt);
            }
            if (dur !== null && !isNaN(dur)) {
              const cur = secDurations.get(key) || { name, sum: 0, count: 0 };
              cur.sum += dur;
              cur.count += 1;
              secDurations.set(key, cur);
            }
          });
        }
      });
    });

    const avgCompletionDays = leadTimes.length > 0
      ? leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length
      : null;

    let bottleneckSectionName: string | null = null;
    let bottleneckAvgDays: number | null = null;
    secDurations.forEach(v => {
      const avg = v.count > 0 ? v.sum / v.count : 0;
      if (bottleneckAvgDays === null || avg > bottleneckAvgDays) {
        bottleneckAvgDays = avg;
        bottleneckSectionName = v.name;
      }
    });

    const monthlySeries = buildMonthlyFinancialSeries({
      invoices,
      purchaseInvoices,
      payrollRecords,
      settlements,
      startDate,
      endDate,
    });

    return {
      totalSales,
      finalInvoicesCount: finalInvs.length,
      preliminaryInvoicesCount: prelimInvs.length,
      preliminaryTotal,
      totalPurchases,
      purchasesCount: completedPurchases.length,
      draftPurchasesCount: draftPurchases.length,
      totalPayrollAndSettlements,
      totalProductivityCost,
      netOperatingCashFlow,
      totalDiscounts,
      deletedInvoicesCount: filteredDeleted.length,
      readyUnsoldCount,
      inProgressWorkOrdersCount,
      avgCompletionDays,
      bottleneckSectionName,
      bottleneckAvgDays,
      monthlySeries,
    };
  }, [invoices, deletedInvoices, purchaseInvoices, payrollRecords, settlements, workOrders, worksOf, startDate, endDate]);

  const handleExportAll = () => {
    if (!canExport) return;

    const monthlyRows = canViewFinancials
      ? executiveMetrics.monthlySeries.map(m => ({
          'الشهر': m.label,
          'المبيعات النهائية': m.sales,
          'المشتريات المعتمدة': m.purchases,
          'الرواتب والمخالصات': m.payroll,
          'إنتاجية الفنيين': m.productivity,
          'إجمالي المصروفات': m.totalExpenses,
          'صافي التدفق': m.netCashFlow,
        }))
      : [];

    const invoiceRows = (invoices || [])
      .filter(inv => inv && isWithinDateRange(inv.date, startDate, endDate))
      .map(inv => ({
        'رقم الفاتورة': inv.id,
        'التاريخ': inv.date,
        'النوع': inv.type,
        'العميل / الفني': inv.customerName || '--',
        ...(canViewFinancials ? {
          'الإجمالي': getSafeAmount(inv, ['total']),
          'الخصم': Number(inv.discount || 0),
          'الصافي': getSafeAmount(inv, ['netTotal', 'total']),
        } : {}),
        'عدد البنود': Array.isArray(inv.items) ? inv.items.length : 0,
      }));

    const purchaseRows = (purchaseInvoices || [])
      .filter(p => p && isWithinDateRange(p.date, startDate, endDate))
      .map(p => ({
        'المعرف': p.id,
        'التاريخ': p.date,
        'المورد': p.supplierName || '--',
        'الحالة': p.status === 'draft' ? 'مسودة' : 'معتمدة',
        ...(canViewFinancials ? {
          'الصافي': getSafeAmount(p, ['netTotal', 'total']),
          'الخصم': Number(p.discount || 0),
        } : {}),
        'عدد الأصناف': Array.isArray(p.items) ? p.items.length : 0,
      }));

    const soldPieces = soldQtyBySerial(invoices || []);
    const woRows: Record<string, unknown>[] = [];
    (workOrders || [])
      .filter(wo => wo && isWithinDateRange(wo.date, startDate, endDate))
      .forEach(wo => {
        (wo.items || []).forEach((it) => {
          woRows.push({
            'أمر التصنيع': wo.id,
            'تاريخ البدء': wo.date,
            'الرقم التسلسلي': it.serialNumber || '--',
            'الوصف': it.desc || '--',
            'حالة التصنيع': it.mfgStatus || it.status || 'قيد التصنيع',
            'الكمية': batchQtyOf(it),
            'الجاهز': readyQtyOf(it),
            'حالة البيع': isBatchLine(it)
              ? `مباع ${soldPieces.get(it.serialNumber) ?? 0} من ${batchQtyOf(it)}`
              : it.status === 'مباع' ? 'مباع' : 'غير مباع',
            'مدة الإنجاز (أيام)': getItemLeadTimeDays(wo.date, it) ?? '--',
          });
        });
      });

    exportMultiSheetExcel('تقرير_الأداء_الشامل', [
      { sheetName: 'التدفق الشهري', rows: monthlyRows },
      { sheetName: 'فواتير الصادر والإنتاجية', rows: invoiceRows },
      { sheetName: 'فواتير المشتريات', rows: purchaseRows },
      { sheetName: 'أوامر التصنيع', rows: woRows },
    ]);

    logAudit({
      actionType: 'export',
      entityType: 'التقارير والأداء',
      title: 'تصدير تقرير الأداء الشامل (Excel)',
      details: `الفترة: ${startDate || 'البداية'} إلى ${endDate || 'الآن'}`,
    });
  };

  return {
    canViewFinancials,
    canExport,
    invoices,
    deletedInvoices,
    purchaseInvoices,
    workOrders,
    estimates,
    estimateCategories,
    worksOf,
    shippingOrders,
    drivers,
    employees,
    payrollRecords,
    transactions,
    leaves,
    settlements,
    auditLogs,
    subTab,
    setSubTab,
    viewMode,
    setViewMode,
    preset,
    setPreset,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    handlePresetChange,
    executiveMetrics,
    handleExportAll,
  };
}
