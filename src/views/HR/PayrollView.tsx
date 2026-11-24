import React from 'react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { usePrint } from '../../context/PrintContext';
import { usePayrollData } from './Payroll/hooks/usePayrollData';
import { usePayrollActions } from './Payroll/hooks/usePayrollActions';
import { useSettlement } from './Payroll/hooks/useSettlement';
import { PayrollHeader } from './Payroll/components/PayrollHeader';
import { PayrollEmptyState } from './Payroll/components/PayrollEmptyState';
import { PayrollPeriodBar } from './Payroll/components/PayrollPeriodBar';
import { PayrollStatsCards } from './Payroll/components/PayrollStatsCards';
import { PayrollTable } from './Payroll/components/PayrollTable';
import { PayrollApproveModal } from './Payroll/components/PayrollApproveModal';
import { PayrollEmployeeDetailsModal } from './Payroll/components/PayrollEmployeeDetailsModal';
import { PayrollHistoryModal } from './Payroll/components/PayrollHistoryModal';
import { SettlementCreateModal } from './Payroll/components/SettlementCreateModal';
import { SettlementsHistoryModal } from './Payroll/components/SettlementsHistoryModal';

export const PayrollView: React.FC = () => {
  const {
    calculatePayrollForMonth,
    payrollRecords,
    finalizePayroll,
    deletePayrollRecord,
    transactions,
    employees,
    analyzeMonthAttendance,
    hrSettings,
    settlements,
    createSettlement,
    deleteSettlement,
  } = useHR();

  const { hasPermission, currentUser } = useAuth();
  const { setPrintData } = usePrint();

  const data = usePayrollData({
    payrollRecords,
    transactions,
    calculatePayrollForMonth,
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
    transactions,
    hrSettings,
    currentUserDisplayName: currentUser?.displayName,
    analyzeMonthAttendance,
    createSettlement,
    onPrintSettlement: actions.handlePrintSettlement,
  });

  return (
    <div className="space-y-6">
      {/* ── Top Header & Navigation ────────────────────────────────────────── */}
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
            analyzeMonthAttendance,
            data.getEmployeeTransactions,
            data.existingFinalized
          )
        }
        onOpenApproveModal={() => actions.handleOpenApproveModal(data.existingFinalized)}
      />

      {/* ── Initial Empty State (When no month is selected yet) ─────────────── */}
      {!data.selectedMonth && (
        <PayrollEmptyState
          currentYearMonth={data.currentYearMonth}
          payrollRecords={payrollRecords}
          onSelectMonth={data.handleSelectMonth}
          onOpenHistoryModal={() => actions.setViewHistoryModal(true)}
        />
      )}

      {/* ── Active Month Content (Shown once month is selected) ─────────────── */}
      {data.selectedMonth && (
        <div className="space-y-6">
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
                analyzeMonthAttendance,
                data.getEmployeeTransactions,
                data.existingFinalized
              )
            }
          />

          <PayrollStatsCards totals={data.totals} filteredItemsCount={data.filteredItems.length} />

          <PayrollTable
            filteredItems={data.filteredItems}
            totals={data.totals}
            searchQuery={data.searchQuery}
            settlements={settlements}
            hasPrintPermission={hasPermission('hr', 'print')}
            onSearchChange={data.setSearchQuery}
            onInspectItem={actions.setInspectingItem}
            onPrintSettlement={actions.handlePrintSettlement}
            onPrintPayslips={(items) =>
              actions.handlePrintPayslips(
                data.selectedMonth,
                data.startDate,
                data.endDate,
                items || data.filteredItems,
                employees,
                analyzeMonthAttendance,
                data.getEmployeeTransactions,
                data.existingFinalized
              )
            }
          />
        </div>
      )}

      {/* ── Approval Modal ─────────────────────────────────────────────────── */}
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

      {/* ── Employee Breakdown Inspection Modal ─────────────────────────────── */}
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
              analyzeMonthAttendance,
              data.getEmployeeTransactions,
              data.existingFinalized
            )
          }
          onClose={() => actions.setInspectingItem(null)}
        />
      )}

      {/* ── History Modal ──────────────────────────────────────────────────── */}
      {actions.viewHistoryModal && (
        <PayrollHistoryModal
          payrollRecords={payrollRecords}
          hasDeletePermission={hasPermission('hr', 'delete')}
          onSelectMonth={data.handleSelectMonth}
          onDeleteRecord={deletePayrollRecord}
          onClose={() => actions.setViewHistoryModal(false)}
        />
      )}

      {/* ── Settlement / Clearance Creation Modal ───────────────────────────── */}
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

      {/* ── Settlements Archive / History Modal ─────────────────────────────── */}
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
