import React from 'react';
import { useDirectZkSync } from '../../hooks/useDirectZkSync';
import { isLogMatchingEmployee } from '../../context/HRContext';
import { useAttendanceController } from './Attendance/hooks/useAttendanceController';
import { AttendanceHeader } from './Attendance/components/AttendanceHeader';
import { AttendanceStatsGrid } from './Attendance/components/AttendanceStatsGrid';
import { AttendanceFilterBar } from './Attendance/components/AttendanceFilterBar';
import { AttendanceTable } from './Attendance/components/AttendanceTable';
import { AttendanceCardsGrid } from './Attendance/components/AttendanceCardsGrid';
import { AttendanceDetailsModal } from './Attendance/components/AttendanceDetailsModal';
import { ManualPunchModal } from './Attendance/components/ManualPunchModal';

export const AttendanceView: React.FC = () => {
  const c = useAttendanceController();
  const canCreate = c.hasPermission('hr', 'create');
  const directZkSync = useDirectZkSync();
  const canSync = directZkSync && c.hasPermission('hr', 'sync');

  const hasManualLogsForViewingEmp = Boolean(
    c.viewingEmp &&
      c.attendanceLogs.some(l => {
        const isMatch = isLogMatchingEmployee(l, c.viewingEmp!) && l.checkTime.startsWith(c.selectedDate);
        return isMatch && (l.source === 'manual' || l.checkType === 'ABSENT' || Boolean(l.notes && l.notes.includes('يدو')));
      }),
  );

  return (
    <div className="space-y-6">
      <AttendanceHeader
        selectedDate={c.selectedDate}
        onDateChange={c.setSelectedDate}
        onPrevDay={c.handlePrevDay}
        onNextDay={c.handleNextDay}
        onSetToday={c.handleSetToday}
        canSync={canSync}
        canCreate={canCreate}
        isSyncing={c.isSyncing}
        onSync={() => c.triggerSync({ logsOnly: true })}
        onExportExcel={c.exportToExcel}
        onOpenManualPunch={() => c.setShowManualPunchModal(true)}
        syncStats={c.syncStats}
        isLoadingAttendance={c.isLoadingAttendance}
      />

      <AttendanceStatsGrid stats={c.stats} />

      <AttendanceFilterBar
        searchQuery={c.searchQuery}
        onSearchChange={c.setSearchQuery}
        selectedDept={c.selectedDept}
        onDeptChange={c.setSelectedDept}
        departments={c.departments}
        statusFilter={c.statusFilter}
        onStatusChange={c.setStatusFilter}
        totalAnalysisCount={c.dailyAnalysis.length}
        stats={c.stats}
        selectedZkFilter={c.selectedZkFilter}
        onZkFilterChange={c.setSelectedZkFilter}
        viewMode={c.viewMode}
        onViewModeChange={c.setViewMode}
      />

      {c.viewMode === 'table' ? (
        <AttendanceTable
          rows={c.filteredRows}
          canCreate={canCreate}
          manualEmployeesSet={c.manualEmployeesOnSelectedDateSet}
          onQuickToggle={c.handleQuickToggleAttendance}
          onResetManualDay={c.handleResetManualDay}
          onViewDetails={c.setViewingEmpId}
        />
      ) : (
        <AttendanceCardsGrid
          rows={c.filteredRows}
          canCreate={canCreate}
          manualEmployeesSet={c.manualEmployeesOnSelectedDateSet}
          onQuickToggle={c.handleQuickToggleAttendance}
          onResetManualDay={c.handleResetManualDay}
          onViewDetails={c.setViewingEmpId}
        />
      )}

      <AttendanceDetailsModal
        viewingEmp={c.viewingEmp}
        viewingRow={c.viewingRow}
        selectedDate={c.selectedDate}
        viewingEmpLogs={c.viewingEmpLogs}
        viewingSlots={c.viewingSlots}
        slotInputTimes={c.slotInputTimes}
        onSlotInputTimeChange={(slotId, time) =>
          c.setSlotInputTimes(prev => ({ ...prev, [slotId]: time }))
        }
        navCount={c.currentNavEmployees.length}
        currentEmpNavIndex={c.currentEmpNavIndex}
        onPrevEmployee={c.handlePrevEmployee}
        onNextEmployee={c.handleNextEmployee}
        onClose={() => {
          c.setViewingEmpId(null);
          c.setInlineAddOpen(false);
        }}
        canCreate={canCreate}
        hasManualLogsForDate={hasManualLogsForViewingEmp}
        onQuickToggleAttendance={c.handleQuickToggleAttendance}
        onResetManualDay={c.handleResetManualDay}
        onFillAllMissingSlots={c.handleFillAllMissingSlots}
        onQuickFillSlot={c.handleQuickFillSlot}
        onUndoSlotPunch={c.handleUndoSlotPunch}
        inlineAddOpen={c.inlineAddOpen}
        onToggleInlineAdd={() => c.setInlineAddOpen(prev => !prev)}
        inlineAddTime={c.inlineAddTime}
        onInlineTimeChange={c.setInlineAddTime}
        inlineAddType={c.inlineAddType}
        onInlineTypeChange={c.setInlineAddType}
        inlineAddNotes={c.inlineAddNotes}
        onInlineNotesChange={c.setInlineAddNotes}
        onCustomAddPunch={c.handleCustomAddPunch}
      />

      <ManualPunchModal
        isOpen={c.showManualPunchModal}
        onClose={() => c.setShowManualPunchModal(false)}
        employees={c.employees}
        manualEmpId={c.manualEmpId}
        onEmpChange={c.setManualEmpId}
        selectedDate={c.selectedDate}
        onDateChange={c.setSelectedDate}
        manualTime={c.manualTime}
        onTimeChange={c.setManualTime}
        manualType={c.manualType}
        onTypeChange={c.setManualType}
        manualNotes={c.manualNotes}
        onNotesChange={c.setManualNotes}
        onSave={c.handleAddManualPunch}
      />
    </div>
  );
};
