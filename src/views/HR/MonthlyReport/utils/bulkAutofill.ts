import type { HREmployee, HRAttendanceLog, HRShift } from '../../../../types';

const parseMins = (t: string) => {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export function generateMissingDayLogs(
  selectedEmployee: HREmployee,
  targetDate: string,
  empShifts: HRShift[],
  dayShift: HRShift,
  existingDayLogs: HRAttendanceLog[]
): HRAttendanceLog[] {
  const existingPunches = existingDayLogs.map((l) => l.checkTime.slice(11, 16));

  const isTimeCovered = (timeStr: string) => {
    const tMins = parseMins(timeStr);
    return existingPunches.some((p) => Math.abs(parseMins(p) - tMins) <= 45);
  };

  const newPunchLogs: HRAttendanceLog[] = [];
  const timestamp = Date.now();

  if (empShifts.length > 1) {
    const s1 = empShifts[0];
    const s2 = empShifts[1];

    if (!isTimeCovered(s1.startTime || '08:00')) {
      newPunchLogs.push({
        id: `MANUAL_P1_IN_${selectedEmployee.id}_${timestamp}_1`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s1.startTime || '08:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة سريعة: دخول (${s1.name})`,
      });
    }
    if (!isTimeCovered(s1.endTime || '13:00')) {
      newPunchLogs.push({
        id: `MANUAL_P1_OUT_${selectedEmployee.id}_${timestamp}_2`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s1.endTime || '13:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة سريعة: خروج (${s1.name})`,
      });
    }
    if (!isTimeCovered(s2.startTime || '14:00')) {
      newPunchLogs.push({
        id: `MANUAL_P2_IN_${selectedEmployee.id}_${timestamp}_3`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s2.startTime || '14:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة سريعة: دخول (${s2.name})`,
      });
    }
    if (!isTimeCovered(s2.endTime || '18:00')) {
      newPunchLogs.push({
        id: `MANUAL_P2_OUT_${selectedEmployee.id}_${timestamp}_4`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s2.endTime || '18:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة سريعة: خروج (${s2.name})`,
      });
    }
  } else if (dayShift.isSplitShift && dayShift.splitBreakStart && dayShift.splitBreakEnd) {
    const s = dayShift;
    if (!isTimeCovered(s.startTime || '09:00')) {
      newPunchLogs.push({
        id: `MANUAL_P1_IN_${selectedEmployee.id}_${timestamp}_1`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.startTime || '09:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة سريعة: دخول صباحي (${s.name})`,
      });
    }
    if (!isTimeCovered(s.splitBreakStart || '13:00')) {
      newPunchLogs.push({
        id: `MANUAL_P1_OUT_${selectedEmployee.id}_${timestamp}_2`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.splitBreakStart || '13:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة سريعة: خروج صباحي (${s.name})`,
      });
    }
    if (!isTimeCovered(s.splitBreakEnd || '14:00')) {
      newPunchLogs.push({
        id: `MANUAL_P2_IN_${selectedEmployee.id}_${timestamp}_3`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.splitBreakEnd || '14:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة سريعة: دخول مسائي (${s.name})`,
      });
    }
    if (!isTimeCovered(s.endTime || '18:00')) {
      newPunchLogs.push({
        id: `MANUAL_P2_OUT_${selectedEmployee.id}_${timestamp}_4`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.endTime || '18:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة سريعة: خروج مسائي (${s.name})`,
      });
    }
  } else {
    const s = dayShift;
    if (!isTimeCovered(s.startTime || '08:00')) {
      newPunchLogs.push({
        id: `MANUAL_IN_${selectedEmployee.id}_${timestamp}_1`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.startTime || '08:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة سريعة: دخول (${s.name})`,
      });
    }
    if (!isTimeCovered(s.endTime || '16:00')) {
      newPunchLogs.push({
        id: `MANUAL_OUT_${selectedEmployee.id}_${timestamp}_2`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${targetDate} ${s.endTime || '16:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة سريعة: خروج (${s.name})`,
      });
    }
  }

  return newPunchLogs;
}

export function generateMissingMonthLogs(
  selectedEmployee: HREmployee,
  workDaysToFill: Array<{ date: string }>,
  targetShifts: HRShift[]
): HRAttendanceLog[] {
  const newLogs: HRAttendanceLog[] = [];

  workDaysToFill.forEach((day, dIdx) => {
    targetShifts.forEach((s, sIdx) => {
      newLogs.push({
        id: `MANUAL_IN_${selectedEmployee.id}_${day.date}_${dIdx}_${sIdx}`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${day.date} ${s.startTime || '08:00'}:00`,
        checkType: 'I',
        source: 'manual',
        notes: `تعبئة شهرية شاملة (${s.name})`,
      });
      newLogs.push({
        id: `MANUAL_OUT_${selectedEmployee.id}_${day.date}_${dIdx}_${sIdx}`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${day.date} ${s.endTime || '16:00'}:00`,
        checkType: 'O',
        source: 'manual',
        notes: `تعبئة شهرية شاملة (${s.name})`,
      });
    });
  });

  return newLogs;
}
