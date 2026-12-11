import type { HRMonthAttendanceAnalysis } from '../../../../types';
import type { SlotKey } from '../types';

export type TimecardDay = HRMonthAttendanceAnalysis['dailyDetails'][number];

export const TIMECARD_SLOTS: { key: SlotKey; label: string }[] = [
  { key: 'p1_in', label: 'دخول ص (1)' },
  { key: 'p1_out', label: 'خروج ص (1)' },
  { key: 'p2_in', label: 'دخول م (2)' },
  { key: 'p2_out', label: 'خروج م (2)' },
];

/** The time shown in each of the four punch slots of a day (same fallbacks as before). */
export function daySlotTimes(day: TimecardDay): Record<SlotKey, string | null | undefined> {
  return {
    p1_in: day.morningIn || (day.firstIn && !day.eveningIn ? day.firstIn : null),
    p1_out: day.morningOut,
    p2_in: day.eveningIn,
    p2_out:
      day.eveningOut ||
      (day.lastOut && day.lastOut !== day.morningIn && day.lastOut !== day.morningOut ? day.lastOut : null),
  };
}

/** Whether a working day still has punches that the quick fill can complete. */
export function dayHasMissingPunches(day: TimecardDay): boolean {
  return (
    day.status !== 'weekend' &&
    day.status !== 'leave' &&
    (day.workedHours === 0 ||
      day.status === 'absent' ||
      day.status === 'single_punch' ||
      !day.morningIn ||
      !day.morningOut ||
      (Boolean(day.shift?.isSplitShift || (day.shifts && day.shifts.length > 1)) && (!day.eveningIn || !day.eveningOut)))
  );
}

export function dayName(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('ar-LY', { weekday: 'long' });
}
