import { describe, expect, it } from 'vitest';
import type { HRPayrollRecord, HRTransaction } from '../src/types';
import {
  computeTransactionsStats,
  filterTransactions,
  getMonthLockReason,
  getSelectableMonths,
  isMonthLocked,
  validateTransactionForm,
} from '../src/views/HR/Transactions/utils/transactionsHelpers';

function makeTrans(overrides: Partial<HRTransaction> = {}): HRTransaction {
  return {
    id: 'tr-1',
    employeeId: 'emp-1',
    employeeName: 'سالم علي',
    type: 'advance',
    amount: 250,
    date: '2026-12-01',
    month: '2026-12',
    reason: 'سلفة شخصية',
    status: 'pending',
    ...overrides,
  };
}

describe('transactionsHelpers pure functions', () => {
  it('filters transactions by month, type, employeeId, and search query', () => {
    const list: HRTransaction[] = [
      makeTrans({ id: '1', employeeId: 'e1', employeeName: 'أحمد سالم', type: 'advance', month: '2026-12', reason: 'طارئة' }),
      makeTrans({ id: '2', employeeId: 'e2', employeeName: 'خالد عمر', type: 'bonus', month: '2026-12', reason: 'إنجاز مشروع' }),
      makeTrans({ id: '3', employeeId: 'e1', employeeName: 'أحمد سالم', type: 'deduction', month: '2026-11', reason: 'تأخير' }),
    ];

    expect(
      filterTransactions(list, {
        selectedMonth: '2026-12',
        filterType: 'all',
        filterEmployeeId: 'e2',
        searchQuery: 'مشروع',
      }).map(t => t.id),
    ).toEqual(['2']);

    expect(
      filterTransactions(list, {
        selectedMonth: '2026-12',
        filterType: 'advance',
        filterEmployeeId: 'all',
        searchQuery: 'أحمد',
      }).map(t => t.id),
    ).toEqual(['1']);
  });

  it('computes totals per transaction type cleanly and guards empty/null/zero/NaN amounts', () => {
    expect(computeTransactionsStats([])).toEqual({
      advances: 0,
      deductions: 0,
      bonuses: 0,
      allowances: 0,
    });

    const stats = computeTransactionsStats([
      makeTrans({ type: 'advance', amount: 300 }),
      makeTrans({ type: 'advance', amount: 0 }),
      makeTrans({ type: 'deduction', amount: Number.NaN }),
      makeTrans({ type: 'bonus', amount: 150 }),
      makeTrans({ type: 'allowance', amount: 75 }),
    ]);

    expect(stats).toEqual({
      advances: 300,
      deductions: 0,
      bonuses: 150,
      allowances: 75,
    });
    expect(Number.isNaN(stats.deductions)).toBe(false);
  });

  it('enforces month lock rules and validates transaction form safely', () => {
    const payrollRecords: HRPayrollRecord[] = [
      {
        id: 'pr-1',
        month: '2026-12',
        generatedAt: '2026-12-01',
        isApproved: true,
        data: [],
        totalBase: 0,
        totalOvertime: 0,
        totalLateDeductions: 0,
        totalEarlyDeductions: 0,
        totalDelayDeductions: 0,
        totalAdvances: 0,
        totalDeductions: 0,
        totalBonuses: 0,
        totalAllowances: 0,
        totalNet: 0,
      },
    ];

    expect(isMonthLocked('2026-12', '2026-12', payrollRecords)).toBe(true);
    expect(getMonthLockReason('2026-12', '2026-12', payrollRecords)).toBe('معتمد ومسير رسمياً');
    expect(isMonthLocked('2026-10', '2026-12', [])).toBe(true);
    expect(getMonthLockReason('2026-10', '2026-12', [])).toBe('شهر ماضي مغلق');
    expect(isMonthLocked('2027-01', '2026-12', payrollRecords)).toBe(false);

    expect(validateTransactionForm(makeTrans({ employeeId: '' }), '2026-12', []).valid).toBe(false);
    expect(validateTransactionForm(makeTrans({ amount: 0 }), '2026-12', []).valid).toBe(false);
    expect(validateTransactionForm(makeTrans({ amount: Number.NaN }), '2026-12', []).valid).toBe(false);
    expect(validateTransactionForm(makeTrans({ month: '2026-12', amount: 100 }), '2026-12', payrollRecords).valid).toBe(false);
    expect(validateTransactionForm(makeTrans({ month: '2027-01', amount: 100 }), '2026-12', payrollRecords)).toEqual({
      valid: true,
      targetMonth: '2027-01',
    });

    const months = getSelectableMonths('2026-12');
    expect(months).toContain('2026-12');
    expect(months).toContain('2027-12');
    expect(months).toContain('2026-09');
  });
});
