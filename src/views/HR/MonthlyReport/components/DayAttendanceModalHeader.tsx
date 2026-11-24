import React from 'react';
import { Clock, ChevronRight, ChevronLeft, X } from 'lucide-react';
import type { HREmployee, HRMonthAttendanceAnalysis } from '../../../../types';

export interface DayAttendanceModalHeaderProps {
  editingDayDate: string;
  currentDayIndex: number;
  employeeTimecardData: HRMonthAttendanceAnalysis | null;
  selectedEmployee: HREmployee;
  onPrevDay: () => void;
  onNextDay: () => void;
  onClose: () => void;
}

export const DayAttendanceModalHeader: React.FC<DayAttendanceModalHeaderProps> = ({
  editingDayDate,
  currentDayIndex,
  employeeTimecardData,
  selectedEmployee,
  onPrevDay,
  onNextDay,
  onClose,
}) => {
  return (
    <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex justify-between items-start gap-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10 shrink-0">
          <Clock className="w-5 h-5 text-blue-300" />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Day Switcher Navigation */}
            <div className="flex items-center bg-white/10 hover:bg-white/15 p-1 rounded-2xl border border-white/10 backdrop-blur-xs transition-colors shadow-xs">
              <button
                onClick={onPrevDay}
                disabled={currentDayIndex <= 0}
                className="p-1 hover:bg-white/20 active:scale-95 text-slate-200 hover:text-white rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none"
                title="اليوم السابق (السهم الأيمن)"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <div className="px-2.5 flex items-center gap-2">
                <h3 className="font-black text-sm sm:text-base text-white tracking-wide select-none">
                  {new Date(editingDayDate + 'T00:00:00').toLocaleDateString('ar-LY', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </h3>
                {employeeTimecardData && (
                  <span
                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-white/20 text-slate-200"
                    title="اليوم في الشهر"
                  >
                    {currentDayIndex + 1}/{employeeTimecardData.dailyDetails.length}
                  </span>
                )}
              </div>

              <button
                onClick={onNextDay}
                disabled={
                  !employeeTimecardData ||
                  currentDayIndex >= employeeTimecardData.dailyDetails.length - 1
                }
                className="p-1 hover:bg-white/20 active:scale-95 text-slate-200 hover:text-white rounded-xl transition-all disabled:opacity-30 disabled:pointer-events-none"
                title="اليوم التالي (السهم الأيسر)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* Employee Name & Badge */}
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500/30 text-blue-100 border border-blue-400/30">
              {selectedEmployee.name}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
            <span>{selectedEmployee.deptName || 'القسم العام'}</span>
            <span>•</span>
            <span>{selectedEmployee.jobTitle || 'موظف'}</span>
            <span>•</span>
            <span className="font-mono text-slate-300">
              {selectedEmployee.isZkLinked === false
                ? 'دوام غير مربوط'
                : selectedEmployee.attendanceMode === 'overtime_only'
                  ? `بصمة #${selectedEmployee.badgeNumber} (إضافي فقط)`
                  : `بصمة #${selectedEmployee.badgeNumber}`}
            </span>
          </p>
        </div>
      </div>

      <button
        onClick={onClose}
        className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
        title="إغلاق النافذة"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
};
