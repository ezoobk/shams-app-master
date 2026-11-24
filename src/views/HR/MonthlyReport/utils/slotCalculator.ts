import type {
  HREmployee,
  HRAttendanceLog,
  HRShift,
  HRDayAttendanceAnalysis,
} from '../../../../types';
import type { ViewingSlot, SlotKey } from '../types';

export const parseTimeMins = (t: string): number => {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function calculateEditingSlots(
  selectedEmployee: HREmployee,
  editingDayAnalysis: HRDayAttendanceAnalysis,
  _editingDayDate: string,
  editingDayLogs: HRAttendanceLog[],
  empShifts: HRShift[],
  shifts: HRShift[]
): ViewingSlot[] {
  const validLogs = editingDayLogs.filter((l) => l.checkType !== 'ABSENT');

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
    const fallbackShift: HRShift = {
      id: 'default',
      name: 'الوردية العامة',
      startTime: '08:00',
      endTime: '16:00',
      workHours: 8,
      isSplitShift: false,
      lateGraceMinutes: 0,
      earlyGraceMinutes: 0,
    };
    const s = empShifts[0] || shifts[0] || fallbackShift;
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

  const slots: ViewingSlot[] = [];

  if (periods.length === 1) {
    const p = periods[0];
    const pStartMins = parseTimeMins(p.startTime);
    const pEndMins = parseTimeMins(p.endTime);
    const midMins = Math.round((pStartMins + pEndMins) / 2);

    let inLog: HRAttendanceLog | null = null;
    let outLog: HRAttendanceLog | null = null;

    if (validLogs.length === 1) {
      const logMins = parseTimeMins(validLogs[0].checkTime.slice(11, 16));
      if (logMins <= midMins) {
        inLog = validLogs[0];
      } else {
        outLog = validLogs[0];
      }
    } else if (validLogs.length >= 2) {
      inLog = validLogs[0];
      outLog = validLogs[validLogs.length - 1];
    }

    const isAutoNonZk =
      (selectedEmployee.isZkLinked === false || selectedEmployee.attendanceMode === 'overtime_only') &&
      validLogs.length === 0 &&
      editingDayAnalysis.status === 'present';

    slots.push({
      id: `slot_p1_in`,
      key: 'p1_in',
      periodName: p.periodName,
      periodIndex: 1,
      type: 'I',
      label: 'دخول (حضور)',
      scheduledTime: p.startTime,
      matchedLog: inLog,
      recordedTime: inLog ? inLog.checkTime.slice(11, 16) : isAutoNonZk ? p.startTime : null,
      isManual: inLog ? inLog.source === 'manual' || Boolean(inLog.notes && inLog.notes.includes('يدو')) : false,
      isAutoApproved: !inLog && isAutoNonZk,
    });

    slots.push({
      id: `slot_p1_out`,
      key: 'p1_out',
      periodName: p.periodName,
      periodIndex: 1,
      type: 'O',
      label: 'خروج (انصراف)',
      scheduledTime: p.endTime,
      matchedLog: outLog,
      recordedTime: outLog ? outLog.checkTime.slice(11, 16) : isAutoNonZk ? p.endTime : null,
      isManual: outLog ? outLog.source === 'manual' || Boolean(outLog.notes && outLog.notes.includes('يدو')) : false,
      isAutoApproved: !outLog && isAutoNonZk,
    });
  } else {
    const p1 = periods[0];
    const p2 = periods[1];
    const splitMidpoint = Math.round((parseTimeMins(p1.endTime) + parseTimeMins(p2.startTime)) / 2);

    const mLogs = validLogs.filter((l) => parseTimeMins(l.checkTime.slice(11, 16)) <= splitMidpoint);
    const eLogs = validLogs.filter((l) => parseTimeMins(l.checkTime.slice(11, 16)) > splitMidpoint);

    let p1In: HRAttendanceLog | null = null;
    let p1Out: HRAttendanceLog | null = null;
    let p2In: HRAttendanceLog | null = null;
    let p2Out: HRAttendanceLog | null = null;

    if (validLogs.length === 1) {
      if (mLogs.length === 1) {
        p1In = mLogs[0];
      } else {
        p2In = eLogs[0];
      }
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

    const isAutoNonZk =
      (selectedEmployee.isZkLinked === false || selectedEmployee.attendanceMode === 'overtime_only') &&
      validLogs.length === 0 &&
      editingDayAnalysis.status === 'present';

    slots.push({
      id: `slot_p1_in`,
      key: 'p1_in',
      periodName: p1.periodName,
      periodIndex: 1,
      type: 'I',
      label: `دخول - ${p1.periodName} (حضور)`,
      scheduledTime: p1.startTime,
      matchedLog: p1In,
      recordedTime: p1In ? p1In.checkTime.slice(11, 16) : isAutoNonZk ? p1.startTime : null,
      isManual: p1In ? p1In.source === 'manual' || Boolean(p1In.notes && p1In.notes.includes('يدو')) : false,
      isAutoApproved: !p1In && isAutoNonZk,
    });

    slots.push({
      id: `slot_p1_out`,
      key: 'p1_out',
      periodName: p1.periodName,
      periodIndex: 1,
      type: 'O',
      label: `خروج - ${p1.periodName} (انصراف)`,
      scheduledTime: p1.endTime,
      matchedLog: p1Out,
      recordedTime: p1Out ? p1Out.checkTime.slice(11, 16) : isAutoNonZk ? p1.endTime : null,
      isManual: p1Out ? p1Out.source === 'manual' || Boolean(p1Out.notes && p1Out.notes.includes('يدو')) : false,
      isAutoApproved: !p1Out && isAutoNonZk,
    });

    slots.push({
      id: `slot_p2_in`,
      key: 'p2_in',
      periodName: p2.periodName,
      periodIndex: 2,
      type: 'I',
      label: `دخول - ${p2.periodName} (حضور)`,
      scheduledTime: p2.startTime,
      matchedLog: p2In,
      recordedTime: p2In ? p2In.checkTime.slice(11, 16) : isAutoNonZk ? p2.startTime : null,
      isManual: p2In ? p2In.source === 'manual' || Boolean(p2In.notes && p2In.notes.includes('يدو')) : false,
      isAutoApproved: !p2In && isAutoNonZk,
    });

    slots.push({
      id: `slot_p2_out`,
      key: 'p2_out',
      periodName: p2.periodName,
      periodIndex: 2,
      type: 'O',
      label: `خروج - ${p2.periodName} (انصراف)`,
      scheduledTime: p2.endTime,
      matchedLog: p2Out,
      recordedTime: p2Out ? p2Out.checkTime.slice(11, 16) : isAutoNonZk ? p2.endTime : null,
      isManual: p2Out ? p2Out.source === 'manual' || Boolean(p2Out.notes && p2Out.notes.includes('يدو')) : false,
      isAutoApproved: !p2Out && isAutoNonZk,
    });
  }

  return slots;
}

export function resolveSlotScheduledTime(
  slotKey: SlotKey,
  _selectedEmployee: HREmployee | undefined,
  dayShift?: HRShift,
  dayShifts?: HRShift[],
  defaultShift?: HRShift
): string {
  const empShifts = dayShifts && dayShifts.length > 0 ? dayShifts : [];

  if (empShifts.length > 1) {
    const s1 = empShifts[0];
    const s2 = empShifts[1];
    switch (slotKey) {
      case 'p1_in': return s1.startTime || '08:00';
      case 'p1_out': return s1.endTime || '13:00';
      case 'p2_in': return s2.startTime || '14:00';
      case 'p2_out': return s2.endTime || '18:00';
    }
  }

  const s = dayShift || defaultShift || {
    startTime: '08:00',
    endTime: '16:00',
    isSplitShift: false,
  };

  if (s.isSplitShift && s.splitBreakStart && s.splitBreakEnd) {
    switch (slotKey) {
      case 'p1_in': return s.startTime || '09:00';
      case 'p1_out': return s.splitBreakStart || '13:00';
      case 'p2_in': return s.splitBreakEnd || '14:00';
      case 'p2_out': return s.endTime || '18:00';
    }
  }

  switch (slotKey) {
    case 'p1_in': return s.startTime || '08:00';
    case 'p1_out': return s.endTime || '16:00';
    case 'p2_in': return s.startTime || '08:00';
    case 'p2_out': return s.endTime || '16:00';
  }
}
