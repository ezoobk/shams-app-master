import React from 'react';
import { User, Sparkles, Download, Printer } from 'lucide-react';
import { EmployeeTimecardStatsCards } from './EmployeeTimecardStatsCards';
import { EmployeeTimecardTable } from './EmployeeTimecardTable';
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
  selectedEmployee,
  selectedEmpId,
  onSelectEmpId,
  employeeTimecardData,
  manualModifiedDatesSet,
  punchingCell,
  isProcessing,
  hasCreatePermission,
  hasPrintPermission,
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
      {/* Employee Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="flex items-center gap-3 w-full md:w-auto">
          <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
            <User className="w-4 h-4 text-blue-600" />
            الموظف:
          </span>
          <select
            value={selectedEmpId}
            onChange={(e) => onSelectEmpId(e.target.value)}
            className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 outline-none w-full md:w-72"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}{' '}
                {e.isZkLinked === false
                  ? '(بدون بصمة - معتمد)'
                  : e.attendanceMode === 'overtime_only'
                    ? `(بصمة: #${e.badgeNumber} - إضافي فقط)`
                    : `(بصمة: #${e.badgeNumber})`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasCreatePermission && (
            <button
              onClick={onFillAllMissingInMonth}
              disabled={isProcessing}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-xl transition-colors border border-emerald-200 disabled:opacity-50 cursor-pointer"
              title="تعبئة كافة أيام العمل الناقصة في هذا الشهر للموظف وفق الوردية المقررة"
            >
              <Sparkles className={`w-4 h-4 text-emerald-600 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isProcessing ? 'جاري التعبئة...' : 'تعبئة أيام الشهر الناقصة'}</span>
            </button>
          )}
          <button
            onClick={onExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>
          {hasPrintPermission && (
            <button
              onClick={onPrintTimecard}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة بطاقة الحضور</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Employee Month Summary Cards */}
      <EmployeeTimecardStatsCards stats={employeeTimecardData} />

      {/* Day by Day Timecard Table */}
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
    </div>
  );
};
