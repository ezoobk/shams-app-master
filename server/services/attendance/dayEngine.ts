import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HROvertimeRecord,
  HRDayAttendanceAnalysis,
  HRSettings,
} from '../../../src/types/index';
import {
  isWeekendDay,
  findApprovedLeave,
  getEmployeeShift,
  getEmployeeShifts,
  getDayLogsForEmployee,
} from './helpers';
import { buildDayPeriods, processStandardPunches } from './punchProcessor';
import { processOvertimeOnlyDay } from './overtimeEngine';

export interface AnalyzeDayParams {
  dateStr: string;
  emp: HREmployee;
  shifts: HRShift[];
  logsIndex: Map<string, HRAttendanceLog[]>;
  leaves: HRLeave[];
  overtimeRecords?: HROvertimeRecord[];
  hrSettings: HRSettings;
}

export function analyzeDayAttendance({
  dateStr,
  emp,
  shifts,
  logsIndex,
  leaves,
  overtimeRecords = [],
  hrSettings,
}: AnalyzeDayParams): HRDayAttendanceAnalysis {
  const empShifts = getEmployeeShifts(emp, shifts, hrSettings.defaultShiftId);
  const primaryShift = getEmployeeShift(emp, shifts, hrSettings.defaultShiftId);

  // 0. Check termination date
  if (emp.terminationDate && dateStr > emp.terminationDate) {
    return {
      employee: emp,
      date: dateStr,
      shift: primaryShift,
      shifts: empShifts,
      firstIn: null,
      lastOut: null,
      morningIn: null,
      morningOut: null,
      eveningIn: null,
      eveningOut: null,
      allPunches: [],
      workedHours: 0,
      scheduledHours: 0,
      lateMinutes: 0,
      earlyMinutes: 0,
      overtimeHours: 0,
      status: 'weekend',
      notes: 'نهاية خدمة / منقطع',
    };
  }

  // 1. Check approved leave
  const onLeave = findApprovedLeave(emp.id, dateStr, leaves);
  if (onLeave) {
    return {
      employee: emp,
      date: dateStr,
      shift: primaryShift,
      shifts: empShifts,
      firstIn: null,
      lastOut: null,
      morningIn: null,
      morningOut: null,
      eveningIn: null,
      eveningOut: null,
      allPunches: [],
      workedHours: 0,
      scheduledHours: primaryShift.workHours,
      lateMinutes: 0,
      earlyMinutes: 0,
      overtimeHours: 0,
      status: 'leave',
      notes: `إجازة: ${onLeave.reason || onLeave.type}`,
    };
  }

  const isWeekend = isWeekendDay(dateStr, hrSettings.weekendDays);
  const dayLogs = getDayLogsForEmployee(emp, dateStr, logsIndex);

  // 2. Explicit absent
  const isExplicitAbsent = dayLogs.some(l => l.checkType === 'ABSENT' || l.notes === 'غياب يدوي معتمد');
  if (isExplicitAbsent) {
    return {
      employee: emp,
      date: dateStr,
      shift: primaryShift,
      shifts: empShifts,
      firstIn: null,
      lastOut: null,
      morningIn: null,
      morningOut: null,
      eveningIn: null,
      eveningOut: null,
      allPunches: [],
      workedHours: 0,
      scheduledHours: primaryShift.workHours,
      lateMinutes: 0,
      earlyMinutes: 0,
      overtimeHours: 0,
      status: 'absent',
      notes: 'غياب يدوي معتمد',
    };
  }

  const punches = dayLogs.filter(l => l.checkType !== 'ABSENT').map(l => l.checkTime.slice(11, 16));

  // 3. No punches recorded
  if (punches.length === 0) {
    if (emp.isZkLinked === false) {
      const mode = emp.attendanceMode || (emp.salaryType === 'daily' ? 'manual' : 'auto_present');
      if (mode === 'auto_present') {
        if (isWeekend) {
          return {
            employee: emp,
            date: dateStr,
            shift: primaryShift,
            shifts: empShifts,
            firstIn: null,
            lastOut: null,
            morningIn: null,
            morningOut: null,
            eveningIn: null,
            eveningOut: null,
            allPunches: [],
            workedHours: 0,
            scheduledHours: primaryShift.workHours,
            lateMinutes: 0,
            earlyMinutes: 0,
            overtimeHours: 0,
            status: 'weekend',
            notes: 'عطلة أسبوعية',
          };
        }
        return {
          employee: emp,
          date: dateStr,
          shift: primaryShift,
          shifts: empShifts,
          firstIn: primaryShift.startTime,
          lastOut: primaryShift.endTime,
          morningIn: primaryShift.startTime,
          morningOut: primaryShift.isSplitShift ? primaryShift.splitBreakStart : null,
          eveningIn: primaryShift.isSplitShift ? primaryShift.splitBreakEnd : null,
          eveningOut: primaryShift.endTime,
          allPunches: [],
          workedHours: Number(primaryShift.workHours) || 8,
          scheduledHours: Number(primaryShift.workHours) || 8,
          lateMinutes: 0,
          earlyMinutes: 0,
          overtimeHours: 0,
          status: 'present',
          notes: 'دوام معتمد (بدون بصمة)',
        };
      }
    }

    if (emp.attendanceMode === 'overtime_only') {
      if (isWeekend) {
        return {
          employee: emp,
          date: dateStr,
          shift: primaryShift,
          shifts: empShifts,
          firstIn: null,
          lastOut: null,
          morningIn: null,
          morningOut: null,
          eveningIn: null,
          eveningOut: null,
          allPunches: [],
          workedHours: 0,
          scheduledHours: primaryShift.workHours,
          lateMinutes: 0,
          earlyMinutes: 0,
          overtimeHours: 0,
          status: 'weekend',
          notes: 'عطلة أسبوعية',
        };
      }
      return {
        employee: emp,
        date: dateStr,
        shift: primaryShift,
        shifts: empShifts,
        firstIn: primaryShift.startTime,
        lastOut: primaryShift.endTime,
        morningIn: primaryShift.startTime,
        morningOut: primaryShift.isSplitShift ? primaryShift.splitBreakStart : null,
        eveningIn: primaryShift.isSplitShift ? primaryShift.splitBreakEnd : null,
        eveningOut: primaryShift.endTime,
        allPunches: [],
        workedHours: Number(primaryShift.workHours) || 8,
        scheduledHours: Number(primaryShift.workHours) || 8,
        lateMinutes: 0,
        earlyMinutes: 0,
        overtimeHours: 0,
        status: 'present',
        notes: 'دوام معتمد (بصمة للإضافي فقط)',
      };
    }

    return {
      employee: emp,
      date: dateStr,
      shift: primaryShift,
      shifts: empShifts,
      firstIn: null,
      lastOut: null,
      morningIn: null,
      morningOut: null,
      eveningIn: null,
      eveningOut: null,
      allPunches: [],
      workedHours: 0,
      scheduledHours: primaryShift.workHours,
      lateMinutes: 0,
      earlyMinutes: 0,
      overtimeHours: 0,
      status: isWeekend ? 'weekend' : 'absent',
    };
  }

  // 4. Periods & Overtime-only mode
  const periods = buildDayPeriods(empShifts, primaryShift);
  const scheduledHours = periods.reduce((sum, p) => sum + p.workHours, 0);
  const firstIn = punches[0];
  const lastOut = punches.length > 1 ? punches[punches.length - 1] : null;

  if (emp.attendanceMode === 'overtime_only') {
    return processOvertimeOnlyDay({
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
    });
  }

  // 5. Standard Punch Processing
  const punchResult = processStandardPunches(punches, periods, hrSettings, scheduledHours);
  let totalLateMinutes = punchResult.totalLateMinutes;
  let totalWorkedMinutes = punchResult.totalWorkedMinutes;
  let totalOvertimeMinutes = punchResult.totalOvertimeMinutes;
  const missingPunchesCount = punchResult.missingPunchesCount;

  // 6. Overtime Threshold & Ceilings
  const minOtMins = (primaryShift?.minOvertimeMinutes !== undefined && primaryShift.minOvertimeMinutes !== null && primaryShift.minOvertimeMinutes >= 0)
    ? primaryShift.minOvertimeMinutes
    : (hrSettings.minOvertimeMinutes !== undefined && hrSettings.minOvertimeMinutes !== null ? Number(hrSettings.minOvertimeMinutes) : 30);
  const thresholdScope = hrSettings.overtimeThresholdScope || 'per_period';

  if (periods.length > 1) {
    const p1Ot = punchResult.p1OvertimeMinutes;
    const p2Ot = punchResult.p2OvertimeMinutes;
    if (thresholdScope === 'per_period') {
      const p1Effective = (minOtMins > 0 && p1Ot < minOtMins) ? 0 : p1Ot;
      const p2Effective = (minOtMins > 0 && p2Ot < minOtMins) ? 0 : p2Ot;
      totalOvertimeMinutes = p1Effective + p2Effective;
    } else {
      totalOvertimeMinutes = p1Ot + p2Ot;
      if (minOtMins > 0 && totalOvertimeMinutes < minOtMins) totalOvertimeMinutes = 0;
    }
  } else {
    if (minOtMins > 0 && totalOvertimeMinutes < minOtMins) totalOvertimeMinutes = 0;
  }

  const maxDailyOtHours = (primaryShift?.maxDailyOvertimeHours !== undefined && primaryShift.maxDailyOvertimeHours !== null && primaryShift.maxDailyOvertimeHours >= 0)
    ? primaryShift.maxDailyOvertimeHours
    : (hrSettings.maxDailyOvertimeHours !== undefined && hrSettings.maxDailyOvertimeHours !== null ? Number(hrSettings.maxDailyOvertimeHours) : 4);
  if (maxDailyOtHours > 0 && totalOvertimeMinutes > maxDailyOtHours * 60) {
    totalOvertimeMinutes = maxDailyOtHours * 60;
  }

  // 7. Missing Punch Penalty
  let missingPunchPenaltyMinutes = 0;
  const isAutoNonZk = emp.isZkLinked === false && emp.attendanceMode === 'auto_present';
  if (!isAutoNonZk && missingPunchesCount > 0 && hrSettings.missingPunchPenaltyEnabled !== false) {
    const penaltyHours = (primaryShift?.missingPunchPenaltyHours !== undefined && primaryShift.missingPunchPenaltyHours !== null && primaryShift.missingPunchPenaltyHours >= 0)
      ? primaryShift.missingPunchPenaltyHours
      : (hrSettings.missingPunchPenaltyHours !== undefined && hrSettings.missingPunchPenaltyHours !== null ? Number(hrSettings.missingPunchPenaltyHours) : 3);
    const applyMode = hrSettings.missingPunchApplyMode || 'per_punch';
    const multiplier = applyMode === 'per_day' ? 1 : missingPunchesCount;
    missingPunchPenaltyMinutes = Math.round(penaltyHours * 60 * multiplier);

    const maxScheduledMins = Math.round((scheduledHours || 8) * 60);
    if (missingPunchPenaltyMinutes > maxScheduledMins) missingPunchPenaltyMinutes = maxScheduledMins;
    totalLateMinutes += missingPunchPenaltyMinutes;

    if (punches.length === 1 && totalWorkedMinutes === ((scheduledHours || 8) * 60) / 2) {
      const netWorked = Math.max(0, Math.round((scheduledHours || 8) * 60) - totalLateMinutes);
      if (netWorked > 0) totalWorkedMinutes = netWorked;
    }
  }

  const workedHours = Math.round((totalWorkedMinutes / 60) * 10) / 10;
  let totalOvertimeHours = Math.round((totalOvertimeMinutes / 60) * 10) / 10;

  const empOtRecords = overtimeRecords.filter(r => String(r.employeeId) === String(emp.id) && r.date === dateStr);
  if (empOtRecords.length > 0) {
    const approvedHours = empOtRecords.filter(r => r.status === 'approved').reduce((s, r) => s + (Number(r.hours) || 0), 0);
    if (empOtRecords.some(r => r.status === 'approved' || r.status === 'rejected')) {
      totalOvertimeHours = Math.round(approvedHours * 10) / 10;
    }
  }

  let status: HRDayAttendanceAnalysis['status'] = 'present';
  if (punches.length === 1 || missingPunchesCount > 0) {
    status = 'single_punch';
  } else if (totalLateMinutes > 0) {
    status = 'late';
  }

  return {
    employee: emp,
    date: dateStr,
    shift: primaryShift,
    shifts: empShifts,
    firstIn,
    lastOut,
    morningIn: punchResult.morningIn,
    morningOut: punchResult.morningOut,
    eveningIn: punchResult.eveningIn,
    eveningOut: punchResult.eveningOut,
    allPunches: punches,
    workedHours,
    scheduledHours,
    lateMinutes: totalLateMinutes,
    earlyMinutes: punchResult.totalEarlyMinutes,
    overtimeHours: totalOvertimeHours,
    missingPunchesCount,
    missingPunchPenaltyMinutes,
    status,
  };
}
