import React from 'react';
import { UserCheck } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import { AttendancePenaltyBadges, AttendanceStatusBadge } from './AttendanceStatusBadge';
import { AttendanceRowActions } from './AttendanceRowActions';

interface AttendanceCardsGridProps {
  rows: HRDayAttendanceAnalysis[];
  canCreate: boolean;
  manualEmployeesSet: Set<string>;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
}

/** Mobile-first responsive cards view displaying every attendance field and action cleanly without data loss. */
export const AttendanceCardsGrid: React.FC<AttendanceCardsGridProps> = ({
  rows,
  canCreate,
  manualEmployeesSet,
  onQuickToggle,
  onResetManualDay,
  onViewDetails,
}) => {
  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 shadow-xs text-sm">
        لا توجد سجلات مطابقة للبحث أو التاريخ المختار.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {rows.map((row, idx) => {
        const emp = row.employee;
        const firstIn = row.morningIn || row.firstIn;
        const lastOut = row.eveningOut || row.lastOut;

        return (
          <div
            key={emp.id}
            className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3 flex flex-col justify-between"
          >
            {/* Card Header: Employee identity + status */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                {emp.isZkLinked === false ? (
                  <span
                    className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center shrink-0"
                    title="موظف غير مربوط بجهاز البصمة"
                  >
                    <UserCheck className="w-4 h-4" />
                  </span>
                ) : (
                  <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 font-black text-xs flex items-center justify-center font-mono tabular-nums shrink-0">
                    {emp.badgeNumber || emp.id}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 font-bold">#{idx + 1}</span>
                    <h4 className="font-bold text-slate-900 text-sm break-words">{emp.name}</h4>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1">
                    {emp.isZkLinked === false && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-50 text-purple-700 border border-purple-200 rounded">
                        بدون بصمة
                      </span>
                    )}
                    {emp.isZkLinked !== false && emp.attendanceMode === 'overtime_only' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-800 border border-amber-200 rounded">
                        إضافي فقط
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500">
                      {emp.deptName || 'عام'} • {emp.jobTitle || 'موظف'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                    {emp.phone && <span className="font-mono tabular-nums">{emp.phone}</span>}
                    {emp.phone && <span className="text-slate-300">•</span>}
                    <span>{emp.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}</span>
                  </div>
                </div>
              </div>
              <div className="shrink-0">
                <AttendanceStatusBadge row={row} />
              </div>
            </div>

            {/* Shift Pill */}
            <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: row.shift.color || '#2563eb' }} />
                <span className="truncate">{row.shift.name}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-500 shrink-0">
                {row.shift.startTime}-{row.shift.endTime}
              </span>
            </div>

            {/* Punch Times & Hours Grid */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-2.5">
                <div className="text-[10px] font-bold text-slate-500">أول بصمة (حضور)</div>
                <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                  {firstIn || '--:--'}
                </div>
                {row.morningOut && (
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                    خ ص: {row.morningOut}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-blue-50/50 border border-blue-100 p-2.5">
                <div className="text-[10px] font-bold text-slate-500">آخر بصمة (انصراف)</div>
                <div className="font-mono tabular-nums font-bold text-blue-700 mt-0.5">
                  {lastOut || '--:--'}
                </div>
                {row.eveningIn && (
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                    د م: {row.eveningIn}
                  </div>
                )}
              </div>
            </div>

            {/* Worked Hours / Penalty / Overtime */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
              <div>
                <div className="text-[10px] text-slate-500">ساعات العمل</div>
                <div className="font-mono tabular-nums font-bold text-slate-800 mt-0.5">
                  {row.workedHours > 0 ? `${row.workedHours} س` : '-'}
                </div>
              </div>
              <div className="border-x border-slate-200/80 px-1">
                <div className="text-[10px] text-slate-500">التأخير والخروج</div>
                <div className="mt-0.5 flex justify-center">
                  <AttendancePenaltyBadges row={row} />
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الإضافي</div>
                <div className="mt-0.5">
                  {row.overtimeHours > 0 ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 font-mono tabular-nums">
                      +{row.overtimeHours} س
                    </span>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </div>
              </div>
            </div>

            {row.notes && (
              <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100 break-words">
                {row.notes}
              </div>
            )}

            {/* Actions Footer */}
            <div className="pt-2 border-t border-slate-100">
              <AttendanceRowActions
                row={row}
                canCreate={canCreate}
                hasManualLogs={manualEmployeesSet.has(String(emp.id))}
                onQuickToggle={onQuickToggle}
                onResetManualDay={onResetManualDay}
                onViewDetails={onViewDetails}
                variant="card"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
