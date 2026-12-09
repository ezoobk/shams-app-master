import React from 'react';
import type {
  HRMonthAttendanceAnalysis,
  HRShift,
} from '../../../../types';
import type { SlotKey } from '../types';
import { Card } from '../../../../components/ui/Card';
import { DayActions, DayLateEarly, DayOvertime, DayStatusBadge, PunchSlot } from './TimecardParts';
import { TIMECARD_SLOTS, dayHasMissingPunches, dayName, daySlotTimes } from '../utils/timecardHelpers';

export interface EmployeeTimecardTableProps {
  timecardData: HRMonthAttendanceAnalysis;
  manualModifiedDatesSet: Set<string>;
  punchingCell: string | null;
  hasCreatePermission: boolean;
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

export const EmployeeTimecardTable: React.FC<EmployeeTimecardTableProps> = ({
  timecardData,
  manualModifiedDatesSet,
  punchingCell,
  hasCreatePermission,
  onOpenDayModal,
  onDirectCellPunch,
  onFillAllMissingForDay,
  onQuickToggleAttendanceForDay,
  onResetManualDay,
  getSlotScheduledTime,
}) => (
  <Card flush>
    <div className="relative w-full overflow-x-auto">
      <table className="w-full text-start text-xs">
        <thead className="border-b border-border-subtle bg-surface-muted text-ink-muted">
          <tr>
            <th scope="col" className="w-10 px-2 py-3 text-center font-semibold">
              اليوم
            </th>
            <th scope="col" className="px-2 py-3 text-start font-semibold">
              التاريخ
            </th>
            <th scope="col" className="px-2 py-3 text-start font-semibold">
              الوردية
            </th>
            {TIMECARD_SLOTS.map(s => (
              <th key={s.key} scope="col" className="px-1.5 py-3 text-center font-semibold">
                {s.label}
              </th>
            ))}
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              ساعات العمل
            </th>
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              التأخير والخروج
            </th>
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              الإضافي
            </th>
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              الحالة
            </th>
            <th scope="col" className="px-2 py-3 text-center font-semibold">
              <span className="sr-only">إجراءات</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {timecardData.dailyDetails.map((day, idx) => {
            const times = daySlotTimes(day);
            return (
              <tr
                key={day.date}
                className={`transition-colors ${
                  day.status === 'weekend'
                    ? 'bg-surface-muted/60 text-ink-muted'
                    : day.status === 'absent'
                      ? 'bg-danger-soft/40'
                      : 'hover:bg-surface-muted/60'
                }`}
              >
                <td className="px-2 py-2 text-center font-mono font-bold text-ink-muted">{idx + 1}</td>
                <td className="whitespace-nowrap px-2 py-2">
                  <div className="font-bold text-ink">{dayName(day.date)}</div>
                  <div dir="ltr" className="text-end font-mono text-[11px] text-ink-muted">
                    {day.date}
                  </div>
                </td>
                <td className="px-2 py-2 text-ink-muted">{day.shift.name}</td>
                {TIMECARD_SLOTS.map(s => (
                  <td key={s.key} className="px-1.5 py-2 text-center">
                    <PunchSlot
                      day={day}
                      slotKey={s.key}
                      label={s.label}
                      time={times[s.key]}
                      punchingCell={punchingCell}
                      onOpenDayModal={onOpenDayModal}
                      onDirectCellPunch={onDirectCellPunch}
                      getSlotScheduledTime={getSlotScheduledTime}
                    />
                  </td>
                ))}
                <td className="px-2 py-2 text-center font-bold tabular-nums text-ink">
                  {day.workedHours > 0 ? `${day.workedHours} س` : <span className="text-ink-muted/60">-</span>}
                </td>
                <td className="px-2 py-2 text-center">
                  <DayLateEarly day={day} />
                </td>
                <td className="px-2 py-2 text-center">
                  <DayOvertime hours={day.overtimeHours} />
                </td>
                <td className="px-2 py-2 text-center">
                  <DayStatusBadge day={day} />
                </td>
                <td className="px-1.5 py-2">
                  <DayActions
                    day={day}
                    compact
                    canFill={hasCreatePermission && dayHasMissingPunches(day)}
                    hasCreatePermission={hasCreatePermission}
                    isManualModified={manualModifiedDatesSet.has(day.date)}
                    onOpenDayModal={onOpenDayModal}
                    onFillAllMissingForDay={onFillAllMissingForDay}
                    onQuickToggleAttendanceForDay={onQuickToggleAttendanceForDay}
                    onResetManualDay={onResetManualDay}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </Card>
);
