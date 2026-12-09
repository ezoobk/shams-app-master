import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { usePrint } from '../../context/PrintContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';

import { useMonthlyReportData } from './MonthlyReport/hooks/useMonthlyReportData';
import { useDayAttendanceEditor } from './MonthlyReport/hooks/useDayAttendanceEditor';
import { useMonthlyReportActions } from './MonthlyReport/hooks/useMonthlyReportActions';

import { MonthlyReportHeader } from './MonthlyReport/components/MonthlyReportHeader';
import { MonthlyMatrixToolbar } from './MonthlyReport/components/MonthlyMatrixToolbar';
import { MonthlyMatrixTable } from './MonthlyReport/components/MonthlyMatrixTable';
import { MonthlyMatrixCards } from './MonthlyReport/components/MonthlyMatrixCards';
import { EmployeeTimecardView } from './MonthlyReport/components/EmployeeTimecardView';
import { DayAttendanceEditorModal } from './MonthlyReport/components/DayAttendanceEditorModal';

export const MonthlyReportView: React.FC = () => {
  const {
    employees,
    shifts,
    attendanceLogs,
    setAttendanceLogs,
    hrRevision,
    fetchMonthAttendanceBatch,
    fetchMonthAttendanceForEmployee,
    getEmployeeShift,
    getEmployeeShifts,
  } = useHR();
  const { hasPermission, currentUser } = useAuth();
  const { setPrintData } = usePrint();
  const [viewMode, setViewMode] = useResponsiveViewMode('hr_monthly_report_viewMode', 'table');

  const hasCreatePermission = hasPermission('hr', 'create');
  const hasPrintPermission = hasPermission('hr', 'print');

  const data = useMonthlyReportData({
    employees,
    attendanceLogs,
    hrRevision,
    fetchMonthAttendanceBatch,
    fetchMonthAttendanceForEmployee,
  });

  const editor = useDayAttendanceEditor({
    selectedEmployee: data.selectedEmployee,
    shifts,
    attendanceLogs,
    setAttendanceLogs,
    getEmployeeShift,
    getEmployeeShifts,
    employeeTimecardData: data.employeeTimecardData,
    hasCreatePermission,
  });

  const actions = useMonthlyReportActions();

  return (
    <div className="space-y-4">
      <MonthlyReportHeader
        selectedMonth={data.selectedMonth}
        setSelectedMonth={data.setSelectedMonth}
        activeSubTab={data.activeSubTab}
        setActiveSubTab={data.setActiveSubTab}
      />

      {data.activeSubTab === 'matrix' && (
        data.isLoadingMatrix && data.filteredMatrix.length === 0 ? (
          <div
            role="status"
            className="flex items-center justify-center gap-3 rounded-card border border-border-subtle bg-surface-card p-10 text-sm font-bold text-ink-muted shadow-card"
          >
            <RefreshCw className="h-5 w-5 animate-spin text-brand-primary" aria-hidden />
            <span>جاري تحليل حضور الموظفين للشهر عبر الخادم...</span>
          </div>
        ) : (
          <div className="space-y-4">
            <MonthlyMatrixToolbar
              searchQuery={data.searchQuery}
              setSearchQuery={data.setSearchQuery}
              onExportExcel={() => actions.exportMatrixExcel(data.filteredMatrix, data.selectedMonth)}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
            {viewMode === 'table' ? (
              <MonthlyMatrixTable
                filteredMatrix={data.filteredMatrix}
                onSelectEmployee={(empId) => {
                  data.setSelectedEmpId(empId);
                  data.setActiveSubTab('timecard');
                }}
              />
            ) : (
              <MonthlyMatrixCards
                filteredMatrix={data.filteredMatrix}
                onSelectEmployee={(empId) => {
                  data.setSelectedEmpId(empId);
                  data.setActiveSubTab('timecard');
                }}
              />
            )}
          </div>
        )
      )}

      {data.activeSubTab === 'timecard' && data.isLoadingTimecard && !data.employeeTimecardData && (
        <div
          role="status"
          className="flex items-center justify-center gap-3 rounded-card border border-border-subtle bg-surface-card p-10 text-sm font-bold text-ink-muted shadow-card"
        >
          <RefreshCw className="h-5 w-5 animate-spin text-brand-primary" aria-hidden />
          <span>جاري تحميل بطاقة الحضور الشهرية...</span>
        </div>
      )}

      {data.activeSubTab === 'timecard' && data.selectedEmployee && data.employeeTimecardData && (
        <EmployeeTimecardView
          employees={employees}
          selectedEmployee={data.selectedEmployee}
          selectedEmpId={data.selectedEmpId}
          onSelectEmpId={data.setSelectedEmpId}
          employeeTimecardData={data.employeeTimecardData}
          manualModifiedDatesSet={data.manualModifiedDatesSet}
          punchingCell={editor.punchingCell}
          isProcessing={editor.isProcessing}
          hasCreatePermission={hasCreatePermission}
          hasPrintPermission={hasPrintPermission}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onFillAllMissingInMonth={editor.handleFillAllMissingInMonth}
          onExportExcel={() =>
            actions.exportTimecardExcel(data.selectedEmployee, data.employeeTimecardData, data.selectedMonth)
          }
          onPrintTimecard={() =>
            actions.handlePrintTimecard(
              data.selectedEmployee,
              data.employeeTimecardData,
              data.selectedMonth,
              currentUser,
              setPrintData
            )
          }
          onOpenDayModal={(date) => editor.setEditingDayDate(date)}
          onDirectCellPunch={editor.handleDirectCellPunch}
          onFillAllMissingForDay={editor.handleFillAllMissingForDay}
          onQuickToggleAttendanceForDay={editor.handleQuickToggleAttendanceForDay}
          onResetManualDay={editor.handleResetManualDay}
          getSlotScheduledTime={editor.getSlotScheduledTime}
        />
      )}

      <DayAttendanceEditorModal
        editingDayDate={editor.editingDayDate}
        onClose={() => {
          editor.setEditingDayDate(null);
          editor.setInlineAddOpen(false);
          editor.setEditingSlotId(null);
          editor.setEditingRawLogId(null);
        }}
        selectedEmployee={data.selectedEmployee}
        employeeTimecardData={data.employeeTimecardData}
        editingDayAnalysis={editor.editingDayAnalysis}
        editingDayLogs={editor.editingDayLogs}
        editingSlots={editor.editingSlots}
        currentDayIndex={editor.currentDayIndex}
        onPrevDay={editor.handlePrevDay}
        onNextDay={editor.handleNextDay}
        editingSlotId={editor.editingSlotId}
        setEditingSlotId={editor.setEditingSlotId}
        editTimeValue={editor.editTimeValue}
        setEditTimeValue={editor.setEditTimeValue}
        slotInputTimes={editor.slotInputTimes}
        setSlotInputTimes={editor.setSlotInputTimes}
        inlineAddOpen={editor.inlineAddOpen}
        setInlineAddOpen={editor.setInlineAddOpen}
        inlineAddTime={editor.inlineAddTime}
        setInlineAddTime={editor.setInlineAddTime}
        inlineAddType={editor.inlineAddType}
        setInlineAddType={editor.setInlineAddType}
        inlineAddNotes={editor.inlineAddNotes}
        setInlineAddNotes={editor.setInlineAddNotes}
        editingRawLogId={editor.editingRawLogId}
        setEditingRawLogId={editor.setEditingRawLogId}
        editingRawLogTime={editor.editingRawLogTime}
        setEditingRawLogTime={editor.setEditingRawLogTime}
        hasCreatePermission={hasCreatePermission}
        onQuickToggleAttendance={editor.handleQuickToggleAttendanceForDay}
        onFillMissingSlotsInModal={editor.handleFillMissingSlotsInModal}
        onFillAllMissingForDay={editor.handleFillAllMissingForDay}
        onResetManualDay={editor.handleResetManualDay}
        onEditExistingPunch={editor.handleEditExistingPunch}
        onQuickFillSlot={editor.handleQuickFillSlot}
        onDeleteOrUndoPunch={editor.handleDeleteOrUndoPunch}
        onCustomAddPunch={editor.handleCustomAddPunch}
      />
    </div>
  );
};
