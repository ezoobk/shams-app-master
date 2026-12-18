import React from 'react';
import { BarChart3, Factory, Filter, Printer, ShoppingBag, TrendingUp, Users, Download } from 'lucide-react';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { controlClasses } from '../../components/ui/uiClasses';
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
    workTemplates,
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
      <div className="space-y-4">
        <PageHeader
          title="التقارير وتحليل الأداء"
          subtitle="تحليلات شاملة للمبيعات، الإنتاج، الفنيين، المشتريات، الشحن، والموارد البشرية"
          icon={BarChart3}
          actions={
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {canExport && (
                <Button variant="secondary" icon={Download} onClick={handleExportAll}>
                  تصدير Excel شامل
                </Button>
              )}
              <Button icon={Printer} onClick={() => window.print()}>
                طباعة التقرير
              </Button>
            </div>
          }
        />

        <Card className="flex flex-col justify-between gap-3 !p-3 xl:flex-row xl:items-center">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="الفترة">
            <span className="me-1 flex items-center gap-1 text-xs font-semibold text-ink-muted">
              <Filter className="h-3.5 w-3.5" aria-hidden />
              الفترة:
            </span>
            {PRESET_OPTIONS.map(opt => {
              const active = preset === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  aria-pressed={active}
                  onClick={() => handlePresetChange(opt.id)}
                  className={`min-h-8 rounded-control px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
                    active ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex flex-1 items-center gap-1.5 sm:flex-none">
              <span className="text-xs font-semibold text-ink-muted">من</span>
              <input
                type="date"
                value={startDate}
                onChange={e => {
                  setPreset('custom');
                  setStartDate(e.target.value);
                }}
                className={controlClasses({ className: 'w-full font-mono sm:w-40' })}
              />
            </label>
            <label className="flex flex-1 items-center gap-1.5 sm:flex-none">
              <span className="text-xs font-semibold text-ink-muted">إلى</span>
              <input
                type="date"
                value={endDate}
                onChange={e => {
                  setPreset('custom');
                  setEndDate(e.target.value);
                }}
                className={controlClasses({ className: 'w-full font-mono sm:w-40' })}
              />
            </label>
            {subTab !== 'executive' && <ReportsViewModeToggle viewMode={viewMode} onChange={setViewMode} />}
          </div>
        </Card>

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
            workTemplates={workTemplates}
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
