import type {
  HREmployee,
  HRTransaction,
  HREndOfServiceSettlement,
  HRSettings,
  HRMonthAttendanceAnalysis,
} from '../../src/types/index';

export interface CalculateSettlementComputationParams {
  emp: HREmployee;
  month: string;
  terminationDate: string;
  startDate: string;
  endDate?: string;
  monthData: HRMonthAttendanceAnalysis;
  transactions: HRTransaction[];
  hrSettings: HRSettings;
  leaveBalanceDays?: number;
  leaveBalancePayout?: number;
  endOfServiceGratuity?: number;
  otherDeductions?: number;
  notes?: string;
}

export function calculateSettlementComputation({
  emp,
  month,
  terminationDate,
  startDate,
  endDate,
  monthData,
  transactions,
  hrSettings,
  leaveBalanceDays = 0,
  leaveBalancePayout: explicitLeavePayout,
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
    earnedSalary = (monthData.actualWorkDays || 0) * baseSalaryOrRate;
  } else {
    baseSalaryOrRate = Number(emp.basicSalary) || 0;
    dailyEquivalent = workDaysInMonth > 0 ? baseSalaryOrRate / workDaysInMonth : 0;
    earnedSalary = Math.round((monthData.actualWorkDays || 0) * dailyEquivalent * 100) / 100;
  }

  const hourlyRate = hoursPerDay > 0 ? dailyEquivalent / hoursPerDay : 0;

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
  otRate = Math.round(otRate * 100) / 100;
  const overtimeAmount = Math.round((monthData.totalOvertimeHours || 0) * otRate * 100) / 100;

  const lateHours = (monthData.totalLateMinutes || 0) / 60;
  const earlyHours = (monthData.totalEarlyMinutes || 0) / 60;
  const delayDeduction = Math.round((lateHours + earlyHours) * hourlyRate * 100) / 100;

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

  const leaveBalancePayout = explicitLeavePayout !== undefined
    ? Math.round((Number(explicitLeavePayout) || 0) * 100) / 100
    : Math.round(leaveBalanceDays * dailyEquivalent * 100) / 100;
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
    endDate: endDate || terminationDate,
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
