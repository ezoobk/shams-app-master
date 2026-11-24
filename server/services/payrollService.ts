import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HRTransaction,
  HREndOfServiceSettlement,
  HROvertimeRecord,
  HRPayrollItem,
  HRSettings,
  HRMonthAttendanceAnalysis,
} from '../../src/types/index';
import { analyzeMonthAttendance } from './attendance/monthEngine';
import { buildAttendanceLogsIndex } from './attendance/helpers';

export interface CalculateEmployeePayrollParams {
  emp: HREmployee;
  yearMonthStr: string;
  monthData: HRMonthAttendanceAnalysis;
  transactions: HRTransaction[];
  settlements: HREndOfServiceSettlement[];
  hrSettings: HRSettings;
}

export function calculateEmployeePayroll({
  emp,
  yearMonthStr,
  monthData,
  transactions,
  settlements,
  hrSettings,
}: CalculateEmployeePayrollParams): HRPayrollItem {
  const workDaysInMonth = hrSettings.workDaysPerMonth || 26;
  const hoursPerDay = hrSettings.standardHoursPerDay || 8;

  // Check if settled off-cycle
  const matchingSettlement = settlements.find(
    s => String(s.employeeId) === String(emp.id) && s.month === yearMonthStr
  );

  if (matchingSettlement) {
    return {
      employeeId: emp.id,
      employeeName: emp.name,
      badgeNumber: emp.isZkLinked === false ? '' : (emp.badgeNumber || emp.id),
      attendanceMode: emp.attendanceMode,
      jobTitle: matchingSettlement.jobTitle || emp.jobTitle || 'موظف',
      deptName: matchingSettlement.deptName || emp.deptName || 'القسم العام',
      salaryType: matchingSettlement.salaryType || emp.salaryType || 'monthly',
      baseSalaryOrRate: matchingSettlement.baseSalaryOrRate,
      expectedDays: matchingSettlement.actualWorkDays + matchingSettlement.absentDays,
      actualWorkDays: matchingSettlement.actualWorkDays,
      absentDays: matchingSettlement.absentDays,
      leaveDays: 0,
      lateMinutes: matchingSettlement.lateMinutes,
      lateDeduction: matchingSettlement.delayDeduction,
      earlyMinutes: matchingSettlement.earlyMinutes,
      earlyDeduction: 0,
      delayMinutes: (matchingSettlement.lateMinutes || 0) + (matchingSettlement.earlyMinutes || 0),
      delayDeduction: matchingSettlement.delayDeduction,
      overtimeHours: matchingSettlement.overtimeHours,
      overtimeRate: 0,
      overtimeAmount: matchingSettlement.overtimeAmount,
      bonuses: matchingSettlement.bonuses,
      allowances: matchingSettlement.allowances + (matchingSettlement.leaveBalancePayout || 0) + (matchingSettlement.endOfServiceGratuity || 0),
      advances: matchingSettlement.advances,
      deductions: matchingSettlement.deductions + (matchingSettlement.otherDeductions || 0),
      earnedSalary: matchingSettlement.earnedSalary,
      netSalary: matchingSettlement.netPayable,
      isSettledOffCycle: true,
      settlementId: matchingSettlement.id,
      settlementDate: matchingSettlement.settlementDate,
      settlementAmountPaid: matchingSettlement.netPayable,
      currentPayableNet: 0,
      notes: `مُصفى بمخالصة رقم (${matchingSettlement.id}) بتاريخ ${matchingSettlement.settlementDate}`,
    };
  }

  let hourlyRate = 0;
  let baseSalaryOrRate = 0;
  let earnedSalary = 0;

  if (emp.salaryType === 'daily') {
    baseSalaryOrRate = Number(emp.dailyRate) || 0;
    hourlyRate = hoursPerDay > 0 ? baseSalaryOrRate / hoursPerDay : 0;
    earnedSalary = monthData.actualWorkDays * baseSalaryOrRate;
  } else {
    baseSalaryOrRate = Number(emp.basicSalary) || 0;
    const dailyEquivalent = workDaysInMonth > 0 ? baseSalaryOrRate / workDaysInMonth : 0;
    hourlyRate = hoursPerDay > 0 ? dailyEquivalent / hoursPerDay : 0;
    const absenceDeduction = monthData.absentDays * dailyEquivalent;
    earnedSalary = Math.max(0, baseSalaryOrRate - absenceDeduction);
  }

  // Overtime rate
  let otRate = 0;
  const otMode = emp.overtimeMode || 'general';
  if (otMode === 'fixed') {
    otRate = Number(emp.overtimeFixedAmount) || 0;
  } else if (otMode === 'percent') {
    otRate = hourlyRate * ((Number(emp.overtimePercent) || 125) / 100);
  } else {
    if (hrSettings.generalOvertimeMode === 'fixed') {
      otRate = Number(hrSettings.generalOvertimeFixedRate) || 0;
    } else {
      otRate = hourlyRate * ((Number(hrSettings.generalOvertimePercent) || 125) / 100);
    }
  }
  otRate = Math.round(otRate * 100) / 100;
  const overtimeAmount = Math.round(monthData.totalOvertimeHours * otRate * 100) / 100;

  // Late & early deductions
  const lateHours = (monthData.totalLateMinutes || 0) / 60;
  const lateDeduction = Math.round(lateHours * hourlyRate * 100) / 100;
  const earlyHours = (monthData.totalEarlyMinutes || 0) / 60;
  const earlyDeduction = Math.round(earlyHours * hourlyRate * 100) / 100;
  const delayMinutes = (monthData.totalLateMinutes || 0) + (monthData.totalEarlyMinutes || 0);
  const delayDeduction = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

  // Filter transactions
  const empTrans = transactions.filter(t => {
    const matchEmp = String(t.employeeId) === String(emp.id);
    if (!matchEmp || t.status === 'cancelled') return false;
    const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
    return transMonth === yearMonthStr;
  });

  const advances = empTrans.filter(t => t.type === 'advance').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const deductions = empTrans.filter(t => t.type === 'deduction').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bonuses = empTrans.filter(t => t.type === 'bonus').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const allowances = empTrans.filter(t => t.type === 'allowance').reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const netSalary = Math.round(
    (earnedSalary + overtimeAmount + bonuses + allowances - lateDeduction - earlyDeduction - advances - deductions) * 100
  ) / 100;

  return {
    employeeId: emp.id,
    employeeName: emp.name,
    badgeNumber: emp.isZkLinked === false ? '' : (emp.badgeNumber || emp.id),
    attendanceMode: emp.attendanceMode,
    jobTitle: emp.jobTitle || 'موظف',
    deptName: emp.deptName || 'القسم العام',
    salaryType: emp.salaryType || 'monthly',
    baseSalaryOrRate,
    expectedDays: monthData.expectedDays,
    actualWorkDays: monthData.actualWorkDays,
    absentDays: monthData.absentDays,
    leaveDays: monthData.leaveDays,
    lateMinutes: monthData.totalLateMinutes,
    lateDeduction,
    earlyMinutes: monthData.totalEarlyMinutes,
    earlyDeduction,
    delayMinutes,
    delayDeduction,
    overtimeHours: monthData.totalOvertimeHours,
    overtimeRate: otRate,
    overtimeAmount,
    bonuses,
    allowances,
    advances,
    deductions,
    earnedSalary: Math.round(earnedSalary * 100) / 100,
    netSalary,
    isSettledOffCycle: false,
    settlementAmountPaid: 0,
    currentPayableNet: netSalary,
  };
}

export interface CalculatePeriodPayrollParams {
  employees: HREmployee[];
  yearMonthStr: string;
  shifts: HRShift[];
  attendanceLogs: HRAttendanceLog[];
  leaves: HRLeave[];
  transactions: HRTransaction[];
  settlements: HREndOfServiceSettlement[];
  overtimeRecords?: HROvertimeRecord[];
  hrSettings: HRSettings;
  customStartDate?: string;
  customEndDate?: string;
}

export function calculatePeriodPayroll({
  employees,
  yearMonthStr,
  shifts,
  attendanceLogs,
  leaves,
  transactions,
  settlements,
  overtimeRecords = [],
  hrSettings,
  customStartDate,
  customEndDate,
}: CalculatePeriodPayrollParams): HRPayrollItem[] {
  const monthStart = customStartDate || `${yearMonthStr}-01`;
  const targetEmployees = employees.filter(e => {
    if (e.isActive !== false) return true;
    if (settlements.some(s => String(s.employeeId) === String(e.id) && s.month === yearMonthStr)) return true;
    if (e.terminationDate && e.terminationDate >= monthStart) return true;
    return false;
  });

  const logsIndex = buildAttendanceLogsIndex(attendanceLogs);

  return targetEmployees.map(emp => {
    const monthData = analyzeMonthAttendance({
      yearMonthStr,
      emp,
      shifts,
      logsIndex,
      leaves,
      overtimeRecords,
      hrSettings,
      customStartDate,
      customEndDate,
    });

    return calculateEmployeePayroll({
      emp,
      yearMonthStr,
      monthData,
      transactions,
      settlements,
      hrSettings,
    });
  });
}

export interface CalculateSettlementComputationParams {
  emp: HREmployee;
  month: string;
  terminationDate: string;
  startDate: string;
  monthData: HRMonthAttendanceAnalysis;
  transactions: HRTransaction[];
  hrSettings: HRSettings;
  leaveBalanceDays?: number;
  endOfServiceGratuity?: number;
  otherDeductions?: number;
  notes?: string;
}

export function calculateSettlementComputation({
  emp,
  month,
  terminationDate,
  startDate,
  monthData,
  transactions,
  hrSettings,
  leaveBalanceDays = 0,
  endOfServiceGratuity = 0,
  otherDeductions = 0,
  notes = '',
}: CalculateSettlementComputationParams): Omit<HREndOfServiceSettlement, 'id' | 'isSettled'> {
  const workDaysInMonth = hrSettings.workDaysPerMonth || 26;
  const hoursPerDay = hrSettings.standardHoursPerDay || 8;

  let baseSalaryOrRate = 0;
  let dailyEquivalent = 0;
  let earnedSalary = 0;

  if (emp.salaryType === 'daily') {
    baseSalaryOrRate = Number(emp.dailyRate) || 0;
    dailyEquivalent = baseSalaryOrRate;
    earnedSalary = monthData.actualWorkDays * baseSalaryOrRate;
  } else {
    baseSalaryOrRate = Number(emp.basicSalary) || 0;
    dailyEquivalent = workDaysInMonth > 0 ? baseSalaryOrRate / workDaysInMonth : 0;
    const absenceDeduction = monthData.absentDays * dailyEquivalent;
    earnedSalary = Math.max(0, baseSalaryOrRate - absenceDeduction);
  }

  const hourlyRate = hoursPerDay > 0 ? dailyEquivalent / hoursPerDay : 0;

  let otRate = 0;
  const otMode = emp.overtimeMode || 'general';
  if (otMode === 'fixed') {
    otRate = Number(emp.overtimeFixedAmount) || 0;
  } else if (otMode === 'percent') {
    otRate = hourlyRate * ((Number(emp.overtimePercent) || 125) / 100);
  } else {
    if (hrSettings.generalOvertimeMode === 'fixed') {
      otRate = Number(hrSettings.generalOvertimeFixedRate) || 0;
    } else {
      otRate = hourlyRate * ((Number(hrSettings.generalOvertimePercent) || 125) / 100);
    }
  }
  otRate = Math.round(otRate * 100) / 100;
  const overtimeAmount = Math.round(monthData.totalOvertimeHours * otRate * 100) / 100;

  const lateHours = (monthData.totalLateMinutes || 0) / 60;
  const lateDeduction = Math.round(lateHours * hourlyRate * 100) / 100;
  const earlyHours = (monthData.totalEarlyMinutes || 0) / 60;
  const earlyDeduction = Math.round(earlyHours * hourlyRate * 100) / 100;
  const delayDeduction = Math.round((lateDeduction + earlyDeduction) * 100) / 100;

  const empTrans = transactions.filter(t => {
    const matchEmp = String(t.employeeId) === String(emp.id);
    if (!matchEmp || t.status === 'cancelled') return false;
    const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
    return transMonth === month;
  });

  const advances = empTrans.filter(t => t.type === 'advance').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const deductions = empTrans.filter(t => t.type === 'deduction').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bonuses = empTrans.filter(t => t.type === 'bonus').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const allowances = empTrans.filter(t => t.type === 'allowance').reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const leaveBalancePayout = Math.round(leaveBalanceDays * dailyEquivalent * 100) / 100;
  const totalAdditions = Math.round((earnedSalary + overtimeAmount + bonuses + allowances + leaveBalancePayout + endOfServiceGratuity) * 100) / 100;
  const totalDeductions = Math.round((delayDeduction + advances + deductions + otherDeductions) * 100) / 100;
  const netPayable = Math.round((totalAdditions - totalDeductions) * 100) / 100;

  return {
    employeeId: emp.id,
    employeeName: emp.name,
    badgeNumber: emp.badgeNumber,
    deptName: emp.deptName,
    jobTitle: emp.jobTitle,
    settlementDate: terminationDate,
    month,
    startDate,
    endDate: terminationDate,
    reason: emp.terminationReason || 'termination',
    salaryType: emp.salaryType || 'monthly',
    baseSalaryOrRate,
    actualWorkDays: monthData.actualWorkDays,
    absentDays: monthData.absentDays,
    earnedSalary: Math.round(earnedSalary * 100) / 100,
    overtimeHours: monthData.totalOvertimeHours,
    overtimeAmount,
    bonuses,
    allowances,
    leaveBalancePayout,
    endOfServiceGratuity,
    totalAdditions,
    lateMinutes: monthData.totalLateMinutes,
    earlyMinutes: monthData.totalEarlyMinutes,
    delayDeduction,
    advances,
    deductions,
    otherDeductions,
    totalDeductions,
    netPayable,
    notes,
  };
}
