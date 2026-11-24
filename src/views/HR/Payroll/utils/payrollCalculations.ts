import type { HRPayrollRecord, HRPayrollItem, HRTransaction } from '../../../../types';
import type { PayrollTotals } from '../types';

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
