import type {
  HRAttendanceLog,
  HRDayAttendanceAnalysis,
  HREmployee,
  HRShift,
} from '../../../../types';
import type { ViewingSlot } from '../types';
import { parseTimeMins } from './attendanceHelpers';

interface BuildViewingSlotsParams {
  viewingEmp: HREmployee | null;
  viewingRow: HRDayAttendanceAnalysis | null;
  viewingEmpLogs: HRAttendanceLog[];
  empShifts: HRShift[];
  fallbackShift?: HRShift;
}

const DEFAULT_FALLBACK_SHIFT: HRShift = {
  id: 'default',
  startTime: '08:00',
  endTime: '16:00',
  name: 'الوردية العامة',
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  workHours: 8,
};

function isManualLog(log: HRAttendanceLog | null | undefined): boolean {
  if (!log) return false;
  return log.source === 'manual' || Boolean(log.notes && log.notes.includes('يدو'));
}

/** Derives expected punch slots (single or dual/split shift) and matches them against daily logs. */
export function buildViewingSlots({
  viewingEmp,
  viewingRow,
  viewingEmpLogs,
  empShifts,
  fallbackShift,
}: BuildViewingSlotsParams): ViewingSlot[] {
  if (!viewingEmp || !viewingRow) return [];

  const validLogs = (viewingEmpLogs || []).filter(l => l && l.checkType !== 'ABSENT');
  let periods: Array<{
    periodIndex: number;
    periodName: string;
    startTime: string;
    endTime: string;
    workHours: number;
  }> = [];

  if (empShifts.length > 1) {
    periods = empShifts.map((s, idx) => ({
      periodIndex: idx + 1,
      periodName: s.name,
      startTime: s.startTime || '08:00',
      endTime: s.endTime || '16:00',
      workHours: Number(s.workHours) || 4,
    }));
  } else {
    const s = empShifts[0] || fallbackShift || DEFAULT_FALLBACK_SHIFT;
    if (s.isSplitShift && s.splitBreakStart && s.splitBreakEnd) {
      periods = [
        {
          periodIndex: 1,
          periodName: `${s.name} (الفترة الصباحية)`,
          startTime: s.startTime,
          endTime: s.splitBreakStart,
          workHours: Math.max(0, (parseTimeMins(s.splitBreakStart) - parseTimeMins(s.startTime)) / 60),
        },
        {
          periodIndex: 2,
          periodName: `${s.name} (الفترة المسائية)`,
          startTime: s.splitBreakEnd,
          endTime: s.endTime,
          workHours: Math.max(0, (parseTimeMins(s.endTime) - parseTimeMins(s.splitBreakEnd)) / 60),
        },
      ];
    } else {
      periods = [
        {
          periodIndex: 1,
          periodName: s.name,
          startTime: s.startTime || '08:00',
          endTime: s.endTime || '16:00',
          workHours: Number(s.workHours) || 8,
        },
      ];
    }
  }

  const isAutoNonZk =
    (viewingEmp.isZkLinked === false || viewingEmp.attendanceMode === 'overtime_only') &&
    validLogs.length === 0 &&
    viewingRow.status === 'present';

  if (periods.length === 1) {
    const p = periods[0];
    const midMins = Math.round((parseTimeMins(p.startTime) + parseTimeMins(p.endTime)) / 2);

    let inLog: HRAttendanceLog | null = null;
    let outLog: HRAttendanceLog | null = null;

    if (validLogs.length === 1) {
      const logMins = parseTimeMins((validLogs[0].checkTime || '').slice(11, 16));
      if (logMins <= midMins) inLog = validLogs[0];
      else outLog = validLogs[0];
    } else if (validLogs.length >= 2) {
      inLog = validLogs[0];
      outLog = validLogs[validLogs.length - 1];
    }

    return [
      {
        id: 'slot_p1_in',
        key: 'p1_in',
        periodName: p.periodName,
        periodIndex: 1,
        type: 'I',
        label: 'دخول (حضور)',
        scheduledTime: p.startTime,
        matchedLog: inLog,
        recordedTime: inLog ? inLog.checkTime.slice(11, 16) : (isAutoNonZk ? p.startTime : null),
        isManual: isManualLog(inLog),
        isAutoApproved: !inLog && isAutoNonZk,
      },
      {
        id: 'slot_p1_out',
        key: 'p1_out',
        periodName: p.periodName,
        periodIndex: 1,
        type: 'O',
        label: 'خروج (انصراف)',
        scheduledTime: p.endTime,
        matchedLog: outLog,
        recordedTime: outLog ? outLog.checkTime.slice(11, 16) : (isAutoNonZk ? p.endTime : null),
        isManual: isManualLog(outLog),
        isAutoApproved: !outLog && isAutoNonZk,
      },
    ];
  }

  const p1 = periods[0];
  const p2 = periods[1];
  const splitMidpoint = Math.round((parseTimeMins(p1.endTime) + parseTimeMins(p2.startTime)) / 2);

  const mLogs = validLogs.filter(l => parseTimeMins((l.checkTime || '').slice(11, 16)) <= splitMidpoint);
  const eLogs = validLogs.filter(l => parseTimeMins((l.checkTime || '').slice(11, 16)) > splitMidpoint);

  let p1In: HRAttendanceLog | null = null;
  let p1Out: HRAttendanceLog | null = null;
  let p2In: HRAttendanceLog | null = null;
  let p2Out: HRAttendanceLog | null = null;

  if (validLogs.length === 1) {
    if (mLogs.length === 1) p1In = mLogs[0];
    else p2In = eLogs[0];
  } else if (mLogs.length === 1 && eLogs.length === 1) {
    p1In = mLogs[0];
    p2Out = eLogs[0];
  } else {
    if (mLogs.length >= 1) {
      p1In = mLogs[0];
      if (mLogs.length >= 2) p1Out = mLogs[mLogs.length - 1];
    }
    if (eLogs.length >= 1) {
      p2In = eLogs[0];
      if (eLogs.length >= 2) p2Out = eLogs[eLogs.length - 1];
    }
  }

  const makeSlot = (
    id: string,
    key: string,
    periodName: string,
    periodIndex: number,
    type: 'I' | 'O',
    scheduledTime: string,
    matchedLog: HRAttendanceLog | null,
  ): ViewingSlot => ({
    id,
    key,
    periodName,
    periodIndex,
    type,
    label: `${type === 'I' ? 'دخول' : 'خروج'} - ${periodName} (${type === 'I' ? 'حضور' : 'انصراف'})`,
    scheduledTime,
    matchedLog,
    recordedTime: matchedLog ? matchedLog.checkTime.slice(11, 16) : (isAutoNonZk ? scheduledTime : null),
    isManual: isManualLog(matchedLog),
    isAutoApproved: !matchedLog && isAutoNonZk,
  });

  return [
    makeSlot('slot_p1_in', 'p1_in', p1.periodName, 1, 'I', p1.startTime, p1In),
    makeSlot('slot_p1_out', 'p1_out', p1.periodName, 1, 'O', p1.endTime, p1Out),
    makeSlot('slot_p2_in', 'p2_in', p2.periodName, 2, 'I', p2.startTime, p2In),
    makeSlot('slot_p2_out', 'p2_out', p2.periodName, 2, 'O', p2.endTime, p2Out),
  ];
}
