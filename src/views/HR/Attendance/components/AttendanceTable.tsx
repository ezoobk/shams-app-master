import React from 'react';
import { UserCheck } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import { AttendancePenaltyBadges, AttendanceStatusBadge } from './AttendanceStatusBadge';
import { AttendanceRowActions } from './AttendanceRowActions';

interface AttendanceTableProps {
  rows: HRDayAttendanceAnalysis[];
  canCreate: boolean;
  manualEmployeesSet: Set<string>;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
}

/** Desktop 11-column attendance table preserving exact layout and tabular typography. */
export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  rows,
  canCreate,
  manualEmployeesSet,
  onQuickToggle,
  onResetManualDay,
  onViewDetails,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
          <tr>
            <th className="p-3.5 w-12 text-center">#</th>
            <th className="p-3.5">الموظف</th>
            <th className="p-3.5">القسم والوظيفة</th>
            <th className="p-3.5">الوردية المعتمدة</th>
            <th className="p-3.5 text-center">أول بصمة (حضور)</th>
            <th className="p-3.5 text-center">آخر بصمة (انصراف)</th>
            <th className="p-3.5 text-center">ساعات العمل</th>
            <th className="p-3.5 text-center">التأخير والخروج</th>
            <th className="p-3.5 text-center">الإضافي</th>
            <th className="p-3.5 text-center">الحالة</th>
            <th className="p-3.5 w-24 text-center">حركات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, idx) => {
            const emp = row.employee;
            return (
              <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="p-3 text-center text-slate-400 font-mono tabular-nums text-xs">{idx + 1}</td>
                <td className="p-3">
                  <div className="flex items-center gap-2.5">
                    {emp.isZkLinked === false ? (
                      <span
                        className="w-7 h-7 rounded-full bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center shrink-0"
                        title="موظف غير مربوط بجهاز البصمة"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 font-black text-xs flex items-center justify-center font-mono tabular-nums shrink-0">
                        {emp.badgeNumber || emp.id}
                      </span>
                    )}
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{emp.name}</span>
                        {emp.isZkLinked === false && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-purple-50 text-purple-700 border border-purple-200 rounded shrink-0">
                            بدون بصمة
                          </span>
                        )}
                        {emp.isZkLinked !== false && emp.attendanceMode === 'overtime_only' && (
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-800 border border-amber-200 rounded shrink-0"
                            title="دوام رسمي معتمد - البصمة لاحتساب الإضافي فقط"
                          >
                            إضافي فقط
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        {emp.phone && <span className="font-mono tabular-nums">{emp.phone}</span>}
                        {emp.phone && <span className="text-slate-300">•</span>}
                        <span className="font-medium text-slate-500">
                          {emp.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}
                        </span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="p-3">
                  <div className="text-xs font-medium text-slate-800">{emp.deptName || 'عام'}</div>
                  <div className="text-[11px] text-slate-400">{emp.jobTitle || 'موظف'}</div>
                </td>
                <td className="p-3">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: row.shift.color || '#2563eb' }} />
                    <span className="tabular-nums">
                      {row.shift.name} ({row.shift.startTime}-{row.shift.endTime})
                    </span>
                  </span>
                </td>
                <td className="p-3 text-center font-mono tabular-nums font-bold text-slate-800">
                  {row.morningIn || row.firstIn ? (
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-xs font-mono tabular-nums">
                        {row.morningIn || row.firstIn}
                      </span>
                      {row.morningOut && (
                        <span
                          className="text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums"
                          title="خروج الفترة الصباحية"
                        >
                          خ ص: {row.morningOut}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-300">--:--</span>
                  )}
                </td>
                <td className="p-3 text-center font-mono tabular-nums font-bold text-slate-800">
                  {row.eveningOut || row.lastOut ? (
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-xs font-mono tabular-nums">
                        {row.eveningOut || row.lastOut}
                      </span>
                      {row.eveningIn && (
                        <span
                          className="text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums"
                          title="دخول الفترة المسائية"
                        >
                          د م: {row.eveningIn}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-300">--:--</span>
                  )}
                </td>
                <td className="p-3 text-center font-mono tabular-nums font-bold">
                  {row.workedHours > 0 ? `${row.workedHours} س` : '-'}
                </td>
                <td className="p-3 text-center">
                  <AttendancePenaltyBadges row={row} />
                </td>
                <td className="p-3 text-center">
                  {row.overtimeHours > 0 ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 font-mono tabular-nums">
                      +{row.overtimeHours} س
                    </span>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </td>
                <td className="p-3 text-center">
                  <AttendanceStatusBadge row={row} />
                </td>
                <td className="p-3 text-center">
                  <AttendanceRowActions
                    row={row}
                    canCreate={canCreate}
                    hasManualLogs={manualEmployeesSet.has(String(emp.id))}
                    onQuickToggle={onQuickToggle}
                    onResetManualDay={onResetManualDay}
                    onViewDetails={onViewDetails}
                    variant="table"
                  />
                </td>
              </tr>
            );
          })}

          {rows.length === 0 && (
            <tr>
              <td colSpan={11} className="p-8 text-center text-slate-400">
                لا توجد سجلات مطابقة للبحث أو التاريخ المختار.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);
