import React from 'react';
import { User, Sparkles, Download, Printer } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { EmployeeTimecardStatsCards } from './EmployeeTimecardStatsCards';
import { EmployeeTimecardTable } from './EmployeeTimecardTable';
import { EmployeeTimecardCards } from './EmployeeTimecardCards';
import { MonthlyReportViewModeToggle } from './MonthlyReportViewModeToggle';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';
import type {
  HREmployee,
  HRMonthAttendanceAnalysis,
  HRShift,
} from '../../../../types';
import type { SlotKey } from '../types';

export interface EmployeeTimecardViewProps {
  employees: HREmployee[];
  selectedEmployee: HREmployee;
  selectedEmpId: string;
  onSelectEmpId: (id: string) => void;
  employeeTimecardData: HRMonthAttendanceAnalysis;
  manualModifiedDatesSet: Set<string>;
  punchingCell: string | null;
  isProcessing: boolean;
  hasCreatePermission: boolean;
  hasPrintPermission: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onFillAllMissingInMonth: () => void;
  onExportExcel: () => void;
  onPrintTimecard: () => void;
  onOpenDayModal: (date: string) => void;
  onDirectCellPunch: (
    dateStr: string,
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ) => void;
  onFillAllMissingForDay: (date: string) => void;
  onQuickToggleAttendanceForDay: (date: string, currentStatus: string) => void;
  onResetManualDay: (date: string) => void;
  getSlotScheduledTime: (
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ) => string;
}

export const EmployeeTimecardView: React.FC<EmployeeTimecardViewProps> = ({
  employees,
  selectedEmpId,
  onSelectEmpId,
  employeeTimecardData,
  manualModifiedDatesSet,
  punchingCell,
  isProcessing,
  hasCreatePermission,
  hasPrintPermission,
  viewMode,
  onViewModeChange,
  onFillAllMissingInMonth,
  onExportExcel,
  onPrintTimecard,
  onOpenDayModal,
  onDirectCellPunch,
  onFillAllMissingForDay,
  onQuickToggleAttendanceForDay,
  onResetManualDay,
  getSlotScheduledTime,
}) => {
  return (
    <div className="space-y-4">
      <Card className="flex flex-col items-stretch justify-between gap-3 !p-3 lg:flex-row lg:items-center">
        <label className="flex w-full items-center gap-2 lg:w-auto">
          <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-ink-muted">
            <User className="h-4 w-4" aria-hidden />
            الموظف
          </span>
          <Select
            value={selectedEmpId}
            onChange={e => onSelectEmpId(e.target.value)}
            className="w-full min-w-0 font-bold lg:w-80"
          >
            {employees.map(e => (
              <option key={e.id} value={e.id}>
                {e.name}{' '}
                {e.isZkLinked === false
                  ? '(بدون بصمة - معتمد)'
                  : e.attendanceMode === 'overtime_only'
                    ? `(بصمة: #${e.badgeNumber} - إضافي فقط)`
                    : `(بصمة: #${e.badgeNumber})`}
              </option>
            ))}
          </Select>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {hasCreatePermission && (
            <Button
              variant="soft"
              icon={Sparkles}
              loading={isProcessing}
              onClick={onFillAllMissingInMonth}
              title="تعبئة كافة أيام العمل الناقصة في هذا الشهر للموظف وفق الوردية المقررة"
            >
              {isProcessing ? 'جاري التعبئة...' : 'تعبئة أيام الشهر الناقصة'}
            </Button>
          )}
          <Button variant="secondary" icon={Download} onClick={onExportExcel} title="تصدير بطاقة الحضور إلى Excel">
            Excel
          </Button>
          {hasPrintPermission && (
            <Button icon={Printer} onClick={onPrintTimecard}>
              طباعة بطاقة الحضور
            </Button>
          )}
          <div className="ms-auto">
            <MonthlyReportViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
          </div>
        </div>
      </Card>

      {/* Quick Employee Month Summary Cards */}
      <EmployeeTimecardStatsCards stats={employeeTimecardData} />

      {/* Day by Day Timecard Table or Cards */}
      {viewMode === 'table' ? (
        <EmployeeTimecardTable
          timecardData={employeeTimecardData}
          manualModifiedDatesSet={manualModifiedDatesSet}
          punchingCell={punchingCell}
          hasCreatePermission={hasCreatePermission}
          onOpenDayModal={onOpenDayModal}
          onDirectCellPunch={onDirectCellPunch}
          onFillAllMissingForDay={onFillAllMissingForDay}
          onQuickToggleAttendanceForDay={onQuickToggleAttendanceForDay}
          onResetManualDay={onResetManualDay}
          getSlotScheduledTime={getSlotScheduledTime}
        />
      ) : (
        <EmployeeTimecardCards
          timecardData={employeeTimecardData}
          manualModifiedDatesSet={manualModifiedDatesSet}
          punchingCell={punchingCell}
          hasCreatePermission={hasCreatePermission}
          onOpenDayModal={onOpenDayModal}
          onDirectCellPunch={onDirectCellPunch}
          onFillAllMissingForDay={onFillAllMissingForDay}
          onQuickToggleAttendanceForDay={onQuickToggleAttendanceForDay}
          onResetManualDay={onResetManualDay}
          getSlotScheduledTime={getSlotScheduledTime}
        />
      )}
    </div>
  );
};
