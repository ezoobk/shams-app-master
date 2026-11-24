import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HROvertimeRecord,
  HROvertimePeriodType,
  HRDetectedOvertimePeriod,
  HRSettings,
} from '../../../src/types/index';
import {
  isWeekendDay,
  getEmployeeShift,
  getEmployeeShifts,
  getDayLogsForEmployee,
  parseMinutes,
} from './helpers';
import { buildDayPeriods } from './punchProcessor';

export interface DetectOvertimeParams {
  dateStr: string;
  employees: HREmployee[];
  shifts: HRShift[];
  logsIndex: Map<string, HRAttendanceLog[]>;
  overtimeRecords: HROvertimeRecord[];
  hrSettings: HRSettings;
}

export function detectDayOvertimePeriods({
  dateStr,
  employees,
  shifts,
  logsIndex,
  overtimeRecords,
  hrSettings,
}: DetectOvertimeParams): HRDetectedOvertimePeriod[] {
  const results: HRDetectedOvertimePeriod[] = [];
  const workDaysInMonth = hrSettings.workDaysPerMonth || 26;
  const hoursPerDay = hrSettings.standardHoursPerDay || 8;
  const isWeekend = isWeekendDay(dateStr, hrSettings.weekendDays);

  const activeEmployees = employees.filter(e => {
    if (e.isActive !== false) return true;
    if (e.terminationDate && e.terminationDate >= dateStr) return true;
    return false;
  });

  for (const emp of activeEmployees) {
    if (emp.terminationDate && dateStr > emp.terminationDate) continue;

    let baseSalaryOrRate = 0;
    let hourlyRate = 0;
    if (emp.salaryType === 'daily') {
      baseSalaryOrRate = Number(emp.dailyRate) || 0;
      hourlyRate = hoursPerDay > 0 ? baseSalaryOrRate / hoursPerDay : 0;
    } else {
      baseSalaryOrRate = Number(emp.basicSalary) || 0;
      const dailyEquiv = workDaysInMonth > 0 ? baseSalaryOrRate / workDaysInMonth : 0;
      hourlyRate = hoursPerDay > 0 ? dailyEquiv / hoursPerDay : 0;
    }

    let otRate = 0;
    const otMode = emp.overtimeMode || 'general';
    if (otMode === 'fixed') {
      otRate = Number(emp.overtimeFixedAmount) || 0;
    } else if (otMode === 'percent') {
      otRate = hourlyRate * ((Number(emp.overtimePercent) || 125) / 100);
    } else if (hrSettings.generalOvertimeMode === 'fixed') {
      otRate = Number(hrSettings.generalOvertimeFixedRate) || 0;
    } else {
      otRate = hourlyRate * ((Number(hrSettings.generalOvertimePercent) || 125) / 100);
    }
    hourlyRate = Math.round(hourlyRate * 100) / 100;
    otRate = Math.round(otRate * 100) / 100;

    const dayLogs = getDayLogsForEmployee(emp, dateStr, logsIndex);
    const punches = dayLogs.filter(l => l.checkType !== 'ABSENT').map(l => l.checkTime.slice(11, 16));
    if (punches.length === 0) continue;

    const empShifts = getEmployeeShifts(emp, shifts, hrSettings.defaultShiftId);
    const primaryShift = getEmployeeShift(emp, shifts, hrSettings.defaultShiftId);

    const addPeriod = (
      type: HROvertimePeriodType,
      label: string,
      range: string,
      rawMins: number
    ) => {
      if (rawMins <= 0) return;
      const hours = Math.round((rawMins / 60) * 10) / 10;
      const amount = Math.round(hours * otRate * 100) / 100;
      const periodId = `OT_${emp.id}_${dateStr}_${type}`;
      const existing = overtimeRecords.find(
        r => r.id === periodId || (String(r.employeeId) === String(emp.id) && r.date === dateStr && r.periodType === type)
      );

      results.push({
        id: periodId,
        employee: emp,
        date: dateStr,
        periodType: type,
        periodLabel: label,
        punchRange: range,
        actualMinutes: rawMins,
        hours,
        hourlyRate,
        overtimeRate: otRate,
        amount,
        existingRecord: existing,
        status: existing?.status || 'pending',
        reason: existing?.reason,
        rejectionReason: existing?.rejectionReason,
        notes: existing?.notes,
      });
    };

    if (isWeekend) {
      const first = punches[0];
      const last = punches.length > 1 ? punches[punches.length - 1] : punches[0];
      const spanMins = punches.length > 1
        ? (parseMinutes(last) - parseMinutes(first))
        : ((primaryShift.workHours || 8) * 60 / 2);
      addPeriod('weekend', 'إضافي يوم عطلة أسبوعية', `${first} - ${last}`, spanMins);
      continue;
    }

    if (emp.attendanceMode === 'overtime_only') {
      const sStart = parseMinutes(primaryShift.startTime || '08:00');
      const sEnd = parseMinutes(primaryShift.endTime || '17:00');
      const earlyPunches = punches.filter(t => parseMinutes(t) < sStart);
      const latePunches = punches.filter(t => parseMinutes(t) > sEnd);

      if (earlyPunches.length > 0) {
        addPeriod(
          'before_shift',
          'إضافي قبل الدوام (دخول مبكر)',
          `البصمة: ${earlyPunches[0]} | الدوام: ${primaryShift.startTime}`,
          sStart - parseMinutes(earlyPunches[0])
        );
      }
      if (latePunches.length > 0) {
        addPeriod(
          'after_shift',
          'إضافي بعد الدوام (خروج متأخر)',
          `الدوام: ${primaryShift.endTime} | البصمة: ${latePunches[latePunches.length - 1]}`,
          parseMinutes(latePunches[latePunches.length - 1]) - sEnd
        );
      }
      continue;
    }

    const periods = buildDayPeriods(empShifts, primaryShift);
    if (periods.length === 1) {
      const p = periods[0];
      const firstIn = punches[0];
      const lastOut = punches.length > 1 ? punches[punches.length - 1] : null;
      if (parseMinutes(firstIn) < p.startMins) {
        addPeriod(
          'before_shift',
          'إضافي قبل الدوام (دخول مبكر)',
          `البصمة: ${firstIn} | بداية الوردية: ${p.startTime}`,
          p.startMins - parseMinutes(firstIn)
        );
      }
      if (lastOut && parseMinutes(lastOut) > p.endMins) {
        addPeriod(
          'after_shift',
          'إضافي بعد الدوام (خروج متأخر)',
          `نهاية الوردية: ${p.endTime} | البصمة: ${lastOut}`,
          parseMinutes(lastOut) - p.endMins
        );
      }
    } else {
      const p1 = periods[0];
      const p2 = periods[1];
      const midPointMins = Math.round((p1.endMins + p2.startMins) / 2);
      const mPunches = punches.length === 4 ? [punches[0], punches[1]] : punches.filter(t => parseMinutes(t) <= midPointMins);
      const ePunches = punches.length === 4 ? [punches[2], punches[3]] : punches.filter(t => parseMinutes(t) > midPointMins);

      if (mPunches.length > 0 && parseMinutes(mPunches[0]) < p1.startMins) {
        addPeriod(
          'before_shift',
          'إضافي قبل الدوام (صباحي)',
          `البصمة: ${mPunches[0]} | بداية الوردية الأولى: ${p1.startTime}`,
          p1.startMins - parseMinutes(mPunches[0])
        );
      }
      if (mPunches.length > 1 && parseMinutes(mPunches[mPunches.length - 1]) > p1.endMins) {
        addPeriod(
          'mid_break',
          'إضافي استراحة الغداء (تمديد صباحي)',
          `نهاية الوردية: ${p1.endTime} | البصمة: ${mPunches[mPunches.length - 1]}`,
          parseMinutes(mPunches[mPunches.length - 1]) - p1.endMins
        );
      }
      if (ePunches.length > 0 && parseMinutes(ePunches[0]) < p2.startMins) {
        addPeriod(
          'mid_break',
          'إضافي استراحة الغداء (حضور مسائي مبكر)',
          `البصمة: ${ePunches[0]} | بداية الوردية الثانية: ${p2.startTime}`,
          p2.startMins - parseMinutes(ePunches[0])
        );
      }
      if (ePunches.length > 0 && parseMinutes(ePunches[ePunches.length - 1]) > p2.endMins) {
        addPeriod(
          'after_shift',
          'إضافي بعد الدوام (مسائي)',
          `نهاية الوردية: ${p2.endTime} | البصمة: ${ePunches[ePunches.length - 1]}`,
          parseMinutes(ePunches[ePunches.length - 1]) - p2.endMins
        );
      }
    }
  }

  return results;
}
