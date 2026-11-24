import type {
  HRPayrollRecord,
  HRPayrollItem,
  HRTransaction,
  HREmployee,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { HRSettings } from '../../../../context/HRContext';
import type { PayrollTotals, SettlementPreviewData } from '../types';

export const formatMonthArabic = (ym: string): string => {
  if (!ym || ym.length < 7) return '';
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('ar-LY', { month: 'long', year: 'numeric' });
};

export const generateAvailableMonths = (
  currentYearMonth: string,
  payrollRecords: HRPayrollRecord[],
  transactions: HRTransaction[]
): string[] => {
  const monthsSet = new Set<string>();
  monthsSet.add(currentYearMonth);

  payrollRecords.forEach((r) => {
    if (r.month) monthsSet.add(r.month);
  });

  transactions.forEach((t) => {
    if (t.month) monthsSet.add(t.month);
    else if (t.date) monthsSet.add(t.date.slice(0, 7));
  });

  const [cy, cm] = currentYearMonth.split('-').map(Number);
  for (let i = 0; i < 24; i++) {
    let y = cy;
    let m = cm - i;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    monthsSet.add(`${y}-${String(m).padStart(2, '0')}`);
  }

  return Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
};

export const calculatePayrollTotals = (items: HRPayrollItem[]): PayrollTotals => {
  let totalBase = 0;
  let totalOvertime = 0;
  let totalLateDeductions = 0;
  let totalEarlyDeductions = 0;
  let totalDelayDeductions = 0;
  let totalBonuses = 0;
  let totalAllowances = 0;
  let totalAdvances = 0;
  let totalDeductions = 0;
  let totalNet = 0;
  let totalSettledOffCyclePaid = 0;
  let totalPayableCurrent = 0;

  items.forEach((item) => {
    totalBase += item.baseSalaryOrRate || 0;
    totalOvertime += item.overtimeAmount || 0;
    const itemLateDed = item.lateDeduction || 0;
    const itemEarlyDed = item.earlyDeduction || 0;
    const itemDelayDed = item.delayDeduction ?? itemLateDed + itemEarlyDed;
    totalLateDeductions += itemLateDed;
    totalEarlyDeductions += itemEarlyDed;
    totalDelayDeductions += itemDelayDed;
    totalBonuses += item.bonuses || 0;
    totalAllowances += item.allowances || 0;
    totalAdvances += item.advances || 0;
    totalDeductions += item.deductions || 0;
    totalNet += item.netSalary || 0;

    if (item.isSettledOffCycle) {
      totalSettledOffCyclePaid += item.settlementAmountPaid ?? item.netSalary ?? 0;
    } else {
      totalPayableCurrent += item.currentPayableNet ?? item.netSalary ?? 0;
    }
  });

  const totalAdditions = totalBonuses + totalAllowances;
  const totalAdvAndDed = totalAdvances + totalDeductions;

  return {
    totalBase,
    totalOvertime,
    totalLateDeductions,
    totalEarlyDeductions,
    totalDelayDeductions,
    totalBonuses,
    totalAllowances,
    totalAdditions,
    totalAdvances,
    totalDeductions,
    totalAdvAndDed,
    totalNet,
    totalSettledOffCyclePaid,
    totalPayableCurrent,
  };
};

export interface CalculateSettlementPreviewParams {
  emp: HREmployee;
  monthAttendance: HRMonthAttendanceAnalysis | null;
  hrSettings: HRSettings;
  empTransactions: HRTransaction[];
  settlementLeavePayout: number;
  settlementGratuity: number;
  settlementOtherDeductions: number;
}

export const calculateSettlementPreview = ({
  emp,
  monthAttendance,
  hrSettings,
  empTransactions,
  settlementLeavePayout,
  settlementGratuity,
  settlementOtherDeductions,
}: CalculateSettlementPreviewParams): SettlementPreviewData => {
  const workDaysInMonth = hrSettings.workDaysPerMonth || 26;
  const hoursPerDay = hrSettings.standardHoursPerDay || 8;

  let baseSalaryOrRate = 0;
  let hourlyRate = 0;
  let earnedSalary = 0;

  if (emp.salaryType === 'daily') {
    baseSalaryOrRate = Number(emp.dailyRate) || 0;
    hourlyRate = hoursPerDay > 0 ? baseSalaryOrRate / hoursPerDay : 0;
    earnedSalary = (monthAttendance?.actualWorkDays || 0) * baseSalaryOrRate;
  } else {
    baseSalaryOrRate = Number(emp.basicSalary) || 0;
    const dailyEquivalent = workDaysInMonth > 0 ? baseSalaryOrRate / workDaysInMonth : 0;
    hourlyRate = hoursPerDay > 0 ? dailyEquivalent / hoursPerDay : 0;
    earnedSalary = Math.round((monthAttendance?.actualWorkDays || 0) * dailyEquivalent * 100) / 100;
  }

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
  const overtimeAmount = Math.round((monthAttendance?.totalOvertimeHours || 0) * otRate * 100) / 100;

  const lateHours = (monthAttendance?.totalLateMinutes || 0) / 60;
  const earlyHours = (monthAttendance?.totalEarlyMinutes || 0) / 60;
  const delayDeduction = Math.round((lateHours + earlyHours) * hourlyRate * 100) / 100;

  const advances = empTransactions
    .filter((t) => t.type === 'advance')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const deductions = empTransactions
    .filter((t) => t.type === 'deduction')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const bonuses = empTransactions
    .filter((t) => t.type === 'bonus')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const allowances = empTransactions
    .filter((t) => t.type === 'allowance')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const leavePayout = Number(settlementLeavePayout) || 0;
  const gratuity = Number(settlementGratuity) || 0;
  const otherDeds = Number(settlementOtherDeductions) || 0;

  const totalAdditions = earnedSalary + overtimeAmount + bonuses + allowances + leavePayout + gratuity;
  const totalDeductions = delayDeduction + advances + deductions + otherDeds;
  const netPayable = Math.round((totalAdditions - totalDeductions) * 100) / 100;

  return {
    emp,
    monthAttendance,
    baseSalaryOrRate,
    earnedSalary,
    overtimeHours: monthAttendance?.totalOvertimeHours || 0,
    overtimeAmount,
    lateMinutes: monthAttendance?.totalLateMinutes || 0,
    earlyMinutes: monthAttendance?.totalEarlyMinutes || 0,
    delayDeduction,
    bonuses,
    allowances,
    advances,
    deductions,
    leavePayout,
    gratuity,
    otherDeds,
    totalAdditions,
    totalDeductions,
    netPayable,
  };
};
