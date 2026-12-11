import React from 'react';
import { CalendarX } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { AttendancePenaltyBadges, AttendanceStatusBadge } from './AttendanceStatusBadge';
import { AttendanceRowActions } from './AttendanceRowActions';
import { AttendanceAvatar, AttendanceEmployeeTags, AttendanceOvertime } from './AttendanceEmployeeTags';

interface AttendanceCardsGridProps {
  rows: HRDayAttendanceAnalysis[];
  canCreate: boolean;
  manualEmployeesSet: Set<string>;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
}

/** Cards view showing every attendance field and action. */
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
      <EmptyState
        icon={CalendarX}
        title="لا توجد سجلات"
        description="لا توجد سجلات مطابقة للبحث أو التاريخ المختار."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((row, idx) => {
        const emp = row.employee;
        const firstIn = row.morningIn || row.firstIn;
        const lastOut = row.eveningOut || row.lastOut;

        return (
          <Card as="article" key={emp.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <AttendanceAvatar emp={emp} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold tabular-nums text-ink-muted">#{idx + 1}</span>
                    <h4 className="break-words text-sm font-bold text-ink">{emp.name}</h4>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <AttendanceEmployeeTags emp={emp} />
                    <span className="text-[11px] text-ink-muted">
                      {emp.deptName || 'عام'} • {emp.jobTitle || 'موظف'}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    {emp.phone && <span className="font-mono tabular-nums">{emp.phone}</span>}
                    {emp.phone && <span aria-hidden>•</span>}
                    <span>{emp.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}</span>
                  </div>
                </div>
              </div>
              <div className="shrink-0">
                <AttendanceStatusBadge row={row} />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2 text-xs">
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: row.shift.color || '#2563eb' }}
                  aria-hidden
                />
                <span className="truncate">{row.shift.name}</span>
              </span>
              <span className="shrink-0 font-mono tabular-nums text-ink-muted">
                {row.shift.startTime}-{row.shift.endTime}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-control bg-success-soft p-2.5">
                <div className="text-[10px] font-bold text-ink-muted">أول بصمة (حضور)</div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-success-ink">{firstIn || '--:--'}</div>
                {row.morningOut && (
                  <div className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">خ ص: {row.morningOut}</div>
                )}
              </div>
              <div className="rounded-control bg-info-soft p-2.5">
                <div className="text-[10px] font-bold text-ink-muted">آخر بصمة (انصراف)</div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-info-ink">{lastOut || '--:--'}</div>
                {row.eveningIn && (
                  <div className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">د م: {row.eveningIn}</div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-control border border-border-subtle p-2.5 text-center text-xs">
              <div>
                <div className="text-[10px] text-ink-muted">ساعات العمل</div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-ink">
                  {row.workedHours > 0 ? `${row.workedHours} س` : '-'}
                </div>
              </div>
              <div className="border-x border-border-subtle px-1">
                <div className="text-[10px] text-ink-muted">التأخير والخروج</div>
                <div className="mt-0.5 flex justify-center">
                  <AttendancePenaltyBadges row={row} />
                </div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">الإضافي</div>
                <div className="mt-0.5">
                  <AttendanceOvertime hours={row.overtimeHours} />
                </div>
              </div>
            </div>

            {row.notes && (
              <div className="break-words rounded-control bg-surface-muted px-2.5 py-1.5 text-[11px] text-ink-muted">
                {row.notes}
              </div>
            )}

            <div className="mt-auto border-t border-border-subtle pt-2">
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
          </Card>
        );
      })}
    </div>
  );
};
