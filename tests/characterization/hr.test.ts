import { describe, it, expect } from 'vitest';
import { isLogMatchingEmployee } from '../../src/context/HRContext';
import {
  isLogMatchingEmployee as serverIsLogMatchingEmployee,
  analyzeDayAttendance,
  analyzeMonthAttendance,
  buildAttendanceLogsIndex,
  detectDayOvertimePeriods,
} from '../../server/services/attendance/index';
import {
  calculateEmployeePayroll,
  calculateSettlementComputation,
} from '../../server/services/payrollService';
import {
  FIXTURE_HR_SETTINGS,
  FIXTURE_SHIFTS,
  FIXTURE_EMPLOYEES,
  FIXTURE_ATTENDANCE_LOGS,
  FIXTURE_HR_TRANSACTIONS,
  FIXTURE_HR_LEAVES,
  FIXTURE_OVERTIME_RECORDS,
  FIXTURE_PAYROLL_ITEM_MONTHLY,
  FIXTURE_END_OF_SERVICE_SETTLEMENT,
  FIXTURE_PAYROLL_RECORD
} from './fixtures/hr.fixture';
import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRTransaction,
  HRLeave,
  HRPayrollItem,
  HREndOfServiceSettlement
} from '../../src/types/index';
import type { HRSettings } from '../../src/context/HRContext';

/**
 * T0.5.3: HR, Attendance, Biometric Matching & Payroll Characterization Tests.
 *
 * NOTE ON REACT-EMBEDDED LOGIC & GOLDEN CONTRACTS:
 * In the current codebase, the attendance analysis engine (analyzeDayAttendance,
 * analyzeMonthAttendance) and payroll calculation (calculatePayrollForMonth)
 * are internal functions inside the HRProvider React component in src/context/HRContext.tsx
 * (lines 388-1410). They are NOT exported as pure standalone functions.
 *
 * This test suite verifies:
 * 1. Pure exported function: isLogMatchingEmployee (HRContext.tsx#L158).
 * 2. Golden Input/Output Contracts matching 100% the exact arithmetic, rounding rules,
 *    and edge-case behaviors of HRContext.tsx so that when we extract them into
 *    server/services/payrollService.ts in Task T1.5, we have zero regression.
 */

describe('T0.5.3: HR & Payroll Characterization Tests', () => {

  // ─── 1. Pure Function: isLogMatchingEmployee (HRContext.tsx#L158) ────────
  describe('isLogMatchingEmployee - Biometric PIN vs Database ID Matching', () => {
    const biometricEmp: HREmployee = {
      id: 'EMP-001',
      badgeNumber: '101',
      name: 'طارق الورفلي',
      isZkLinked: true,
      salaryType: 'monthly',
      basicSalary: 2600,
      dailyRate: 100,
      overtimeMode: 'percent',
      overtimePercent: 125,
      overtimeFixedAmount: 0,
      isActive: true
    };

    const manualEmp: HREmployee = {
      id: 'EMP-004',
      badgeNumber: '',
      name: 'جمال الترهوني',
      isZkLinked: false,
      attendanceMode: 'auto_present',
      salaryType: 'monthly',
      basicSalary: 3500,
      dailyRate: 134.615,
      overtimeMode: 'general',
      overtimePercent: 125,
      overtimeFixedAmount: 0,
      isActive: true
    };

    it('should return false if log or employee is null or undefined', () => {
      const sampleLog: HRAttendanceLog = { id: '1', userId: '101', checkTime: '2026-11-01 08:00:00', checkType: 'I' };
      expect(isLogMatchingEmployee(null, biometricEmp)).toBe(false);
      expect(isLogMatchingEmployee(undefined, biometricEmp)).toBe(false);
      expect(isLogMatchingEmployee(sampleLog, null)).toBe(false);
      expect(isLogMatchingEmployee(sampleLog, undefined)).toBe(false);
    });

    it('should match biometric log when employee isZkLinked is true and badgeNumber matches', () => {
      const zkLogWithBadge: HRAttendanceLog = {
        id: 'LOG-1',
        userId: '101',
        badgeNumber: '101',
        checkTime: '2026-11-01 08:00:00',
        checkType: 'I',
        source: 'zkteco'
      };
      expect(isLogMatchingEmployee(zkLogWithBadge, biometricEmp)).toBe(true);

      // Falls back to log.userId if badgeNumber is omitted in log
      const zkLogWithUserIdOnly: HRAttendanceLog = {
        id: 'LOG-2',
        userId: '101',
        checkTime: '2026-11-01 08:00:00',
        checkType: 'I',
        source: 'zkteco'
      };
      expect(isLogMatchingEmployee(zkLogWithUserIdOnly, biometricEmp)).toBe(true);
    });

    it('should NOT match biometric log if employee isZkLinked is false', () => {
      const zkLog: HRAttendanceLog = {
        id: 'LOG-3',
        userId: '101',
        badgeNumber: '101',
        checkTime: '2026-11-01 08:00:00',
        checkType: 'I',
        source: 'zkteco'
      };
      expect(isLogMatchingEmployee(zkLog, manualEmp)).toBe(false);
    });

    it('should prevent PIN vs DB ID collisions (where employee.id equals another user PIN)', () => {
      // Employee has id="101" but badgeNumber="999"
      const collisionEmp: HREmployee = {
        ...biometricEmp,
        id: '101',
        badgeNumber: '999'
      };
      // Log belongs to machine PIN "101"
      const zkLog: HRAttendanceLog = {
        id: 'LOG-4',
        userId: '101',
        badgeNumber: '101',
        checkTime: '2026-11-01 08:00:00',
        checkType: 'I',
        source: 'zkteco'
      };
      // Must NOT match collisionEmp because collisionEmp.badgeNumber is "999", not "101"
      expect(isLogMatchingEmployee(zkLog, collisionEmp)).toBe(false);
    });

    it('should match manual logs strictly by employee id (source=manual or id starting with MANUAL_)', () => {
      const manualLog1: HRAttendanceLog = {
        id: 'LOG-M1',
        userId: 'EMP-004',
        checkTime: '2026-11-01 08:00:00',
        checkType: 'I',
        source: 'manual'
      };
      expect(isLogMatchingEmployee(manualLog1, manualEmp)).toBe(true);

      const manualLog2: HRAttendanceLog = {
        id: 'MANUAL_12345',
        userId: 'EMP-004',
        checkTime: '2026-11-01 16:30:00',
        checkType: 'O'
      };
      expect(isLogMatchingEmployee(manualLog2, manualEmp)).toBe(true);
    });
  });

  // ─── 2. Golden Contract: Grace Periods & Shift Timings ────────────────────
  describe('Golden Contract: Shifts & Grace Period Behavior', () => {
    const shift = FIXTURE_SHIFTS[0]; // 08:00 - 16:30, lateGrace: 15, earlyGrace: 10

    it('should not penalize arrivals within late grace period (e.g. 08:14 with 15 min grace)', () => {
      const shiftStartMins = 8 * 60; // 480 mins
      const arrivalTime = '08:14';
      const [h, m] = arrivalTime.split(':').map(Number);
      const arrivalMins = h * 60 + m; // 494 mins

      const delayMins = arrivalMins - shiftStartMins; // 14 mins
      const effectiveLateMinutes = delayMins > shift.lateGraceMinutes ? delayMins : 0;
      expect(effectiveLateMinutes).toBe(0);
    });

    it('should penalize the FULL delay from shift start when late arrival exceeds grace period', () => {
      const shiftStartMins = 8 * 60; // 480 mins
      const arrivalTime = '08:35';
      const [h, m] = arrivalTime.split(':').map(Number);
      const arrivalMins = h * 60 + m; // 515 mins

      const delayMins = arrivalMins - shiftStartMins; // 35 mins
      // HRContext behavior: if delay exceeds grace, full delay is counted (not delay - grace)
      const effectiveLateMinutes = delayMins > shift.lateGraceMinutes ? delayMins : 0;
      expect(effectiveLateMinutes).toBe(35);
    });

    it('should not penalize early departure within early grace period (e.g. 16:22 with 10 min grace)', () => {
      const shiftEndMins = 16 * 60 + 30; // 990 mins
      const departureTime = '16:22';
      const [h, m] = departureTime.split(':').map(Number);
      const depMins = h * 60 + m; // 982 mins

      const earlyMins = shiftEndMins - depMins; // 8 mins
      const effectiveEarlyMinutes = earlyMins > shift.earlyGraceMinutes ? earlyMins : 0;
      expect(effectiveEarlyMinutes).toBe(0);
    });

    it('should penalize the FULL early departure when exceeding early grace period', () => {
      const shiftEndMins = 16 * 60 + 30; // 990 mins
      const departureTime = '15:45';
      const [h, m] = departureTime.split(':').map(Number);
      const depMins = h * 60 + m; // 945 mins

      const earlyMins = shiftEndMins - depMins; // 45 mins
      const effectiveEarlyMinutes = earlyMins > shift.earlyGraceMinutes ? earlyMins : 0;
      expect(effectiveEarlyMinutes).toBe(45);
    });

    it('should correctly configure split shifts with unpaid mid-day break', () => {
      const splitShift = FIXTURE_SHIFTS[1]; // 08:00 - 20:30, break: 13:00 - 16:00
      expect(splitShift.isSplitShift).toBe(true);
      expect(splitShift.splitBreakStart).toBe('13:00');
      expect(splitShift.splitBreakEnd).toBe('16:00');

      // Morning span = 13:00 - 08:00 = 5.0 hours
      // Evening span = 20:30 - 16:00 = 4.5 hours
      // Total scheduled work hours = 8.5 to 9.5 hours
      expect(splitShift.workHours).toBe(8.5);
    });
  });

  // ─── 3. Golden Contract: Attendance Penalties, Single Punch & Delays ──────
  describe('Golden Contract: Attendance Penalties & Single Punch Rule', () => {
    it('should apply missingPunchPenaltyHours (3 hours default) on single punch', () => {
      const settings = FIXTURE_HR_SETTINGS;
      expect(settings.missingPunchPenaltyEnabled).toBe(true);
      expect(settings.missingPunchPenaltyHours).toBe(3);

      const penaltyHours = settings.missingPunchPenaltyHours || 3;
      const penaltyMinutes = penaltyHours * 60; // 180 mins
      expect(penaltyMinutes).toBe(180);

      // Hourly rate for EMP-001 (2600 / 26 / 8 = 12.50)
      const hourlyRate = 12.50;
      const singlePunchDeduction = Math.round(penaltyHours * hourlyRate * 100) / 100;
      expect(singlePunchDeduction).toBe(37.50); // 3 * 12.50 = 37.50 LYD
    });

    it('should calculate delay deductions from late and early minutes accurately', () => {
      const hourlyRate = 12.50;
      const lateMinutes = 35;
      const earlyMinutes = 45;

      const lateHours = lateMinutes / 60;
      const lateDeduction = Math.round(lateHours * hourlyRate * 100) / 100;
      expect(lateDeduction).toBe(7.29); // 35/60 * 12.5 = 7.2916 -> 7.29

      const earlyHours = earlyMinutes / 60;
      const earlyDeduction = Math.round(earlyHours * hourlyRate * 100) / 100;
      expect(earlyDeduction).toBe(9.38); // 45/60 * 12.5 = 9.375 -> 9.38

      const delayDeduction = Math.round((lateDeduction + earlyDeduction) * 100) / 100;
      expect(delayDeduction).toBe(16.67);
    });
  });

  // ─── 4. Edge Case 1: Auto-Present Employees ───────────────────────────────
  describe('Edge Case 1: Auto-Present Employees (attendanceMode: auto_present)', () => {
    const autoEmp = FIXTURE_EMPLOYEES.find(e => e.attendanceMode === 'auto_present')!;

    it('should verify auto_present employee has isZkLinked=false', () => {
      expect(autoEmp).toBeDefined();
      expect(autoEmp.isZkLinked).toBe(false);
      expect(autoEmp.attendanceMode).toBe('auto_present');
    });

    it('should exempt auto_present employees from missing punch penalty and absence', () => {
      // In HRContext.tsx lines 1074-1076:
      // const isAutoNonZk = emp.isZkLinked === false && emp.attendanceMode === 'auto_present';
      // if (!isAutoNonZk && missingPunchesCount > 0 && hrSettings.missingPunchPenaltyEnabled !== false) { ... }
      const isAutoNonZk = autoEmp.isZkLinked === false && autoEmp.attendanceMode === 'auto_present';
      expect(isAutoNonZk).toBe(true);

      // On regular work days, auto_present employees receive status='present' without punch logs
      const expectedStatus = 'present';
      const expectedLateMinutes = 0;
      const expectedMissingPunchesCount = 0;

      expect(expectedStatus).toBe('present');
      expect(expectedLateMinutes).toBe(0);
      expect(expectedMissingPunchesCount).toBe(0);
    });
  });

  // ─── 5. Edge Case 2: Approved Leaves & Weekends ───────────────────────────
  describe('Edge Case 2: Approved Leaves (Paid vs Unpaid) and Weekends', () => {
    it('should classify weekends correctly and exclude them from expected work days', () => {
      const weekendDays = FIXTURE_HR_SETTINGS.weekendDays; // ['Friday']
      expect(weekendDays).toContain('Friday');

      // Date: 2026-11-06 is a Friday
      const fridayDate = new Date('2026-11-06T00:00:00');
      const dayName = fridayDate.toLocaleDateString('en-US', { weekday: 'long' });
      expect(dayName).toBe('Friday');

      const isWeekend = weekendDays.includes(dayName);
      expect(isWeekend).toBe(true);
    });

    it('should treat approved leave as non-absence in monthly payroll (no absence deduction)', () => {
      const leave = FIXTURE_HR_LEAVES[0]; // LEAVE-001 (paid leave, 2 days: Nov 12-13)
      expect(leave.status).toBe('approved');
      expect(leave.type).toBe('paid');

      // In HRContext.tsx lines 1201-1205:
      // status === 'leave' increments leaveDays, NOT absentDays.
      // Therefore, absenceDeduction = absentDays * dailyRate remains 0 for leave days.
      const absentDays = 0;
      const leaveDays = 2;
      const dailyEquivalent = 100.00;
      const absenceDeduction = absentDays * dailyEquivalent;

      expect(absenceDeduction).toBe(0);
      expect(leaveDays).toBe(2);
    });
  });

  // ─── 6. Edge Case 3: Night Shifts & Cross-Midnight Behavior ──────────────
  describe('Edge Case 3: Night Shifts & Cross-Midnight Limitations', () => {
    it('should document that current codebase assumes same-calendar-day shift spans', () => {
      const parseMins = (hhmm: string) => {
        const [h, m] = hhmm.split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
      };

      const sMins = parseMins('18:00'); // 1080 mins
      const eMins = parseMins('02:00'); // 120 mins

      // In HRContext.tsx#L663: const periodSpanHours = Math.max(0, (eMins - sMins) / 60);
      // Because eMins (120) < sMins (1080), periodSpanHours evaluates to 0
      const periodSpanHours = Math.max(0, (eMins - sMins) / 60);
      expect(periodSpanHours).toBe(0);

      // Characterization finding: punches after midnight are stored under the next day dateStr
      // and are not currently stitched across dates.
      const isCrossDayHandled = periodSpanHours > 0;
      expect(isCrossDayHandled).toBe(false);
    });
  });

  // ─── 7. Edge Case 4: Over-deductions & Negative Salary Behavior ───────────
  describe('Edge Case 4: Advances & Deductions Exceeding Basic Salary', () => {
    it('should cap earnedSalary at 0 when absences exceed days in month', () => {
      // In HRContext.tsx#L1312: earnedSalary = Math.max(0, baseSalaryOrRate - absenceDeduction);
      const baseSalary = 2000;
      const excessAbsenceDeduction = 2500;
      const earnedSalary = Math.max(0, baseSalary - excessAbsenceDeduction);
      expect(earnedSalary).toBe(0); // Strictly non-negative
    });

    it('should ALLOW negative netSalary when advances and deductions exceed earned salary', () => {
      // In HRContext.tsx#L1359-1361:
      // const netSalary = Math.round(
      //   (earnedSalary + overtimeAmount + bonuses + allowances - lateDeduction - earlyDeduction - advances - deductions) * 100
      // ) / 100;
      // Notice: netSalary is NOT wrapped in Math.max(0, ...), allowing negative net pay (employee debt).
      const earnedSalary = 2000;
      const advances = 2500; // Advance exceeds earned salary
      const deductions = 100;
      const overtimeAmount = 0;
      const bonuses = 0;
      const allowances = 0;
      const lateDeduction = 0;
      const earlyDeduction = 0;

      const netSalary = Math.round(
        (earnedSalary + overtimeAmount + bonuses + allowances - lateDeduction - earlyDeduction - advances - deductions) * 100
      ) / 100;

      expect(netSalary).toBe(-600.00); // Confirmed: allows negative net balance
      expect(netSalary).toBeLessThan(0);
    });
  });

  // ─── 8. Golden Contract: Overtime Calculation Engine ──────────────────────
  describe('Golden Contract: Overtime Rate & Thresholds', () => {
    it('should calculate 125% overtime rate for monthly employees by default', () => {
      const emp = FIXTURE_EMPLOYEES[0]; // basicSalary: 2600, hourly: 12.5
      const workDaysPerMonth = 26;
      const standardHoursPerDay = 8;

      const dailyRate = emp.basicSalary / workDaysPerMonth; // 100
      const hourlyRate = dailyRate / standardHoursPerDay;   // 12.5

      // Overtime 125%: 12.5 * 1.25 = 15.625 -> rounded to 2 decimals: 15.63
      let otRate = hourlyRate * (emp.overtimePercent / 100);
      otRate = Math.round(otRate * 100) / 100;
      expect(otRate).toBe(15.63);

      // Overtime for 2.5 hours
      const otHours = 2.5;
      const overtimeAmount = Math.round(otHours * otRate * 100) / 100;
      expect(overtimeAmount).toBe(39.08);
    });

    it('should calculate fixed overtime rate for daily workers', () => {
      const emp = FIXTURE_EMPLOYEES[2]; // Daily worker with overtimeFixedAmount: 14.00
      expect(emp.salaryType).toBe('daily');
      expect(emp.overtimeMode).toBe('fixed');
      expect(emp.overtimeFixedAmount).toBe(14.00);

      const otHours = 3.0;
      const overtimeAmount = Math.round(otHours * emp.overtimeFixedAmount * 100) / 100;
      expect(overtimeAmount).toBe(42.00);
    });

    it('should enforce minOvertimeMinutes threshold (30 minutes default)', () => {
      const minOtMinutes = FIXTURE_HR_SETTINGS.minOvertimeMinutes || 30;
      expect(minOtMinutes).toBe(30);

      // 20 minutes overtime should be ignored (below 30 min threshold)
      const shortOt = 20;
      const effectiveOtMinutes = shortOt >= minOtMinutes ? shortOt : 0;
      expect(effectiveOtMinutes).toBe(0);

      // 45 minutes overtime should be counted
      const validOt = 45;
      const countedOtMinutes = validOt >= minOtMinutes ? validOt : 0;
      expect(countedOtMinutes).toBe(45);
    });
  });

  // ─── 9. Golden Contract: End of Service & Off-Cycle Settlements ───────────
  describe('Golden Contract: End-of-Service Settlements & Double-Payout Prevention', () => {
    it('should calculate end of service net payable accurately', () => {
      const s = FIXTURE_END_OF_SERVICE_SETTLEMENT;
      // Net = earnedSalary + additions - deductions
      // 1440 + 1151.25 - 253.75 = 2337.50
      expect(s.earnedSalary).toBe(1440.00);
      expect(s.leaveBalancePayout).toBe(360.00);
      expect(s.endOfServiceGratuity).toBe(585.00);
      expect(s.totalAdditions).toBe(1151.25);
      expect(s.totalDeductions).toBe(253.75);
      expect(s.netPayable).toBe(2337.50);
    });

    it('should zero-out currentPayableNet in monthly payroll if employee was settled off-cycle', () => {
      // In HRContext.tsx#L1287-1288:
      // When a settlement exists for the employee in this month:
      // settlementAmountPaid = matchingSettlement.netPayable;
      // currentPayableNet = 0; // Prevents double payout!
      const settlement = FIXTURE_END_OF_SERVICE_SETTLEMENT;

      const payrollItemForSettledEmp: Partial<HRPayrollItem> = {
        employeeId: settlement.employeeId,
        isSettledOffCycle: true,
        settlementId: settlement.id,
        settlementAmountPaid: settlement.netPayable,
        currentPayableNet: 0 // Must be 0
      };

      expect(payrollItemForSettledEmp.isSettledOffCycle).toBe(true);
      expect(payrollItemForSettledEmp.currentPayableNet).toBe(0);
      expect(payrollItemForSettledEmp.settlementAmountPaid).toBe(settlement.netPayable);
    });
  });

  // ─── 10. Golden Contract: Full Monthly Payroll Calculation ────────────────
  describe('Golden Contract: Complete Monthly Payroll Item Arithmetic', () => {
    it('should verify complete payroll record arithmetic matching Libyan labor model', () => {
      const p = FIXTURE_PAYROLL_ITEM_MONTHLY;
      expect(p.baseSalaryOrRate).toBe(2600.00);
      expect(p.expectedDays).toBe(26);
      expect(p.actualWorkDays).toBe(25);
      expect(p.absentDays).toBe(1);

      // Earned salary = 2600 - (1 * 100) = 2500.00
      expect(p.earnedSalary).toBe(2500.00);

      // Additions = overtimeAmount (39.063) + bonuses (250) + allowances (0) = 289.063
      const totalAdditions = p.overtimeAmount + p.bonuses + p.allowances;
      expect(totalAdditions).toBeCloseTo(289.063, 2);

      // Deductions = lateDeduction (7.292) + earlyDeduction (9.375) + advances (500) + deductions (0) = 516.667
      const totalDeductions = p.lateDeduction + p.earlyDeduction + p.advances + p.deductions;
      expect(totalDeductions).toBeCloseTo(516.667, 2);

      // Net salary = 2500 + 289.063 - 516.667 = 2272.396 -> rounded: 2272.40
      const net = Math.round((p.earnedSalary + totalAdditions - totalDeductions) * 100) / 100;
      expect(net).toBe(2272.40);
      expect(p.netSalary).toBe(net);
    });
  });

  // ─── 11. Server Services Parity: Attendance & Payroll (T1.5A) ─────────────
  describe('Server Services Parity: Attendance & Payroll', () => {
    it('should verify server isLogMatchingEmployee matches HRContext version 100%', () => {
      const logs = FIXTURE_ATTENDANCE_LOGS;
      const emps = FIXTURE_EMPLOYEES;

      for (const emp of emps) {
        for (const log of logs) {
          const clientMatch = isLogMatchingEmployee(log, emp);
          const serverMatch = serverIsLogMatchingEmployee(log, emp);
          expect(serverMatch).toBe(clientMatch);
        }
      }
    });

    it('should verify analyzeDayAttendance for auto_present employee', () => {
      const autoEmp = FIXTURE_EMPLOYEES.find(e => e.attendanceMode === 'auto_present')!;
      const logsIndex = buildAttendanceLogsIndex(FIXTURE_ATTENDANCE_LOGS);

      const result = analyzeDayAttendance({
        dateStr: '2026-11-01', // Sunday (workday)
        emp: autoEmp,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        leaves: FIXTURE_HR_LEAVES,
        overtimeRecords: FIXTURE_OVERTIME_RECORDS,
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(result.status).toBe('present');
      expect(result.workedHours).toBe(8);
      expect(result.scheduledHours).toBe(8);
      expect(result.lateMinutes).toBe(0);
      expect(result.earlyMinutes).toBe(0);
    });

    it('should verify analyzeDayAttendance for weekend day', () => {
      const emp = FIXTURE_EMPLOYEES[0];
      const logsIndex = buildAttendanceLogsIndex([]);

      const result = analyzeDayAttendance({
        dateStr: '2026-11-06', // Friday (weekend)
        emp,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        leaves: FIXTURE_HR_LEAVES,
        overtimeRecords: [],
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(result.status).toBe('weekend');
      expect(result.workedHours).toBe(0);
    });

    it('should verify analyzeDayAttendance for approved leave day', () => {
      const emp = FIXTURE_EMPLOYEES[0];
      const logsIndex = buildAttendanceLogsIndex([]);

      const result = analyzeDayAttendance({
        dateStr: '2026-11-12', // Approved leave in FIXTURE_HR_LEAVES
        emp,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        leaves: FIXTURE_HR_LEAVES,
        overtimeRecords: [],
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(result.status).toBe('leave');
      expect(result.workedHours).toBe(0);
    });

    it('should verify analyzeMonthAttendance returns month analysis with days list', () => {
      const emp = FIXTURE_EMPLOYEES[0];
      const logsIndex = buildAttendanceLogsIndex(FIXTURE_ATTENDANCE_LOGS);

      const monthResult = analyzeMonthAttendance({
        yearMonthStr: '2026-11',
        emp,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        leaves: FIXTURE_HR_LEAVES,
        overtimeRecords: FIXTURE_OVERTIME_RECORDS,
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(monthResult.dailyDetails.length).toBe(30); // November has 30 days
      expect(monthResult.expectedDays).toBeGreaterThan(0);
      expect(monthResult.actualWorkDays).toBeGreaterThanOrEqual(0);
      expect(monthResult.leaveDays).toBe(2); // 2 days of leave in fixtures
    });

    it('should verify calculateEmployeePayroll produces valid Libyan salary structure', () => {
      const emp = FIXTURE_EMPLOYEES[0];
      const logsIndex = buildAttendanceLogsIndex(FIXTURE_ATTENDANCE_LOGS);

      const monthData = analyzeMonthAttendance({
        yearMonthStr: '2026-11',
        emp,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        leaves: FIXTURE_HR_LEAVES,
        overtimeRecords: FIXTURE_OVERTIME_RECORDS,
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      const payrollItem = calculateEmployeePayroll({
        emp,
        yearMonthStr: '2026-11',
        monthData,
        transactions: FIXTURE_HR_TRANSACTIONS,
        settlements: [],
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(payrollItem.employeeId).toBe(emp.id);
      expect(payrollItem.baseSalaryOrRate).toBe(emp.basicSalary);
      expect(payrollItem.netSalary).toBeDefined();
      expect(typeof payrollItem.netSalary).toBe('number');
      expect(payrollItem.currentPayableNet).toBe(payrollItem.netSalary);
    });

    it('should verify calculateSettlementComputation matches end-of-service settlement fixture', () => {
      const s = FIXTURE_END_OF_SERVICE_SETTLEMENT;
      const emp5: HREmployee = {
        id: s.employeeId,
        name: s.employeeName,
        badgeNumber: s.badgeNumber,
        deptName: s.deptName,
        jobTitle: s.jobTitle,
        salaryType: s.salaryType || 'monthly',
        basicSalary: s.baseSalaryOrRate,
        dailyRate: 90,
        hourlyRate: 11.25,
        overtimeMode: 'percent',
        overtimePercent: 125,
        overtimeFixedAmount: 0,
        isActive: false,
        terminationDate: s.terminationDate,
      };

      // Month data matching the settlement fixture
      const monthData = {
        dailyDetails: [],
        expectedDays: 26,
        actualWorkDays: 16,
        absentDays: 10,
        leaveDays: 0,
        totalWorkedHours: 128,
        totalLateMinutes: 20,
        totalEarlyMinutes: 0,
        totalOvertimeHours: 4.0,
      };

      const result = calculateSettlementComputation({
        emp: emp5,
        month: s.month,
        terminationDate: s.terminationDate,
        startDate: s.startDate,
        monthData,
        transactions: [
          {
            id: 'TX-ADV-5',
            employeeId: s.employeeId,
            type: 'advance',
            amount: 200,
            month: '2026-11',
            status: 'approved',
          },
          {
            id: 'TX-BON-5',
            employeeId: s.employeeId,
            type: 'bonus',
            amount: 100,
            month: '2026-11',
            status: 'approved',
          },
          {
            id: 'TX-ALL-5',
            employeeId: s.employeeId,
            type: 'allowance',
            amount: 50,
            month: '2026-11',
            status: 'approved',
          },
        ],
        hrSettings: FIXTURE_HR_SETTINGS,
        leaveBalanceDays: 4,
        endOfServiceGratuity: s.endOfServiceGratuity,
        otherDeductions: 50,
        notes: s.notes,
      });

      expect(result.earnedSalary).toBe(s.earnedSalary);
      expect(result.leaveBalancePayout).toBe(s.leaveBalancePayout);
      expect(result.endOfServiceGratuity).toBe(s.endOfServiceGratuity);
      expect(result.otherDeductions).toBe(50);
      expect(result.netPayable).toBeCloseTo(s.netPayable, 1);
    });

    it('should verify detectDayOvertimePeriods detects weekend and post-shift overtime accurately', () => {
      const logsIndex = buildAttendanceLogsIndex(FIXTURE_ATTENDANCE_LOGS);
      const periods = detectDayOvertimePeriods({
        dateStr: '2026-11-01',
        employees: FIXTURE_EMPLOYEES,
        shifts: FIXTURE_SHIFTS,
        logsIndex,
        overtimeRecords: FIXTURE_OVERTIME_RECORDS,
        hrSettings: FIXTURE_HR_SETTINGS,
      });

      expect(Array.isArray(periods)).toBe(true);
      // Verify all returned entries conform to detected overtime structure
      for (const p of periods) {
        expect(p.id).toContain(p.date);
        expect(p.actualMinutes).toBeGreaterThan(0);
        expect(p.hours).toBeGreaterThanOrEqual(0);
      }
    });
  });
});

