import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { usePrint } from '../../context/PrintContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { usePayrollData } from './Payroll/hooks/usePayrollData';
import { usePayrollActions } from './Payroll/hooks/usePayrollActions';
import { useSettlement } from './Payroll/hooks/useSettlement';
import { PayrollHeader } from './Payroll/components/PayrollHeader';
import { PayrollEmptyState } from './Payroll/components/PayrollEmptyState';
import { PayrollPeriodBar } from './Payroll/components/PayrollPeriodBar';
import { PayrollStatsCards } from './Payroll/components/PayrollStatsCards';
import { PayrollSearchToolbar } from './Payroll/components/PayrollSearchToolbar';
import { PayrollTable } from './Payroll/components/PayrollTable';
import { PayrollCardsGrid } from './Payroll/components/PayrollCardsGrid';
import { PayrollApproveModal } from './Payroll/components/PayrollApproveModal';
import { PayrollEmployeeDetailsModal } from './Payroll/components/PayrollEmployeeDetailsModal';
import { PayrollHistoryModal } from './Payroll/components/PayrollHistoryModal';
import { SettlementCreateModal } from './Payroll/components/SettlementCreateModal';
import { SettlementsHistoryModal } from './Payroll/components/SettlementsHistoryModal';

export const PayrollView: React.FC = () => {
  const {
    hrRevision,
    fetchPayrollForMonth,
    fetchMonthAttendanceBatch,
    fetchSettlementCalculation,
    payrollRecords,
    finalizePayroll,
    deletePayrollRecord,
    transactions,
    employees,
    settlements,
    createSettlement,
    deleteSettlement,
  } = useHR();

  const { hasPermission, currentUser } = useAuth();
  const { setPrintData } = usePrint();
  const [viewMode, setViewMode] = useResponsiveViewMode('hr_payroll_viewMode', 'table');

  const data = usePayrollData({
    payrollRecords,
    transactions,
    hrRevision,
    fetchPayrollForMonth,
  });

  const actions = usePayrollActions({
    setPrintData,
    finalizePayroll,
    deletePayrollRecord,
    currentUserDisplayName: currentUser?.displayName,
    hasPermission,
  });

  const settlement = useSettlement({
    employees,
    hrRevision,
    currentUserDisplayName: currentUser?.displayName,
    fetchSettlementCalculation,
    createSettlement,
    onPrintSettlement: actions.handlePrintSettlement,
  });

  return (
    <div className="space-y-4">
      <PayrollHeader
        selectedMonth={data.selectedMonth}
        currentYearMonth={data.currentYearMonth}
        availableMonths={data.availableMonths}
        existingFinalized={data.existingFinalized}
        isLiveMode={data.isLiveMode}
        payrollRecordsCount={payrollRecords.length}
        settlementsCount={settlements.length}
        hasPrintPermission={hasPermission('hr', 'print')}
        hasPayrollPermission={hasPermission('hr', 'payroll')}
        showPrintDropdown={actions.showPrintDropdown}
        onSelectMonth={data.handleSelectMonth}
        onOpenHistoryModal={() => actions.setViewHistoryModal(true)}
        onOpenCreateSettlementModal={settlement.openCreateModal}
        onOpenSettlementsHistoryModal={settlement.openHistoryModal}
        onExportExcel={() => actions.exportToExcel(data.filteredItems, data.selectedMonth)}
        onTogglePrintDropdown={() => actions.setShowPrintDropdown((prev) => !prev)}
        onClosePrintDropdown={() => actions.setShowPrintDropdown(false)}
        onPrintMaster={() =>
          actions.handlePrintMaster(
            data.selectedMonth,
            data.startDate,
            data.endDate,
            data.filteredItems,
            data.totals,
            data.existingFinalized?.notes || actions.approvalNotes
          )
        }
        onPrintPayslips={() =>
          actions.handlePrintPayslips(
            data.selectedMonth,
            data.startDate,
            data.endDate,
            data.filteredItems,
            employees,
            fetchMonthAttendanceBatch,
            data.getEmployeeTransactions,
            data.existingFinalized
          )
        }
        onOpenApproveModal={() => actions.handleOpenApproveModal(data.existingFinalized)}
      />

      {!data.selectedMonth && (
        <PayrollEmptyState
          currentYearMonth={data.currentYearMonth}
          payrollRecords={payrollRecords}
          onSelectMonth={data.handleSelectMonth}
          onOpenHistoryModal={() => actions.setViewHistoryModal(true)}
        />
      )}

      {data.selectedMonth && (
        <div className="space-y-4">
          <PayrollPeriodBar
            selectedMonth={data.selectedMonth}
            startDate={data.startDate}
            endDate={data.endDate}
            isLiveMode={data.isLiveMode}
            existingFinalized={data.existingFinalized}
            hasPrintPermission={hasPermission('hr', 'print')}
            onStartDateChange={(val) => {
              data.setStartDate(val);
              data.setIsLiveMode(true);
            }}
            onEndDateChange={(val) => {
              data.setEndDate(val);
              data.setIsLiveMode(true);
            }}
            onSetLiveMode={data.setIsLiveMode}
            onUnfinalize={() =>
              actions.handleUnfinalize(data.selectedMonth, () => data.setIsLiveMode(true))
            }
            onApplyPresetFullMonth={data.applyPresetFullMonth}
            onApplyPresetCycle25={data.applyPresetCycle25}
            onApplyPresetCycle26={data.applyPresetCycle26}
            onPrintPayslips={() =>
              actions.handlePrintPayslips(
                data.selectedMonth,
                data.startDate,
                data.endDate,
                data.filteredItems,
                employees,
                fetchMonthAttendanceBatch,
                data.getEmployeeTransactions,
                data.existingFinalized
              )
            }
          />

          {data.isLoadingPayroll && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-control bg-info-soft px-4 py-2.5 text-xs font-bold text-info-ink"
            >
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
              <span>جاري احتساب مسير الرواتب عبر الخادم...</span>
            </div>
          )}

          <PayrollStatsCards totals={data.totals} filteredItemsCount={data.filteredItems.length} />

          <div className="space-y-4">
            <PayrollSearchToolbar
              searchQuery={data.searchQuery}
              onSearchChange={data.setSearchQuery}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />

            {viewMode === 'table' ? (
              <PayrollTable
                filteredItems={data.filteredItems}
                totals={data.totals}
                settlements={settlements}
                hasPrintPermission={hasPermission('hr', 'print')}
                onInspectItem={actions.setInspectingItem}
                onPrintSettlement={actions.handlePrintSettlement}
                onPrintPayslips={(items) =>
                  actions.handlePrintPayslips(
                    data.selectedMonth,
                    data.startDate,
                    data.endDate,
                    items || data.filteredItems,
                    employees,
                    fetchMonthAttendanceBatch,
                    data.getEmployeeTransactions,
                    data.existingFinalized
                  )
                }
              />
            ) : (
              <PayrollCardsGrid
                filteredItems={data.filteredItems}
                totals={data.totals}
                settlements={settlements}
                hasPrintPermission={hasPermission('hr', 'print')}
                onInspectItem={actions.setInspectingItem}
                onPrintSettlement={actions.handlePrintSettlement}
                onPrintPayslips={(items) =>
                  actions.handlePrintPayslips(
                    data.selectedMonth,
                    data.startDate,
                    data.endDate,
                    items || data.filteredItems,
                    employees,
                    fetchMonthAttendanceBatch,
                    data.getEmployeeTransactions,
                    data.existingFinalized
                  )
                }
              />
            )}
          </div>
        </div>
      )}

      {actions.showApproveModal && (
        <PayrollApproveModal
          selectedMonth={data.selectedMonth}
          startDate={data.startDate}
          endDate={data.endDate}
          livePayrollItemsCount={data.livePayrollItems.length}
          totals={data.totals}
          approvalNotes={actions.approvalNotes}
          payoutDate={actions.payoutDate}
          paymentMethod={actions.paymentMethod}
          currentUserDisplayName={currentUser?.displayName}
          onApprovalNotesChange={actions.setApprovalNotes}
          onPayoutDateChange={actions.setPayoutDate}
          onPaymentMethodChange={actions.setPaymentMethod}
          onClose={() => actions.setShowApproveModal(false)}
          onConfirm={() =>
            actions.handleConfirmFinalize(
              data.selectedMonth,
              data.startDate,
              data.endDate,
              data.existingFinalized,
              data.livePayrollItems,
              data.totals,
              () => data.setIsLiveMode(false)
            )
          }
        />
      )}

      {actions.inspectingItem && (
        <PayrollEmployeeDetailsModal
          inspectingItem={actions.inspectingItem}
          hasPrintPermission={hasPermission('hr', 'print')}
          getEmployeeTransactions={data.getEmployeeTransactions}
          onPrintPayslip={(item) =>
            actions.handlePrintPayslips(
              data.selectedMonth,
              data.startDate,
              data.endDate,
              [item],
              employees,
              fetchMonthAttendanceBatch,
              data.getEmployeeTransactions,
              data.existingFinalized
            )
          }
          onClose={() => actions.setInspectingItem(null)}
        />
      )}

      {actions.viewHistoryModal && (
        <PayrollHistoryModal
          payrollRecords={payrollRecords}
          hasDeletePermission={hasPermission('hr', 'delete')}
          onSelectMonth={data.handleSelectMonth}
          onDeleteRecord={deletePayrollRecord}
          onClose={() => actions.setViewHistoryModal(false)}
        />
      )}

      {settlement.showSettlementModal && (
        <SettlementCreateModal
          employees={employees}
          settlementEmpId={settlement.settlementEmpId}
          settlementDate={settlement.settlementDate}
          settlementStartDate={settlement.settlementStartDate}
          settlementEndDate={settlement.settlementEndDate}
          settlementReason={settlement.settlementReason}
          settlementReasonDetails={settlement.settlementReasonDetails}
          settlementLeavePayout={settlement.settlementLeavePayout}
          settlementGratuity={settlement.settlementGratuity}
          settlementOtherDeductions={settlement.settlementOtherDeductions}
          settlementPaymentMethod={settlement.settlementPaymentMethod}
          settlementNotes={settlement.settlementNotes}
          settlementPreview={settlement.settlementPreview}
          onEmpIdChange={settlement.setSettlementEmpId}
          onDateChange={settlement.setSettlementDate}
          onStartDateChange={settlement.setSettlementStartDate}
          onEndDateChange={settlement.setSettlementEndDate}
          onReasonChange={settlement.setSettlementReason}
          onReasonDetailsChange={settlement.setSettlementReasonDetails}
          onLeavePayoutChange={settlement.setSettlementLeavePayout}
          onGratuityChange={settlement.setSettlementGratuity}
          onOtherDeductionsChange={settlement.setSettlementOtherDeductions}
          onPaymentMethodChange={settlement.setSettlementPaymentMethod}
          onNotesChange={settlement.setSettlementNotes}
          onClose={settlement.closeCreateModal}
          onConfirm={settlement.handleConfirmSaveSettlement}
        />
      )}

      {settlement.viewSettlementsHistoryModal && (
        <SettlementsHistoryModal
          settlements={settlements}
          hasDeletePermission={hasPermission('hr', 'delete')}
          onPrintSettlement={actions.handlePrintSettlement}
          onDeleteSettlement={deleteSettlement}
          onClose={settlement.closeHistoryModal}
        />
      )}
    </div>
  );
};
