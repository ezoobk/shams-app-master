import React, { useMemo, useState } from 'react';
import { FileCheck2, FileText, Percent, Trash2, Calculator } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { invoiceItemQty } from '../../utils/invoiceItemQty';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { KpiCard, HorizontalBarList, DonutBreakdownChart, EmptyReportState } from './ReportCharts';
import { getSafeAmount, isWithinDateRange } from './reportUtils';
import { CustomersPerformanceSection } from './components/CustomersPerformanceSection';
import { PartyBalancesSection } from './components/PartyBalancesSection';
import { useOptionalCustomers } from '../../context/CustomersContext';
import type { Estimate, EstimateCategory, Invoice } from '../../types';
import { SERIES_COLORS } from './chartPalette';

interface SalesCustomersTabProps {
  invoices: Invoice[];
  deletedInvoices: Invoice[];
  estimates: Estimate[];
  estimateCategories: EstimateCategory[];
  startDate: string;
  endDate: string;
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

export const SalesCustomersTab: React.FC<SalesCustomersTabProps> = ({
  invoices,
  deletedInvoices,
  estimates,
  estimateCategories,
  startDate,
  endDate,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => {
  const [customerSearch, setCustomerSearch] = useState('');

  const customers = useOptionalCustomers();

  const data = useMemo(() => {
    const filteredInv = (invoices || []).filter(inv => inv && isWithinDateRange(inv.date, startDate, endDate));
    const finalInvs = filteredInv.filter(inv => inv.type === 'نهائية');
    const prelimInvs = filteredInv.filter(inv => inv.type === 'مبدئية');
    const filteredDeleted = (deletedInvoices || []).filter(inv => inv && isWithinDateRange(inv.date, startDate, endDate));

    let finalTotal = 0;
    let finalGross = 0;
    let totalDiscounts = 0;
    let productRev = 0;
    let customRev = 0;
    let materialRev = 0;

    const customerMap = new Map<string, {
      name: string;
      invoiceCount: number;
      prelimCount: number;
      totalNet: number;
      totalDiscount: number;
      lastDate: string;
    }>();

    // One row per customer, under the name they have now, whatever their invoices were printed with.
    const nameById = new Map(customers.map(c => [c.id, c.name.trim()]));
    const customerNameOf = (inv: Invoice) =>
      (inv.customerId && nameById.get(inv.customerId)) || (inv.customerName || 'عميل غير محدد').trim();

    finalInvs.forEach(inv => {
      const net = getSafeAmount(inv, ['netTotal', 'total', 'totalAmount']);
      const gross = getSafeAmount(inv, ['total', 'netTotal']);
      const disc = Number(inv.discount || 0);
      finalTotal += net;
      finalGross += gross;
      totalDiscounts += disc;

      const cName = customerNameOf(inv);
      const prev = customerMap.get(cName) || {
        name: cName,
        invoiceCount: 0,
        prelimCount: 0,
        totalNet: 0,
        totalDiscount: 0,
        lastDate: ''
      };
      prev.invoiceCount += 1;
      prev.totalNet += net;
      prev.totalDiscount += disc;
      if (inv.date && (!prev.lastDate || String(inv.date) > prev.lastDate)) {
        prev.lastDate = String(inv.date);
      }
      customerMap.set(cName, prev);

      if (Array.isArray(inv.items)) {
        inv.items.forEach((item) => {
          const lineAmt = Number(item.sellPrice || 0) * invoiceItemQty(item);
          if (item.isMaterial) materialRev += lineAmt;
          else if (item.isCustom) customRev += lineAmt;
          else productRev += lineAmt;
        });
      }
    });

    prelimInvs.forEach(inv => {
      const cName = customerNameOf(inv);
      const prev = customerMap.get(cName) || {
        name: cName,
        invoiceCount: 0,
        prelimCount: 0,
        totalNet: 0,
        totalDiscount: 0,
        lastDate: ''
      };
      prev.prelimCount += 1;
      customerMap.set(cName, prev);
    });

    const customersList = Array.from(customerMap.values()).sort((a, b) => b.totalNet - a.totalNet);

    // Estimates analysis
    const filteredEstimates = (estimates || []).filter(est => est && isWithinDateRange(est.date, startDate, endDate));
    const catNameMap = new Map<string, string>();
    (estimateCategories || []).forEach(c => {
      if (c?.id) catNameMap.set(String(c.id), c.name || 'غير مصنف');
    });

    const catStatsMap = new Map<string, { name: string; count: number; totalSell: number; totalCost: number; avgProfitSum: number }>();
    filteredEstimates.forEach(est => {
      const catId = est.categoryId ? String(est.categoryId) : 'uncategorized';
      const catName = catNameMap.get(catId) || 'غير مصنف';
      const cur = catStatsMap.get(catId) || { name: catName, count: 0, totalSell: 0, totalCost: 0, avgProfitSum: 0 };
      cur.count += 1;
      cur.totalSell += Number(est.sellPrice || 0);
      cur.totalCost += Number(est.totalCost || 0);
      cur.avgProfitSum += Number(est.profitPercentage || 0);
      catStatsMap.set(catId, cur);
    });

    const categoryStats = Array.from(catStatsMap.values()).sort((a, b) => b.count - a.count);
    const avgEstimateProfit = filteredEstimates.length > 0
      ? filteredEstimates.reduce((s, e) => s + Number(e.profitPercentage || 0), 0) / filteredEstimates.length
      : 0;

    const discountPct = finalGross > 0 ? (totalDiscounts / finalGross) * 100 : 0;

    return {
      finalCount: finalInvs.length,
      prelimCount: prelimInvs.length,
      deletedCount: filteredDeleted.length,
      deletedTotal: filteredDeleted.reduce((s, d) => s + getSafeAmount(d, ['netTotal', 'total']), 0),
      finalTotal,
      totalDiscounts,
      discountPct,
      avgInvoice: finalInvs.length > 0 ? finalTotal / finalInvs.length : 0,
      productRev,
      customRev,
      materialRev,
      customersList,
      filteredEstimatesCount: filteredEstimates.length,
      avgEstimateProfit,
      categoryStats
    };
  }, [invoices, deletedInvoices, customers, estimates, estimateCategories, startDate, endDate]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return data.customersList;
    return data.customersList.filter(c => c.name.toLowerCase().includes(q));
  }, [data.customersList, customerSearch]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="الفواتير النهائية"
          value={`${data.finalCount} فاتورة`}
          subtitle={canViewFinancials ? `متوسط الفاتورة: ${formatCurrency(data.avgInvoice)} د.ل` : 'إجمالي الفواتير المعتمدة'}
          badgeText={canViewFinancials ? `${formatCurrency(data.finalTotal)} د.ل` : undefined}
          icon={FileCheck2}
          theme="blue"
        />
        <KpiCard
          title="الفواتير المبدئية والمحذوفة"
          value={`${data.prelimCount} مبدئية`}
          subtitle={`محذوفة: ${data.deletedCount} فاتورة`}
          badgeText={canViewFinancials && data.deletedCount > 0 ? `محذوف: ${formatCurrency(data.deletedTotal)}` : undefined}
          icon={data.deletedCount > 0 ? Trash2 : FileText}
          theme="amber"
        />
        <KpiCard
          title="نسبة وحجم الخصومات"
          value={canViewFinancials ? `${data.discountPct.toFixed(1)}%` : '--'}
          subtitle={canViewFinancials ? `إجمالي الخصم: ${formatCurrency(data.totalDiscounts)} د.ل` : 'يتطلب صلاحية مالية'}
          icon={Percent}
          theme="rose"
        />
        <KpiCard
          title="المقايسات وهامش الربح"
          value={`${data.filteredEstimatesCount} مقايسة`}
          subtitle={canViewFinancials ? `متوسط هامش الربح: ${data.avgEstimateProfit.toFixed(1)}%` : 'تقديرات التكلفة المسجلة'}
          icon={Calculator}
          theme="emerald"
        />
      </div>

      {/* Revenue Mix & Estimates by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">مصادر إيرادات المبيعات</h3>
          <p className="text-xs text-ink-muted mb-4">توزيع بنود الفواتير النهائية بين المنتجات المصنّعة، البنود المخصصة، والمواد</p>
          {canViewFinancials ? (
            <DonutBreakdownChart
              slices={[
                { label: 'منتجات مصنّعة (برقم تسلسلي)', value: data.productRev, displayValue: `${formatCurrency(data.productRev)} د.ل`, color: SERIES_COLORS[0] },
                { label: 'بنود مخصصة / خدمات', value: data.customRev, displayValue: `${formatCurrency(data.customRev)} د.ل`, color: SERIES_COLORS[1] },
                { label: 'مواد خام وقطع', value: data.materialRev, displayValue: `${formatCurrency(data.materialRev)} د.ل`, color: SERIES_COLORS[2] },
              ]}
              centerLabel="إجمالي البنود"
              centerValue={formatCurrency(data.productRev + data.customRev + data.materialRev)}
            />
          ) : (
            <EmptyReportState message="يتطلب صلاحية عرض البيانات المالية" />
          )}
        </div>

        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">المقايسات حسب الفئة</h3>
          <p className="text-xs text-ink-muted mb-4">أكثر تصنيفات المقايسات طلباً ومتوسط هامش الربح المستهدف فيها</p>
          <HorizontalBarList
            items={data.categoryStats.slice(0, 6).map(cat => ({
              id: cat.name,
              label: cat.name,
              value: cat.count,
              displayValue: canViewFinancials
                ? `${cat.count} مقايسة (${(cat.avgProfitSum / cat.count).toFixed(1)}% ربح)`
                : `${cat.count} مقايسة`,
              subLabel: canViewFinancials ? `إجمالي البيع: ${formatCurrency(cat.totalSell)}` : undefined
            }))}
            emptyMessage="لا توجد مقايسات في هذه الفترة"
          />
        </div>
      </div>

      {canViewFinancials && <PartyBalancesSection partyType="customer" asOf={endDate} viewMode={viewMode} />}

      <CustomersPerformanceSection
        customers={filteredCustomers}
        customerSearch={customerSearch}
        onSearchChange={setCustomerSearch}
        canViewFinancials={canViewFinancials}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
    </div>
  );
};
