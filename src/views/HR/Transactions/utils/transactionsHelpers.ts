import type { HRPayrollRecord, HRTransaction, HRTransactionType } from '../../../../types';
import type { TransactionsFilterState, TransactionsStats } from '../types';
import type { BadgeTone } from '../../../../components/ui/uiClasses';

/** Formats a YYYY-MM string to localized Arabic month + year label. */
export function formatMonthArabic(ym: string): string {
  if (!ym || ym.length < 7) return '';
  const [y, m] = ym.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return ym;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('ar-LY', { month: 'long', year: 'numeric' });
}

/** Checks whether a YYYY-MM month is locked by an approved payroll or is strictly in the past. */
export function isMonthLocked(
  monthStr: string | undefined,
  currentYearMonth: string,
  payrollRecords: HRPayrollRecord[] | null | undefined,
): boolean {
  if (!monthStr) return false;
  if (Array.isArray(payrollRecords) && payrollRecords.some(r => r?.month === monthStr && r.isApproved)) {
    return true;
  }
  return monthStr < currentYearMonth;
}

/** Returns the human-readable Arabic lock reason for a given month. */
export function getMonthLockReason(
  monthStr: string | undefined,
  currentYearMonth: string,
  payrollRecords: HRPayrollRecord[] | null | undefined,
): string {
  if (!monthStr) return '';
  if (Array.isArray(payrollRecords) && payrollRecords.some(r => r?.month === monthStr && r.isApproved)) {
    return 'معتمد ومسير رسمياً';
  }
  if (monthStr < currentYearMonth) {
    return 'شهر ماضي مغلق';
  }
  return '';
}

/** Builds ordered YYYY-MM list for month dropdown (current + 12 future + 3 past + active month). */
export function getSelectableMonths(currentYearMonth: string, extraMonth?: string): string[] {
  const list: string[] = [currentYearMonth];
  const [cy, cm] = currentYearMonth.split('-').map(Number);
  if (!Number.isFinite(cy) || !Number.isFinite(cm)) return list;

  for (let i = 1; i <= 12; i++) {
    let y = cy;
    let m = cm + i;
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    list.push(`${y}-${String(m).padStart(2, '0')}`);
  }

  for (let i = 1; i <= 3; i++) {
    let y = cy;
    let m = cm - i;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    list.push(`${y}-${String(m).padStart(2, '0')}`);
  }

  if (extraMonth && !list.includes(extraMonth)) {
    list.push(extraMonth);
  }

  return Array.from(new Set(list)).sort((a, b) => b.localeCompare(a));
}

/** Applies compound month, type, employee, and search filters safely with null tolerance. */
export function filterTransactions(
  transactions: HRTransaction[] | null | undefined,
  filters: TransactionsFilterState,
): HRTransaction[] {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];
  const query = (filters.searchQuery || '').trim().toLowerCase();
  const month = filters.selectedMonth || '';
  const fType = filters.filterType || 'all';
  const fEmpId = filters.filterEmployeeId || 'all';

  return transactions.filter(t => {
    if (!t) return false;
    const transMonth = t.month || (t.date ? String(t.date).slice(0, 7) : '');
    const matchMonth = !month || transMonth === month;
    const matchType = fType === 'all' || t.type === fType;
    const matchEmp = fEmpId === 'all' || String(t.employeeId) === String(fEmpId);
    const empName = String(t.employeeName || '').toLowerCase();
    const reason = String(t.reason || '').toLowerCase();
    const matchSearch = !query || empName.includes(query) || reason.includes(query);

    return matchMonth && matchType && matchEmp && matchSearch;
  });
}

/** Computes aggregate sums for advances, deductions, bonuses, and allowances without NaN. */
export function computeTransactionsStats(
  transactions: HRTransaction[] | null | undefined,
): TransactionsStats {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return { advances: 0, deductions: 0, bonuses: 0, allowances: 0 };
  }

  let advances = 0;
  let deductions = 0;
  let bonuses = 0;
  let allowances = 0;

  transactions.forEach(t => {
    if (!t) return;
    const amt = Number(t.amount);
    const safeAmt = Number.isFinite(amt) ? amt : 0;
    if (t.type === 'advance') advances += safeAmt;
    else if (t.type === 'deduction') deductions += safeAmt;
    else if (t.type === 'bonus') bonuses += safeAmt;
    else if (t.type === 'allowance') allowances += safeAmt;
  });

  return { advances, deductions, bonuses, allowances };
}

export type TransactionValidationResult =
  | { valid: true; targetMonth: string }
  | { valid: false; error: string };

/** Validates required fields, positive amount, and open month status before saving a transaction. */
export function validateTransactionForm(
  trans: HRTransaction,
  currentYearMonth: string,
  payrollRecords: HRPayrollRecord[] | null | undefined,
): TransactionValidationResult {
  if (!trans.employeeId) {
    return { valid: false, error: 'الرجاء اختيار الموظف' };
  }
  const amount = Number(trans.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { valid: false, error: 'الرجاء إدخال مبلغ صحيح أكبر من صفر' };
  }
  const targetMonth = trans.month || currentYearMonth;
  if (isMonthLocked(targetMonth, currentYearMonth, payrollRecords)) {
    const reason = getMonthLockReason(targetMonth, currentYearMonth, payrollRecords);
    return {
      valid: false,
      error: `عذراً، لا يمكن قيد حركة مالية لشهر (${targetMonth}) لأن ${reason}.\n\nلحماية السجلات المحاسبية، يمكن قيد السلفيات والبدلات فقط على الأشهر الحالية المفتوحة أو المستقبلية.`,
    };
  }
  return { valid: true, targetMonth };
}

/** Returns localized label and badge tone for a transaction type. */
export function getTransactionTypeMeta(type: HRTransactionType | string): {
  label: string;
  tone: BadgeTone;
} {
  switch (type) {
    case 'advance':
      return { label: 'سلفة مالية', tone: 'danger' };
    case 'deduction':
      return { label: 'خصم جزائي', tone: 'warning' };
    case 'bonus':
      return { label: 'مكافأة تشجيعية', tone: 'success' };
    case 'allowance':
    default:
      return { label: 'بدل إضافي', tone: 'info' };
  }
}

/** Tooltip shown on a transaction whose payroll month is closed. */
export const lockedTitle = (month: string) =>
  `مغلق: مسير شهر (${month}) معتمد ومسير رسمياً أو من الأشهر الماضية، لا يمكن التعديل عليه أو الحذف منه`;
