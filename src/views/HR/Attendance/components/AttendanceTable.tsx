import React from 'react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { AttendancePenaltyBadges, AttendanceStatusBadge } from './AttendanceStatusBadge';
import { AttendanceRowActions } from './AttendanceRowActions';
import { AttendanceAvatar, AttendanceEmployeeTags, AttendanceOvertime } from './AttendanceEmployeeTags';

interface AttendanceTableProps {
  rows: HRDayAttendanceAnalysis[];
  canCreate: boolean;
  manualEmployeesSet: Set<string>;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
}

const NO_TIME = <span className="text-ink-muted">--:--</span>;

/** Desktop 11-column attendance table. */
export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  rows,
  canCreate,
  manualEmployeesSet,
  onQuickToggle,
  onResetManualDay,
  onViewDetails,
}) => (
  <Card flush className="overflow-hidden">
    <div className="w-full overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border-subtle bg-surface-muted text-xs font-bold text-ink-muted">
          <tr>
            <th className="w-12 p-3 text-center">#</th>
            <th className="p-3 text-start">الموظف</th>
            <th className="p-3 text-start">القسم والوظيفة</th>
            <th className="p-3 text-start">الوردية المعتمدة</th>
            <th className="p-3 text-center">أول بصمة (حضور)</th>
            <th className="p-3 text-center">آخر بصمة (انصراف)</th>
            <th className="p-3 text-center">ساعات العمل</th>
            <th className="p-3 text-center">التأخير والخروج</th>
            <th className="p-3 text-center">الإضافي</th>
            <th className="p-3 text-center">الحالة</th>
            <th className="w-24 p-3 text-center">حركات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((row, idx) => {
            const emp = row.employee;
            const firstIn = row.morningIn || row.firstIn;
            const lastOut = row.eveningOut || row.lastOut;
            return (
              <tr key={emp.id} className="transition-colors hover:bg-surface-muted/60">
                <td className="p-3 text-center font-mono text-xs tabular-nums text-ink-muted">{idx + 1}</td>
                <td className="p-3">
                  <div className="flex items-center gap-2.5">
                    <AttendanceAvatar emp={emp} />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink">
                        <span>{emp.name}</span>
                        <AttendanceEmployeeTags emp={emp} />
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                        {emp.phone && <span className="font-mono tabular-nums">{emp.phone}</span>}
                        {emp.phone && <span aria-hidden>•</span>}
                        <span>{emp.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}</span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="p-3">
                  <div className="text-xs font-medium text-ink">{emp.deptName || 'عام'}</div>
                  <div className="text-[11px] text-ink-muted">{emp.jobTitle || 'موظف'}</div>
                </td>
                <td className="p-3">
                  <span className="inline-flex items-center gap-1.5 rounded-control bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: row.shift.color || '#2563eb' }}
                      aria-hidden
                    />
                    <span className="tabular-nums">
                      {row.shift.name} ({row.shift.startTime}-{row.shift.endTime})
                    </span>
                  </span>
                </td>
                <td className="p-3 text-center">
                  {firstIn ? (
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="rounded-control bg-success-soft px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-success-ink">
                        {firstIn}
                      </span>
                      {row.morningOut && (
                        <span className="font-mono text-[10px] tabular-nums text-ink-muted" title="خروج الفترة الصباحية">
                          خ ص: {row.morningOut}
                        </span>
                      )}
                    </div>
                  ) : (
                    NO_TIME
                  )}
                </td>
                <td className="p-3 text-center">
                  {lastOut ? (
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="rounded-control bg-info-soft px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-info-ink">
                        {lastOut}
                      </span>
                      {row.eveningIn && (
                        <span className="font-mono text-[10px] tabular-nums text-ink-muted" title="دخول الفترة المسائية">
                          د م: {row.eveningIn}
                        </span>
                      )}
                    </div>
                  ) : (
                    NO_TIME
                  )}
                </td>
                <td className="p-3 text-center font-mono font-bold tabular-nums text-ink">
                  {row.workedHours > 0 ? `${row.workedHours} س` : '-'}
                </td>
                <td className="p-3 text-center">
                  <AttendancePenaltyBadges row={row} />
                </td>
                <td className="p-3 text-center">
                  <AttendanceOvertime hours={row.overtimeHours} />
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
              <td colSpan={11} className="p-8 text-center text-sm text-ink-muted">
                لا توجد سجلات مطابقة للبحث أو التاريخ المختار.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Card>
);
