import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
} from '../../../src/types/index';

export function isLogMatchingEmployee(
  log: HRAttendanceLog | undefined | null,
  emp: HREmployee | undefined | null
): boolean {
  if (!log || !emp) return false;
  const isManual = log.source === 'manual' || (typeof log.id === 'string' && log.id.startsWith('MANUAL_'));
  if (isManual) {
    return String(log.userId) === String(emp.id);
  }
  if (emp.isZkLinked === false || !emp.badgeNumber || String(emp.badgeNumber).trim() === '') {
    return false;
  }
  const logBadge = String(log.badgeNumber || log.userId || '').trim();
  return logBadge === String(emp.badgeNumber).trim();
}

export function buildAttendanceLogsIndex(logs: HRAttendanceLog[]): Map<string, HRAttendanceLog[]> {
  const map = new Map<string, HRAttendanceLog[]>();
  for (let i = 0; i < logs.length; i++) {
    const l = logs[i];
    if (!l.checkTime) continue;
    const d = l.checkTime.slice(0, 10); // "YYYY-MM-DD"
    const isManual = l.source === 'manual' || (typeof l.id === 'string' && l.id.startsWith('MANUAL_'));

    if (isManual) {
      if (l.userId) {
        const k = `manual_${String(l.userId)}_${d}`;
        let arr = map.get(k);
        if (!arr) {
          arr = [];
          map.set(k, arr);
        }
        arr.push(l);
      }
    } else {
      const badge = String(l.badgeNumber || l.userId || '').trim();
      if (badge) {
        const k = `zk_${badge}_${d}`;
        let arr = map.get(k);
        if (!arr) {
          arr = [];
          map.set(k, arr);
        }
        arr.push(l);
      }
    }
  }
  return map;
}

export function parseMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function isWeekendDay(dateStr: string, weekendDays?: string[]): boolean {
  const dayOfWeekName = new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long' });
  const configuredWeekends = weekendDays || ['Friday'];
  return configuredWeekends.includes(dayOfWeekName);
}

export function findApprovedLeave(empId: string, dateStr: string, leaves: HRLeave[]): HRLeave | undefined {
  return leaves.find(l => {
    if (String(l.employeeId) !== String(empId)) return false;
    if (l.status === 'rejected') return false;
    return dateStr >= l.startDate && dateStr <= l.endDate;
  });
}

export const FALLBACK_DEFAULT_SHIFT: HRShift = {
  id: 'shift_default',
  name: 'الدوام الافتراضي (صباحي)',
  startTime: '08:00',
  endTime: '17:00',
  lateGraceMinutes: 10,
  earlyGraceMinutes: 10,
  workHours: 8,
  color: '#2563eb',
  isSplitShift: false,
};

export function getEmployeeShifts(
  emp: HREmployee,
  shifts: HRShift[],
  defaultShiftId?: string
): HRShift[] {
  const defaultShift = shifts.find(s => s.id === defaultShiftId) || shifts[0] || FALLBACK_DEFAULT_SHIFT;
  const ids: string[] = Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0
    ? emp.shiftIds
    : (emp.shiftId ? [emp.shiftId] : []);

  if (ids.length === 0) {
    return [defaultShift];
  }

  const foundShifts = ids
    .map(id => shifts.find(s => s.id === id))
    .filter((s): s is HRShift => !!s);

  if (foundShifts.length === 0) {
    return [defaultShift];
  }

  return [...foundShifts].sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
}

export function getEmployeeShift(
  emp: HREmployee,
  shifts: HRShift[],
  defaultShiftId?: string
): HRShift {
  const empShifts = getEmployeeShifts(emp, shifts, defaultShiftId);
  if (empShifts.length === 1) return empShifts[0];

  const totalWorkHours = empShifts.reduce((sum, s) => {
    const span = Math.max(0, (parseMinutes(s.endTime) - parseMinutes(s.startTime)) / 60);
    const wh = (s.workHours && s.workHours <= span) ? Number(s.workHours) : span;
    return sum + wh;
  }, 0);

  return {
    id: empShifts.map(s => s.id).join('+'),
    name: empShifts.map(s => s.name).join(' + '),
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

const byCheckTime = (a: HRAttendanceLog, b: HRAttendanceLog) => a.checkTime.localeCompare(b.checkTime);

/**
 * The employee's punches of one day, earliest first. The first is read as arriving and the last as
 * leaving, and the database returns the newest first, so the order is always set here.
 */
export function getDayLogsForEmployee(
  emp: HREmployee,
  dateStr: string,
  logsIndex: Map<string, HRAttendanceLog[]>
): HRAttendanceLog[] {
  const manualKey = `manual_${String(emp.id)}_${dateStr}`;
  const manualLogs = logsIndex.get(manualKey) || [];

  let zkLogs: HRAttendanceLog[] = [];
  if (emp.isZkLinked !== false && emp.badgeNumber && String(emp.badgeNumber).trim() !== '') {
    const zkKey = `zk_${String(emp.badgeNumber).trim()}_${dateStr}`;
    zkLogs = logsIndex.get(zkKey) || [];
  }

  if (manualLogs.length === 0) return [...zkLogs].sort(byCheckTime);
  if (zkLogs.length === 0) return [...manualLogs].sort(byCheckTime);

  const seen = new Set<string>();
  const combined: HRAttendanceLog[] = [];
  for (let i = 0; i < manualLogs.length; i++) {
    seen.add(manualLogs[i].id);
    combined.push(manualLogs[i]);
  }
  for (let i = 0; i < zkLogs.length; i++) {
    if (!seen.has(zkLogs[i].id)) combined.push(zkLogs[i]);
  }

  return combined.sort(byCheckTime);
}
