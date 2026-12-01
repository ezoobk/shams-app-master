import React from 'react';
import { CalendarDays } from 'lucide-react';
import type { EmployeeMonthlySummary } from '../types';

interface MonthlyMatrixCardsProps {
  filteredMatrix: EmployeeMonthlySummary[];
  onSelectEmployee: (empId: string) => void;
}

/** Mobile-first cards view for monthly attendance summary per employee (Zero-Loss parity). */
export const MonthlyMatrixCards: React.FC<MonthlyMatrixCardsProps> = ({
  filteredMatrix,
  onSelectEmployee,
}) => {
  if (filteredMatrix.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm shadow-xs">
        لا توجد سجلات موظفين مطابقة للبحث في هذا الشهر.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {filteredMatrix.map((item, idx) => (
        <div
          key={item.employee.id}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3"
        >
          <div className="space-y-3">
            {/* Employee Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-mono tabular-nums font-bold text-slate-400">#{idx + 1}</span>
                  <h4 className="font-bold text-slate-900 text-sm sm:text-base break-words">
                    {item.employee.name}
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  {item.employee.isZkLinked === false ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-50 text-purple-700 border border-purple-200 rounded">
                      بدون بصمة (معتمد)
                    </span>
                  ) : item.employee.attendanceMode === 'overtime_only' ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-800 border border-amber-200 rounded tabular-nums">
                      بصمة #{item.employee.badgeNumber} (إضافي فقط)
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                      #{item.employee.badgeNumber}
                    </span>
                  )}
                  <span className="text-slate-300 text-xs">•</span>
                  <span className="text-[11px] text-slate-500">
                    {item.employee.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}
                  </span>
                </div>
              </div>

              <span className="text-[11px] font-bold bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full shrink-0">
                {item.employee.deptName || 'عام'}
              </span>
            </div>

            {/* Days Breakdown */}
            <div className="grid grid-cols-4 gap-1.5 text-center text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
              <div>
                <div className="text-[10px] text-slate-500">المقررة</div>
                <div className="font-mono tabular-nums font-bold text-slate-800 mt-0.5">
                  {item.stats.expectedDays} يوم
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الحضور</div>
                <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                  {item.stats.actualWorkDays} يوم
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الغياب</div>
                <div className="font-mono tabular-nums font-bold mt-0.5">
                  {item.stats.absentDays > 0 ? (
                    <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                      {item.stats.absentDays} يوم
                    </span>
                  ) : (
                    <span className="text-slate-400">0</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الإجازات</div>
                <div className="font-mono tabular-nums font-bold text-purple-700 mt-0.5">
                  {item.stats.leaveDays > 0 ? `${item.stats.leaveDays} يوم` : '-'}
                </div>
              </div>
            </div>

            {/* Late/Early, Overtime, Worked Hours */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-amber-50/50 border border-amber-100 p-2">
                <div className="text-[10px] text-slate-500">التأخير والخروج</div>
                <div className="font-mono tabular-nums mt-0.5">
                  {(item.stats.totalLateMinutes || 0) > 0 || (item.stats.totalEarlyMinutes || 0) > 0 ? (
                    <div className="flex flex-col items-center gap-0.5 text-[11px] font-bold">
                      {(item.stats.totalLateMinutes || 0) > 0 && (
                        <span className="text-amber-700">تأخير: {item.stats.totalLateMinutes} د</span>
                      )}
                      {(item.stats.totalEarlyMinutes || 0) > 0 && (
                        <span className="text-orange-700">خروج: {item.stats.totalEarlyMinutes} د</span>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-purple-50/50 border border-purple-100 p-2">
                <div className="text-[10px] text-slate-500">الإضافي</div>
                <div className="font-mono tabular-nums font-bold text-purple-700 mt-0.5">
                  {item.stats.totalOvertimeHours > 0 ? `+${item.stats.totalOvertimeHours} س` : '-'}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2">
                <div className="text-[10px] text-slate-500">ساعات العمل</div>
                <div className="font-mono tabular-nums font-bold text-slate-800 mt-0.5">
                  {item.stats.totalWorkedHours} س
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectEmployee(item.employee.id)}
            className="w-full min-h-[38px] px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>عرض البطاقة</span>
          </button>
        </div>
      ))}
    </div>
  );
};
