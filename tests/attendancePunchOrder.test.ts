import { describe, expect, it } from 'vitest';
import {
  analyzeDayAttendance,
  analyzeMonthAttendance,
  buildAttendanceLogsIndex,
} from '../server/services/attendance/index';
import { detectDayOvertimePeriods } from '../server/services/attendance/overtimeDetection';
import { calculateEmployeePayroll } from '../server/services/payrollService';
import { DEFAULT_SERVER_HR_SETTINGS } from '../server/routes/hrDataReader';
import type { HRAttendanceLog, HREmployee, HRShift, HRTransaction } from '../src/types';

const shift: HRShift = {
  id: 'S1',
  name: 'صباحي',
  startTime: '08:00',
  endTime: '16:00',
  lateGraceMinutes: 15,
  earlyGraceMinutes: 15,
  workHours: 8,
};

const emp: HREmployee = {
  id: 'E1',
  badgeNumber: '7',
  name: 'موظف',
  shiftId: 'S1',
  shiftIds: ['S1'],
  isZkLinked: true,
  attendanceMode: 'biometric',
  salaryType: 'monthly',
  basicSalary: 2600,
  dailyRate: 0,
  overtimeMode: 'general',
  overtimePercent: 125,
  overtimeFixedAmount: 0,
  isActive: true,
};

const punch = (time: string, source: string): HRAttendanceLog => ({
  id: `${source}-${time}`,
  userId: source === 'manual' ? 'E1' : '7',
  badgeNumber: '7',
  checkTime: `${time}:00`,
  checkType: 'I',
  source,
});

/** The database hands the punches over newest first. */
const newestFirst = (logs: HRAttendanceLog[]) => [...logs].sort((a, b) => b.checkTime.localeCompare(a.checkTime));

const analyzeDay = (logs: HRAttendanceLog[], day = '2026-11-30', shifts = [shift], who = emp) =>
  analyzeDayAttendance({
    dateStr: day,
    emp: who,
    shifts,
    logsIndex: buildAttendanceLogsIndex(logs),
    leaves: [],
    hrSettings: DEFAULT_SERVER_HR_SETTINGS,
  });

describe('punches read from the database newest first', () => {
  it.each(['zkteco_direct', 'manual'])('reads the earliest %s punch as arriving and the latest as leaving', (source) => {
    const day = analyzeDay(newestFirst([punch('2026-11-30 08:00', source), punch('2026-11-30 16:00', source)]));
    expect([day.firstIn, day.lastOut]).toEqual(['08:00', '16:00']);
    expect([day.lateMinutes, day.earlyMinutes, day.workedHours, day.status]).toEqual([0, 0, 8, 'present']);
  });

  it('still counts a real late arrival', () => {
    const day = analyzeDay(newestFirst([punch('2026-11-30 09:00', 'zkteco'), punch('2026-11-30 16:00', 'zkteco')]));
    expect([day.lateMinutes, day.earlyMinutes, day.status]).toEqual([60, 0, 'late']);
  });

  it('orders a device punch and a manual one together', () => {
    const day = analyzeDay([punch('2026-11-30 16:00', 'manual'), punch('2026-11-30 08:00', 'zkteco')]);
    expect([day.firstIn, day.lastOut, day.lateMinutes]).toEqual(['08:00', '16:00', 0]);
  });

  it('keeps the four punches of a split day in their places', () => {
    const split: HRShift = { ...shift, isSplitShift: true, splitBreakStart: '12:00', splitBreakEnd: '13:00' };
    const times = ['08:00', '12:00', '13:00', '16:00'];
    const day = analyzeDay(newestFirst(times.map((t) => punch(`2026-11-30 ${t}`, 'zkteco'))), '2026-11-30', [split]);
    expect([day.morningIn, day.morningOut, day.eveningIn, day.eveningOut]).toEqual(times);
    expect([day.lateMinutes, day.earlyMinutes]).toEqual([0, 0]);
  });

  it('leaves the caller’s list as it was', () => {
    const logs = newestFirst([punch('2026-11-30 08:00', 'zkteco'), punch('2026-11-30 16:00', 'zkteco')]);
    const index = buildAttendanceLogsIndex(logs);
    analyzeDayAttendance({
      dateStr: '2026-11-30', emp, shifts: [shift], logsIndex: index, leaves: [], hrSettings: DEFAULT_SERVER_HR_SETTINGS,
    });
    expect([...index.values()][0].map((l) => l.checkTime.slice(11, 16))).toEqual(['16:00', '08:00']);
  });

  it('finds overtime after the shift, not before it', () => {
    const periods = detectDayOvertimePeriods({
      dateStr: '2026-11-30',
      employees: [emp],
      shifts: [shift],
      logsIndex: buildAttendanceLogsIndex(
        newestFirst([punch('2026-11-30 08:00', 'zkteco'), punch('2026-11-30 18:00', 'zkteco')]),
      ),
      overtimeRecords: [],
      hrSettings: DEFAULT_SERVER_HR_SETTINGS,
    });
    expect(periods.map((p) => p.hours)).toEqual([2]);
  });

  it('pays a month with three absences and an advance: 2,600 − 300 − 200 = 2,100', () => {
    const logs: HRAttendanceLog[] = [];
    for (let d = 1; d <= 30; d++) {
      const day = `2026-11-${String(d).padStart(2, '0')}`;
      const isFriday = new Date(`${day}T12:00:00`).getDay() === 5;
      if (isFriday || [2, 3, 4].includes(d)) continue;
      logs.push(punch(`${day} 08:00`, 'zkteco'), punch(`${day} 16:00`, 'zkteco'));
    }
    const monthData = analyzeMonthAttendance({
      yearMonthStr: '2026-11',
      emp,
      shifts: [shift],
      logsIndex: buildAttendanceLogsIndex(newestFirst(logs)),
      leaves: [],
      hrSettings: DEFAULT_SERVER_HR_SETTINGS,
    });
    const advance: HRTransaction = {
      id: 'T1', employeeId: 'E1', type: 'advance', amount: 200, date: '2026-11-10', month: '2026-11', status: 'pending',
    } as HRTransaction;
    const pay = calculateEmployeePayroll({
      emp,
      yearMonthStr: '2026-11',
      monthData,
      transactions: [advance],
      settlements: [],
      hrSettings: DEFAULT_SERVER_HR_SETTINGS,
    });
    expect([pay.absentDays, pay.delayDeduction, pay.netSalary]).toEqual([3, 0, 2100]);
  });
});
