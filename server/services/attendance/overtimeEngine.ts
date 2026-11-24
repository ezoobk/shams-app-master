import type {
  HREmployee,
  HRShift,
  HROvertimeRecord,
  HRDayAttendanceAnalysis,
  HRSettings,
} from '../../../src/types/index';
import { parseMinutes } from './helpers';
import type { PeriodDef } from './punchProcessor';

export interface ProcessOvertimeOnlyParams {
  emp: HREmployee;
  dateStr: string;
  primaryShift: HRShift;
  empShifts: HRShift[];
  punches: string[];
  periods: PeriodDef[];
  scheduledHours: number;
  isWeekend: boolean;
  hrSettings: HRSettings;
  overtimeRecords: HROvertimeRecord[];
}

export function processOvertimeOnlyDay({
  emp,
  dateStr,
  primaryShift,
  empShifts,
  punches,
  periods,
  scheduledHours,
  isWeekend,
  hrSettings,
  overtimeRecords,
}: ProcessOvertimeOnlyParams): HRDayAttendanceAnalysis {
  let rawOvertimeMins = 0;
  let p1OtMins = 0;
  let p2OtMins = 0;

  if (isWeekend) {
    if (punches.length > 1) {
      rawOvertimeMins = Math.max(0, parseMinutes(punches[punches.length - 1]) - parseMinutes(punches[0]));
    } else {
      rawOvertimeMins = Math.round(((scheduledHours || 8) * 60) / 2);
    }
  } else {
    if (periods.length === 1) {
      const p = periods[0];
      const earlyPunches = punches.filter(t => parseMinutes(t) < p.startMins);
      if (earlyPunches.length > 0) {
        rawOvertimeMins += (p.startMins - parseMinutes(earlyPunches[0]));
      }
      const latePunches = punches.filter(t => parseMinutes(t) > p.endMins);
      if (latePunches.length > 0) {
        rawOvertimeMins += (parseMinutes(latePunches[latePunches.length - 1]) - p.endMins);
      }
    } else {
      const p1 = periods[0];
      const p2 = periods[1];
      const p1Early = punches.filter(t => parseMinutes(t) < p1.startMins);
      if (p1Early.length > 0) p1OtMins += (p1.startMins - parseMinutes(p1Early[0]));
      const p2Late = punches.filter(t => parseMinutes(t) > p2.endMins);
      if (p2Late.length > 0) p2OtMins += (parseMinutes(p2Late[p2Late.length - 1]) - p2.endMins);
      const breakPunches = punches.filter(t => parseMinutes(t) > p1.endMins && parseMinutes(t) < p2.startMins);
      if (breakPunches.length > 1) {
        p1OtMins += Math.max(0, parseMinutes(breakPunches[breakPunches.length - 1]) - parseMinutes(breakPunches[0]));
      }
      rawOvertimeMins = p1OtMins + p2OtMins;
    }
  }

  const minOtMins = (primaryShift?.minOvertimeMinutes !== undefined && primaryShift.minOvertimeMinutes !== null && primaryShift.minOvertimeMinutes >= 0)
    ? primaryShift.minOvertimeMinutes
    : (hrSettings.minOvertimeMinutes !== undefined && hrSettings.minOvertimeMinutes !== null ? Number(hrSettings.minOvertimeMinutes) : 30);
  const thresholdScope = hrSettings.overtimeThresholdScope || 'per_period';

  if (periods.length > 1 && thresholdScope === 'per_period') {
    if (minOtMins > 0) {
      if (p1OtMins < minOtMins) p1OtMins = 0;
      if (p2OtMins < minOtMins) p2OtMins = 0;
    }
    rawOvertimeMins = p1OtMins + p2OtMins;
  } else {
    if (minOtMins > 0 && rawOvertimeMins < minOtMins) rawOvertimeMins = 0;
  }

  const maxDailyOtHours = (primaryShift?.maxDailyOvertimeHours !== undefined && primaryShift.maxDailyOvertimeHours !== null && primaryShift.maxDailyOvertimeHours >= 0)
    ? primaryShift.maxDailyOvertimeHours
    : (hrSettings.maxDailyOvertimeHours !== undefined && hrSettings.maxDailyOvertimeHours !== null ? Number(hrSettings.maxDailyOvertimeHours) : 4);
  if (maxDailyOtHours > 0 && rawOvertimeMins > maxDailyOtHours * 60) {
    rawOvertimeMins = maxDailyOtHours * 60;
  }

  let totalOtHours = Math.round((rawOvertimeMins / 60) * 10) / 10;
  const empOtRecords = overtimeRecords.filter(r => String(r.employeeId) === String(emp.id) && r.date === dateStr);
  if (empOtRecords.length > 0) {
    const approvedHours = empOtRecords.filter(r => r.status === 'approved').reduce((s, r) => s + (Number(r.hours) || 0), 0);
    if (empOtRecords.some(r => r.status === 'approved' || r.status === 'rejected')) {
      totalOtHours = Math.round(approvedHours * 10) / 10;
    }
  }

  return {
    employee: emp,
    date: dateStr,
    shift: primaryShift,
    shifts: empShifts,
    firstIn: punches[0] || null,
    lastOut: punches.length > 1 ? punches[punches.length - 1] : null,
    morningIn: punches[0] || null,
    morningOut: null,
    eveningIn: null,
    eveningOut: punches.length > 1 ? punches[punches.length - 1] : null,
    allPunches: punches,
    workedHours: isWeekend ? 0 : Number(primaryShift.workHours) || 8,
    scheduledHours,
    lateMinutes: 0,
    earlyMinutes: 0,
    overtimeHours: totalOtHours,
    missingPunchesCount: 0,
    missingPunchPenaltyMinutes: 0,
    status: isWeekend ? 'weekend' : 'present',
    notes: totalOtHours > 0 ? 'دوام معتمد + عمل إضافي' : 'دوام معتمد (بصمة للإضافي فقط)',
  };
}
