import React from 'react';
import {
  BarChart3, TrendingUp, Factory, ShoppingBag, Users, Calendar, Download, Printer, Filter,
} from 'lucide-react';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { PageContainer } from '../../components/ui/PageContainer';
import type { DatePreset } from './reportUtils';
import { useReportsData } from './hooks/useReportsData';
import { ExecutiveTab } from './ExecutiveTab';
import { SalesCustomersTab } from './SalesCustomersTab';
import { ProductionTechniciansTab } from './ProductionTechniciansTab';
import { PurchasesLogisticsTab } from './PurchasesLogisticsTab';
import { HRAuditTab } from './HRAuditTab';
import { AsyncExportPanel } from './AsyncExportPanel';
import { ReportsViewModeToggle } from './components/ReportsViewModeToggle';

interface ReportsViewProps {
  setActiveTab?: (tab: string) => void;
  printStats?: Record<string, { count: number; lastPrintedAt?: string; lastPrintedBy?: string }>;
}

const PRESET_OPTIONS: Array<{ id: DatePreset; label: string }> = [
  { id: 'this_month', label: 'هذا الشهر' },
  { id: 'last_month', label: 'الشهر الماضي' },
  { id: 'this_quarter', label: 'هذا الربع' },
  { id: 'this_year', label: 'هذا العام' },
  { id: 'all', label: 'كافة السجلات' },
  { id: 'custom', label: 'فترة مخصصة' },
];

export const ReportsView: React.FC<ReportsViewProps> = ({ setActiveTab, printStats = {} }) => {
  const {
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
  } = useReportsData();

  const tabs = [
    { id: 'executive', label: 'الملخص التنفيذي', icon: BarChart3 },
    { id: 'sales', label: 'المبيعات والعملاء', icon: TrendingUp },
    { id: 'production', label: 'الإنتاج والفنيين', icon: Factory },
    { id: 'purchases', label: 'المشتريات والشحن', icon: ShoppingBag },
    { id: 'hr_audit', label: 'الموارد البشرية والرقابة', icon: Users },
  ];

  return (
    <PageContainer>
      <div className="space-y-6">
        {/* Page Header & Unified Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md flex-shrink-0">
                <BarChart3 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-black text-slate-900">التقارير وتحليل الأداء</h1>
                <p className="text-xs text-slate-500">تحليلات شاملة للمبيعات، الإنتاج، الفنيين، المشتريات، الشحن، والموارد البشرية</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {canExport && (
                <button
                  type="button"
                  onClick={handleExportAll}
                  className="inline-flex min-h-[38px] items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير Excel شامل</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[38px] items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة التقرير</span>
              </button>
            </div>
          </div>

          {/* Date Filter Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="flex items-center gap-1 text-xs font-bold text-slate-500 me-1">
                <Filter className="w-3.5 h-3.5" />
                الفترة:
              </span>
              {PRESET_OPTIONS.map(opt => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => handlePresetChange(opt.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    preset === opt.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-h-[38px] items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 flex-1 sm:flex-initial">
                <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="text-[11px] font-bold text-slate-500">من</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => { setPreset('custom'); setStartDate(e.target.value); }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none w-full min-w-[115px]"
                />
              </div>
              <div className="flex min-h-[38px] items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 flex-1 sm:flex-initial">
                <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span className="text-[11px] font-bold text-slate-500">إلى</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => { setPreset('custom'); setEndDate(e.target.value); }}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none w-full min-w-[115px]"
                />
              </div>
              {subTab !== 'executive' && (
                <ReportsViewModeToggle viewMode={viewMode} onChange={setViewMode} />
              )}
            </div>
          </div>
        </div>

        {/* Phase 4.1: Asynchronous Background Report Exports (Queue / SSE / Signed Download) */}
        <AsyncExportPanel
          startDate={startDate}
          endDate={endDate}
          canExport={canExport}
          canViewFinancials={canViewFinancials}
        />

        {/* Sub-Navigation */}
        <SubTabNav
          tabs={tabs}
          activeTab={subTab}
          onChange={setSubTab}
          title="أقسام التحليل"
          description={startDate || endDate ? `النطاق: ${startDate || 'البداية'} ← ${endDate || 'اليوم'}` : 'كافة السجلات التاريخية'}
        />

        {/* Tab Content */}
        {subTab === 'executive' && (
          <ExecutiveTab
            canViewFinancials={canViewFinancials}
            totalSales={executiveMetrics.totalSales}
            finalInvoicesCount={executiveMetrics.finalInvoicesCount}
            preliminaryInvoicesCount={executiveMetrics.preliminaryInvoicesCount}
            preliminaryTotal={executiveMetrics.preliminaryTotal}
            totalPurchases={executiveMetrics.totalPurchases}
            purchasesCount={executiveMetrics.purchasesCount}
            draftPurchasesCount={executiveMetrics.draftPurchasesCount}
            totalPayrollAndSettlements={executiveMetrics.totalPayrollAndSettlements}
            totalProductivityCost={executiveMetrics.totalProductivityCost}
            netOperatingCashFlow={executiveMetrics.netOperatingCashFlow}
            totalDiscounts={executiveMetrics.totalDiscounts}
            deletedInvoicesCount={executiveMetrics.deletedInvoicesCount}
            readyUnsoldCount={executiveMetrics.readyUnsoldCount}
            inProgressWorkOrdersCount={executiveMetrics.inProgressWorkOrdersCount}
            avgCompletionDays={executiveMetrics.avgCompletionDays}
            monthlySeries={executiveMetrics.monthlySeries}
            bottleneckSectionName={executiveMetrics.bottleneckSectionName}
            bottleneckAvgDays={executiveMetrics.bottleneckAvgDays}
            onNavigateTab={setActiveTab}
          />
        )}

        {subTab === 'sales' && (
          <SalesCustomersTab
            invoices={invoices}
            deletedInvoices={deletedInvoices}
            estimates={estimates}
            estimateCategories={estimateCategories}
            startDate={startDate}
            endDate={endDate}
            canViewFinancials={canViewFinancials}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        )}

        {subTab === 'production' && (
          <ProductionTechniciansTab
            workOrders={workOrders}
            invoices={invoices}
            worksOf={worksOf}
            startDate={startDate}
            endDate={endDate}
            canViewFinancials={canViewFinancials}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        )}

        {subTab === 'purchases' && (
          <PurchasesLogisticsTab
            purchaseInvoices={purchaseInvoices}
            shippingOrders={shippingOrders}
            drivers={drivers}
            startDate={startDate}
            endDate={endDate}
            canViewFinancials={canViewFinancials}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        )}

        {subTab === 'hr_audit' && (
          <HRAuditTab
            employees={employees}
            payrollRecords={payrollRecords}
            transactions={transactions}
            leaves={leaves}
            settlements={settlements}
            auditLogs={auditLogs}
            printStats={printStats}
            startDate={startDate}
            endDate={endDate}
            canViewFinancials={canViewFinancials}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        )}
      </div>
    </PageContainer>
  );
};
