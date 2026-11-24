import type {
  HREmployee,
  HRMonthAttendanceAnalysis,
} from '../../../types';

export interface PayrollTotals {
  totalBase: number;
  totalOvertime: number;
  totalLateDeductions: number;
  totalEarlyDeductions: number;
  totalDelayDeductions: number;
  totalBonuses: number;
  totalAllowances: number;
  totalAdditions: number;
  totalAdvances: number;
  totalDeductions: number;
  totalAdvAndDed: number;
  totalNet: number;
  totalSettledOffCyclePaid: number;
  totalPayableCurrent: number;
}

export interface SettlementPreviewData {
  emp: HREmployee;
  monthAttendance: HRMonthAttendanceAnalysis | null;
  baseSalaryOrRate: number;
  earnedSalary: number;
  overtimeHours: number;
  overtimeAmount: number;
  lateMinutes: number;
  earlyMinutes: number;
  delayDeduction: number;
  bonuses: number;
  allowances: number;
  advances: number;
  deductions: number;
  leavePayout: number;
  gratuity: number;
  otherDeds: number;
  totalAdditions: number;
  totalDeductions: number;
  netPayable: number;
}
