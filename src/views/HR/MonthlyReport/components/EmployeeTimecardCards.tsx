import React from 'react';
import type { HRMonthAttendanceAnalysis, HRShift } from '../../../../types';
import type { SlotKey } from '../types';
import { Card } from '../../../../components/ui/Card';
import { DayActions, DayLateEarly, DayOvertime, DayStatusBadge, PunchSlot } from './TimecardParts';
import { TIMECARD_SLOTS, dayHasMissingPunches, dayName, daySlotTimes } from '../utils/timecardHelpers';

interface EmployeeTimecardCardsProps {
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

/** Mobile-first day-by-day timecard cards preserving every slot punch button and day action. */
export const EmployeeTimecardCards: React.FC<EmployeeTimecardCardsProps> = ({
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
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {timecardData.dailyDetails.map((day, idx) => {
      const times = daySlotTimes(day);
      const tint =
        day.status === 'weekend' ? 'bg-surface-muted' : day.status === 'absent' ? 'bg-danger-soft/40' : '';
      return (
        <Card as="article" key={day.date} className={`space-y-3 !p-3.5 ${tint}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold tabular-nums text-ink-muted">#{idx + 1}</span>
                <span className="text-sm font-bold text-ink">{dayName(day.date)}</span>
                <span dir="ltr" className="font-mono text-xs tabular-nums text-ink-muted">
                  {day.date}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-ink-muted">{day.shift.name}</div>
            </div>
            <DayStatusBadge day={day} />
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {TIMECARD_SLOTS.map(s => (
              <div
                key={s.key}
                className="flex flex-col items-center justify-center gap-1 rounded-control bg-surface-muted/70 p-2"
              >
                <span className="text-[10px] font-semibold text-ink-muted">{s.label}</span>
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
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-control border border-border-subtle p-2 text-center text-xs">
            <div>
              <div className="text-[10px] text-ink-muted">ساعات العمل</div>
              <div className="mt-0.5 font-bold tabular-nums text-ink">
                {day.workedHours > 0 ? `${day.workedHours} س` : '-'}
              </div>
            </div>
            <div className="px-1">
              <div className="text-[10px] text-ink-muted">التأخير والخروج</div>
              <div className="mt-0.5 text-[10px]">
                <DayLateEarly day={day} />
              </div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">الإضافي</div>
              <div className="mt-0.5">
                <DayOvertime hours={day.overtimeHours} />
              </div>
            </div>
          </div>

          {day.notes && (
            <div className="break-words rounded-control bg-surface-muted px-2.5 py-1.5 text-[11px] text-ink-muted">
              {day.notes}
            </div>
          )}

          <div className="border-t border-border-subtle pt-2">
            <DayActions
              day={day}
              compact={false}
              canFill={hasCreatePermission && dayHasMissingPunches(day)}
              hasCreatePermission={hasCreatePermission}
              isManualModified={manualModifiedDatesSet.has(day.date)}
              onOpenDayModal={onOpenDayModal}
              onFillAllMissingForDay={onFillAllMissingForDay}
              onQuickToggleAttendanceForDay={onQuickToggleAttendanceForDay}
              onResetManualDay={onResetManualDay}
            />
          </div>
        </Card>
      );
    })}
  </div>
);
