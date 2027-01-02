import React from 'react';
import {
  TrendingUp, TrendingDown, ShoppingBag, Factory, AlertTriangle, CheckCircle2, FileWarning, DollarSign
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { KpiCard, MonthlyComparisonChart, DonutBreakdownChart, HorizontalBarList } from './ReportCharts';
import type { MonthlySeriesPoint, ProformaSummary } from './reportUtils';
import { FLOW_COLORS } from './chartPalette';

interface ExecutiveTabProps {
  canViewFinancials: boolean;
  totalSales: number;
  finalInvoicesCount: number;
  proformas: ProformaSummary;
  /** Paid so far on the period's final invoices. */
  totalReceived: number;
  totalPurchases: number;
  purchasesCount: number;
  draftPurchasesCount: number;
  totalPayrollAndSettlements: number;
  totalProductivityCost: number;
  salesAfterExpenses: number;
  totalDiscounts: number;
  deletedInvoicesCount: number;
  readyUnsoldCount: number;
  inProgressWorkOrdersCount: number;
  avgCompletionDays: number | null;
  monthlySeries: MonthlySeriesPoint[];
  bottleneckSectionName: string | null;
  bottleneckAvgDays: number | null;
  onNavigateTab?: (tabId: string) => void;
}

export const ExecutiveTab: React.FC<ExecutiveTabProps> = ({
  canViewFinancials,
  totalSales,
  finalInvoicesCount,
  proformas,
  totalReceived,
  totalPurchases,
  purchasesCount,
  draftPurchasesCount,
  totalPayrollAndSettlements,
  totalProductivityCost,
  salesAfterExpenses,
  totalDiscounts,
  deletedInvoicesCount,
  readyUnsoldCount,
  inProgressWorkOrdersCount,
  avgCompletionDays,
  monthlySeries,
  bottleneckSectionName,
  bottleneckAvgDays,
}) => {
  const totalOutflows = totalPurchases + totalPayrollAndSettlements + totalProductivityCost;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title="إجمالي المبيعات النهائية"
          value={canViewFinancials ? `${formatCurrency(totalSales)} د.ل` : `${finalInvoicesCount} فاتورة`}
          subtitle={
            canViewFinancials
              ? `${finalInvoicesCount} فاتورة نهائية | المقبوض منها: ${formatCurrency(totalReceived)} د.ل`
              : 'مخفي حسب الصلاحية'
          }
          badgeText={
            proformas.conversionRate === null
              ? undefined
              : `حُوّل ${proformas.convertedCount} من ${proformas.count} مبدئية (${proformas.conversionRate}%)`
          }
          icon={TrendingUp}
          theme="blue"
        />
        <KpiCard
          title="إجمالي المصروفات التشغيلية"
          value={canViewFinancials ? `${formatCurrency(totalOutflows)} د.ل` : `${purchasesCount} فاتورة شراء`}
          subtitle={canViewFinancials ? 'مشتريات + رواتب + إنتاجية' : 'مخفي حسب الصلاحية'}
          badgeText={`${purchasesCount} مشتريات`}
          icon={ShoppingBag}
          theme="amber"
        />
        <KpiCard
          title="المبيعات بعد المصروفات"
          value={canViewFinancials ? `${formatCurrency(salesAfterExpenses)} د.ل` : '--'}
          subtitle={canViewFinancials ? 'قيمة الفواتير النهائية − المصروفات المسجلة، قُبضت أو لم تُقبض' : 'يتطلب صلاحية مالية'}
          badgeText={canViewFinancials ? (salesAfterExpenses >= 0 ? 'فائض' : 'عجز') : undefined}
          icon={salesAfterExpenses >= 0 ? DollarSign : TrendingDown}
          theme={salesAfterExpenses >= 0 ? 'emerald' : 'rose'}
        />
        <KpiCard
          title="سرعة ومخزون التصنيع"
          value={avgCompletionDays !== null ? `${avgCompletionDays.toFixed(1)} يوم` : `${readyUnsoldCount} جاهز`}
          subtitle={`متوسط إنجاز الوحدة | قيد التصنيع: ${inProgressWorkOrdersCount}`}
          badgeText={`${readyUnsoldCount} جاهز غير مباع`}
          icon={Factory}
          theme="indigo"
        />
      </div>

      {/* Monthly Chart + Cost Structure Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-black text-ink text-base">المقارنة الشهرية للتدفقات المالية</h3>
              <p className="text-xs text-ink-muted">مقارنة المبيعات النهائية مع المشتريات والرواتب وفواتير الإنتاجية (آخر 12 شهراً في النطاق)</p>
            </div>
          </div>
          <MonthlyComparisonChart data={monthlySeries} canViewFinancials={canViewFinancials} />
        </div>

        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card flex flex-col justify-between">
          <div>
            <h3 className="font-black text-ink text-base mb-1">هيكل التكاليف والمصروفات</h3>
            <p className="text-xs text-ink-muted mb-5">توزيع المصروفات التشغيلية المسجلة خلال الفترة</p>
          </div>
          {canViewFinancials ? (
            <DonutBreakdownChart
              slices={[
                { label: 'فواتير المشتريات المعتمدة', value: totalPurchases, displayValue: `${formatCurrency(totalPurchases)} د.ل`, color: FLOW_COLORS.purchases },
                { label: 'الرواتب والمخالصات', value: totalPayrollAndSettlements, displayValue: `${formatCurrency(totalPayrollAndSettlements)} د.ل`, color: FLOW_COLORS.payroll },
                { label: 'إنتاجية الفنيين', value: totalProductivityCost, displayValue: `${formatCurrency(totalProductivityCost)} د.ل`, color: FLOW_COLORS.productivity },
              ]}
              centerLabel="الإجمالي"
              centerValue={`${formatCurrency(totalOutflows)}`}
              emptyMessage="لا توجد مصروفات مسجلة في هذه الفترة"
            />
          ) : (
            <div className="text-xs text-ink-muted text-center py-10">يتطلب صلاحية عرض البيانات المالية</div>
          )}
        </div>
      </div>

      {/* Operational Insights & Monthly Net Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Smart Operational Alerts */}
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">تنبيهات ومؤشرات ذكية</h3>
          <p className="text-xs text-ink-muted mb-4">ملخص تلقائي للنقاط التي تستحق المتابعة من بيانات النظام الحالية</p>

          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-control bg-warning-soft border border-warning-soft">
              <AlertTriangle className="w-5 h-5 text-warning-ink flex-shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-bold text-ink">فواتير مبدئية لم تُحوّل بعد: {proformas.pendingCount}</div>
                <div className="text-ink-muted mt-0.5">
                  {proformas.pendingCount === 0
                    ? 'لا توجد فواتير مبدئية بانتظار التحويل إلى نهائية.'
                    : canViewFinancials
                      ? `المتبقي منها بلا فاتورة نهائية: ${formatCurrency(proformas.pendingTotal)} د.ل.`
                      : 'بانتظار المراجعة والتحويل إلى نهائية.'}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-control bg-brand-soft border border-brand-soft">
              <Factory className="w-5 h-5 text-brand-ink flex-shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-bold text-ink">
                  {bottleneckSectionName
                    ? `أطول مرحلة تصنيع: قسم "${bottleneckSectionName}"`
                    : 'كفاءة خط التصنيع'}
                </div>
                <div className="text-ink-muted mt-0.5">
                  {bottleneckSectionName && bottleneckAvgDays !== null
                    ? `بمتوسط ${bottleneckAvgDays.toFixed(1)} يوم للإنجاز. المخزون الجاهز غير المباع حالياً: ${readyUnsoldCount} وحدة.`
                    : `المخزون الجاهز غير المباع: ${readyUnsoldCount} وحدة | قيد التصنيع: ${inProgressWorkOrdersCount} وحدة.`}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-control bg-surface-muted border border-border-subtle">
              <FileWarning className="w-5 h-5 text-ink-muted flex-shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-bold text-ink">
                  المسودات والمحذوفات والخصومات
                </div>
                <div className="text-ink-muted mt-0.5">
                  مشتريات مسودة: <span className="font-bold">{draftPurchasesCount}</span> | فواتير مبيعات محذوفة: <span className="font-bold">{deletedInvoicesCount}</span>
                  {canViewFinancials && ` | إجمالي الخصومات الممنوحة: ${formatCurrency(totalDiscounts)} د.ل`}
                </div>
              </div>
            </div>

            {canViewFinancials && (
              <div className="flex items-start gap-3 p-3 rounded-control bg-success-soft border border-success-soft">
                <CheckCircle2 className="w-5 h-5 text-success-ink flex-shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-ink">توزيع التكلفة المباشرة</div>
                  <div className="text-ink-muted mt-0.5">
                    فواتير إنتاجية الفنيين: {formatCurrency(totalProductivityCost)} د.ل | الرواتب والمخالصات: {formatCurrency(totalPayrollAndSettlements)} د.ل
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Monthly Breakdown Summary List */}
        <div className="rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
          <h3 className="font-black text-ink text-base mb-1">أفضل الأشهر مبيعاً</h3>
          <p className="text-xs text-ink-muted mb-4">ترتيب الأشهر الأعلى تحقيقاً للمبيعات النهائية ضمن الفترة</p>
          {canViewFinancials ? (
            <HorizontalBarList
              items={[...monthlySeries]
                .sort((a, b) => b.sales - a.sales)
                .slice(0, 6)
                .map(m => ({
                  id: m.month,
                  label: m.label,
                  value: m.sales,
                  displayValue: `${formatCurrency(m.sales)} د.ل`,
                  subLabel: `بعد المصروفات: ${formatCurrency(m.salesAfterExpenses)}`
                }))}
              emptyMessage="لا توجد مبيعات شهرية مسجلة في الفترة المختارة"
            />
          ) : (
            <div className="text-xs text-ink-muted text-center py-10">يتطلب صلاحية عرض البيانات المالية</div>
          )}
        </div>
      </div>
    </div>
  );
};
