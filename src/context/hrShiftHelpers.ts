import type { HRAttendanceLog, HREmployee, HRSettings, HRShift } from '../types';

export const DEFAULT_HR_SETTINGS: HRSettings = {
  zkConnectionMode: 'direct',
  zkDeviceIp: '192.168.16.200',
  zkDevicePort: 4370,
  zktecoDbPath: 'K:\\shams\\55\\ZKTeco\\att2000.mdb',
  defaultShiftId: '5',
  generalOvertimeMode: 'percent',
  generalOvertimePercent: 125,
  generalOvertimeFixedRate: 15,
  overtimeThresholdScope: 'per_period',
  minOvertimeMinutes: 30,
  maxDailyOvertimeHours: 4,
  maxMonthlyOvertimeHours: 60,
  missingPunchPenaltyEnabled: true,
  missingPunchPenaltyHours: 3,
  missingPunchApplyMode: 'per_punch',
  missingPunchIncludeBreakPunches: false,
  workDaysPerMonth: 26,
  standardHoursPerDay: 8,
  autoSyncEnabled: true,
  weekendDays: ['Friday'],
};

/** Accurately determines whether an attendance log belongs to a given employee (PIN vs DB ID). */
export function isLogMatchingEmployee(
  log: HRAttendanceLog | undefined | null,
  emp: HREmployee | undefined | null
): boolean {
  if (!log || !emp) return false;
  const isManual =
    log.source === 'manual' || (typeof log.id === 'string' && log.id.startsWith('MANUAL_'));
  if (isManual) {
    return String(log.userId) === String(emp.id);
  }
  if (emp.isZkLinked === false || !emp.badgeNumber || String(emp.badgeNumber).trim() === '') {
    return false;
  }
  const logBadge = String(log.badgeNumber || log.userId || '').trim();
  return logBadge === String(emp.badgeNumber).trim();
}

export function resolveDefaultShift(shifts: HRShift[], defaultShiftId?: string): HRShift {
  return (
    shifts.find((s) => s.isDefault || s.id === defaultShiftId || s.id === '5') || {
      id: 'default',
      name: 'دوام كامل',
      startTime: '08:00',
      endTime: '17:00',
      lateGraceMinutes: 10,
      earlyGraceMinutes: 10,
      workHours: 8,
      color: '#2563eb',
    }
  );
}

export function getEmployeeShiftsList(
  emp: HREmployee,
  shifts: HRShift[],
  defaultShift: HRShift
): HRShift[] {
  const ids: string[] =
    Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0
      ? emp.shiftIds
      : emp.shiftId
        ? [emp.shiftId]
        : [];
  if (ids.length === 0) return [defaultShift];
  const found = ids
    .map((id) => shifts.find((s) => s.id === id))
    .filter((s): s is HRShift => Boolean(s));
  if (found.length === 0) return [defaultShift];
  return [...found].sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
}

export function getCombinedEmployeeShift(
  emp: HREmployee,
  shifts: HRShift[],
  defaultShift: HRShift
): HRShift {
  const empShifts = getEmployeeShiftsList(emp, shifts, defaultShift);
  if (empShifts.length === 1) return empShifts[0];
  const parseM = (t: string) => {
    const [h, m] = (t || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const totalWorkHours = empShifts.reduce((sum, s) => {
    const span = Math.max(0, (parseM(s.endTime) - parseM(s.startTime)) / 60);
    const wh = s.workHours && s.workHours <= span ? Number(s.workHours) : span;
    return sum + wh;
  }, 0);
  return {
    id: empShifts.map((s) => s.id).join('+'),
    name: empShifts.map((s) => s.name).join(' + '),
    startTime: empShifts[0].startTime,
    endTime: empShifts[empShifts.length - 1].endTime,
    lateGraceMinutes: empShifts[0].lateGraceMinutes ?? 10,
    earlyGraceMinutes: empShifts[empShifts.length - 1].earlyGraceMinutes ?? 10,
    workHours: totalWorkHours,
    color: empShifts[0].color || '#2563eb',
    isSplitShift: true,
    splitBreakStart: empShifts[0].endTime,
    splitBreakEnd: empShifts[1]?.startTime,
  };
}
