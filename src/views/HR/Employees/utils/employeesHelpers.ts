import { formatCurrency } from '../../../../utils/formatters';
import type { HREmployee, HRShift } from '../../../../types';
import type { EmployeesFilterState, EmployeesStats } from '../types';

/** Extracts unique non-empty department names from employees. */
export function extractEmployeeDepartments(employees: HREmployee[] | null | undefined): string[] {
  if (!Array.isArray(employees)) return [];
  const set = new Set<string>();
  employees.forEach(e => {
    if (e?.deptName) set.add(e.deptName);
  });
  return Array.from(set);
}

/** Filters employees cleanly across search query (name, badge, job, phone), dept, salary type, and ZK link. */
export function filterEmployees(
  employees: HREmployee[] | null | undefined,
  filters: EmployeesFilterState,
): HREmployee[] {
  if (!Array.isArray(employees) || employees.length === 0) return [];
  const query = (filters.searchQuery || '').trim().toLowerCase();
  const dept = filters.selectedDept || 'all';
  const salaryType = filters.selectedSalaryType || 'all';
  const zkLink = filters.selectedZkLink || 'all';

  return employees.filter(e => {
    if (!e) return false;
    const name = String(e.name || '').toLowerCase();
    const badge = String(e.badgeNumber ?? '');
    const job = String(e.jobTitle || '').toLowerCase();
    const phone = String(e.phone || '').toLowerCase();

    const matchSearch =
      !query ||
      name.includes(query) ||
      badge.includes(query) ||
      job.includes(query) ||
      phone.includes(query);

    const matchDept = dept === 'all' || e.deptName === dept;
    const matchSalary = salaryType === 'all' || e.salaryType === salaryType;
    const matchZk =
      zkLink === 'all' ||
      (zkLink === 'zk' && e.isZkLinked !== false) ||
      (zkLink === 'manual' && e.isZkLinked === false);

    return matchSearch && matchDept && matchSalary && matchZk;
  });
}

/** Computes workforce summary stats safely without NaN even on missing or zero salaries. */
export function computeEmployeesStats(
  employees: HREmployee[] | null | undefined,
): EmployeesStats {
  if (!Array.isArray(employees) || employees.length === 0) {
    return {
      total: 0,
      zkCount: 0,
      manualCount: 0,
      monthlyCount: 0,
      dailyCount: 0,
      totalSalaries: 0,
    };
  }

  let monthlyCount = 0;
  let dailyCount = 0;
  let zkCount = 0;
  let manualCount = 0;
  let totalSalaries = 0;

  employees.forEach(e => {
    if (!e) return;
    if (e.isZkLinked === false) manualCount++;
    else zkCount++;

    if (e.salaryType === 'daily') {
      dailyCount++;
    } else {
      monthlyCount++;
      const salary = Number(e.basicSalary);
      totalSalaries += Number.isFinite(salary) ? salary : 0;
    }
  });

  return {
    total: employees.length,
    zkCount,
    manualCount,
    monthlyCount,
    dailyCount,
    totalSalaries,
  };
}

export type EmployeeValidationResult =
  | { valid: true; trimmedBadge: string; isZk: boolean }
  | { valid: false; error: string };

/** Validates required name and badge uniqueness rules for ZK-linked vs manual employees. */
export function validateEmployeeForm(
  editingEmp: HREmployee,
  employees: HREmployee[],
): EmployeeValidationResult {
  if (!String(editingEmp.name || '').trim()) {
    return { valid: false, error: 'الرجاء إدخال اسم الموظف' };
  }

  const isZk = editingEmp.isZkLinked !== false;
  const trimmedBadge = String(editingEmp.badgeNumber || '').trim();

  if (isZk) {
    if (!trimmedBadge) {
      return {
        valid: false,
        error: 'الرجاء إدخال رقم البصمة في الجهاز (Badge Number) للموظف المربوط بجهاز البصمة',
      };
    }
    const duplicate = employees.find(
      e => e.id !== editingEmp.id && e.isZkLinked !== false && String(e.badgeNumber || '').trim() === trimmedBadge,
    );
    if (duplicate) {
      return {
        valid: false,
        error: `رقم البصمة (${trimmedBadge}) مستخدم بالفعل للموظف: "${duplicate.name}". يرجى إدخال رقم بصمة آخر.`,
      };
    }
  } else if (trimmedBadge) {
    const duplicate = employees.find(
      e => e.id !== editingEmp.id && String(e.badgeNumber || '').trim() === trimmedBadge,
    );
    if (duplicate) {
      return {
        valid: false,
        error: `الرقم الوظيفي أو الكود (${trimmedBadge}) مستخدم بالفعل للموظف: "${duplicate.name}".`,
      };
    }
  }

  return { valid: true, trimmedBadge, isZk };
}

/** Finds morning (09:xx) and evening (14:xx) shift IDs for dual-shift preset assignment. */
export function findDualShiftIds(shifts: HRShift[] | null | undefined): string[] {
  if (!Array.isArray(shifts) || shifts.length === 0) return [];
  const mShift = shifts.find(s => (s.startTime && s.startTime.startsWith('09')) || s.name.includes('صباح'));
  const eShift = shifts.find(s => (s.startTime && s.startTime.startsWith('14')) || s.name.includes('مساء'));
  const targetIds: string[] = [];
  if (mShift) targetIds.push(mShift.id);
  if (eShift && (!mShift || eShift.id !== mShift.id)) targetIds.push(eShift.id);
  return targetIds;
}

export const salaryText = (emp: HREmployee) =>
  emp.salaryType === 'daily'
    ? `${formatCurrency(emp.dailyRate || 0)} د.ل / يوم`
    : `${formatCurrency(emp.basicSalary || 0)} د.ل`;

export const overtimeText = (emp: HREmployee) =>
  emp.overtimeMode === 'fixed'
    ? `${formatCurrency(emp.overtimeFixedAmount)} د.ل/ساعة`
    : emp.overtimeMode === 'percent'
      ? `${emp.overtimePercent}%`
      : null;
