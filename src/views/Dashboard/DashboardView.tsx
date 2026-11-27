import React from 'react';
import { LayoutDashboard } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { useDashboardData } from './hooks/useDashboardData';
import { DashboardQuickActions } from './components/DashboardQuickActions';
import { DashboardStatsCards } from './components/DashboardStatsCards';
import { DashboardFinancialSummary } from './components/DashboardFinancialSummary';
import { DashboardWorkOrdersSection } from './components/DashboardWorkOrdersSection';
import { DashboardHRCard } from './components/DashboardHRCard';
import { DashboardRecentActivitySection } from './components/DashboardRecentActivitySection';
import { DashboardEmptyState } from './components/DashboardEmptyState';
import type { DashboardViewProps } from './types';

export const DashboardView: React.FC<DashboardViewProps> = ({
  setActiveTab,
  setEditingInvoice,
  setViewState,
  setTabStates,
}) => {
  const {
    currentYear,
    invoicesCount,
    customersCount,
    employeesCount,
    activeEmployeesCount,
    shiftsCount,
    transactionsCount,
    hasPermission,
    permissions,
    woMetrics,
    financialMetrics,
    todayStats,
    latestWOMovements,
    viewMode,
    handleSetViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    displayLimit,
    setDisplayLimit,
    filteredActivities,
    displayedActivities,
    actions,
  } = useDashboardData({
    setActiveTab,
    setEditingInvoice,
    setViewState,
    setTabStates,
  });

  return (
    <PageContainer maxWidth="7xl" className="space-y-8 animate-in fade-in zoom-in-95 duration-300">
      <PageHeader title="لوحة التحكم" icon={LayoutDashboard} />

      {permissions.hasAnyQuickAction && (
        <DashboardQuickActions
          canQaEstimates={permissions.canQaEstimates}
          canQaFinalInvoices={permissions.canQaFinalInvoices}
          canQaWorkOrders={permissions.canQaWorkOrders}
          canQaShipping={permissions.canQaShipping}
          canQaLetters={permissions.canQaLetters}
          onCreateInvoice={actions.handleCreateInvoice}
          onGoToEstimates={actions.handleGoToEstimates}
          onGoToShippingQueue={actions.handleGoToShippingQueue}
          onGoToCreateLetter={actions.handleGoToCreateLetter}
        />
      )}

      {permissions.canViewStats && (
        <DashboardStatsCards
          activeWorkOrdersCount={woMetrics.activeWorkOrdersCount}
          readyWorkOrdersCount={woMetrics.readyWorkOrdersCount}
          invoicesCount={invoicesCount}
          customersCount={customersCount}
        />
      )}

      {permissions.hasAnyFinancialSummary && (
        <DashboardFinancialSummary
          currentYear={currentYear}
          canViewInvoicesSummary={permissions.canViewInvoicesSummary}
          canViewPurchasesSummary={permissions.canViewPurchasesSummary}
          metrics={financialMetrics}
          onGoToInvoicesArchive={actions.handleGoToInvoicesArchive}
          onGoToPurchases={actions.handleGoToPurchases}
        />
      )}

      {permissions.canViewWOMovements && (
        <DashboardWorkOrdersSection
          currentYear={currentYear}
          metrics={woMetrics}
          latestWOMovements={latestWOMovements}
          onGoToWorkOrders={actions.handleGoToWorkOrders}
          onMovementClick={actions.handleMovementClick}
        />
      )}

      {permissions.canViewHRCard && (
        <DashboardHRCard
          activeEmployeesCount={activeEmployeesCount}
          employeesCount={employeesCount}
          shiftsCount={shiftsCount}
          transactionsCount={transactionsCount}
          todayStats={todayStats}
          canViewHRShortcuts={permissions.canViewHRShortcuts}
          hasPermission={hasPermission}
          onGoToHR={actions.handleGoToHR}
          onGoToAttendance={actions.handleGoToAttendance}
        />
      )}

      {permissions.canViewRecentActivity && (
        <DashboardRecentActivitySection
          totalFilteredCount={filteredActivities.length}
          displayedActivities={displayedActivities}
          displayLimit={displayLimit}
          viewMode={viewMode}
          searchQuery={searchQuery}
          selectedCategory={selectedCategory}
          onSearchChange={setSearchQuery}
          onCategoryChange={setSelectedCategory}
          onSetViewMode={handleSetViewMode}
          onResetFilters={() => {
            setSearchQuery('');
            setSelectedCategory('all');
          }}
          onNavigate={actions.handleNavigateActivity}
          onLoadMore={() => setDisplayLimit((prev) => prev + 12)}
        />
      )}

      {!permissions.hasAnyVisibleSection && <DashboardEmptyState />}
    </PageContainer>
  );
};
