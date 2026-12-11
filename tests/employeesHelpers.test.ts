import { describe, expect, it } from 'vitest';
import type { HREmployee, HRShift } from '../src/types';
import {
  computeEmployeesStats,
  extractEmployeeDepartments,
  filterEmployees,
  findDualShiftIds,
  validateEmployeeForm,
} from '../src/views/HR/Employees/utils/employeesHelpers';

function makeEmployee(overrides: Partial<HREmployee> = {}): HREmployee {
  return {
    id: 'emp-1',
    name: 'سالم محمد',
    badgeNumber: '101',
    phone: '0911234567',
    deptName: 'الورشة',
    jobTitle: 'فني لحام',
    isZkLinked: true,
    salaryType: 'monthly',
    basicSalary: 2000,
    dailyRate: 0,
    overtimeMode: 'general',
    overtimePercent: 125,
    overtimeFixedAmount: 15,
    isActive: true,
    ...overrides,
  };
}

describe('employeesHelpers pure functions', () => {
  it('filters employees by compound search (name, badge, job, phone), dept, salary type, and ZK link', () => {
    const list: HREmployee[] = [
      makeEmployee({ id: '1', name: 'أحمد سالم', badgeNumber: '101', deptName: 'الورشة', jobTitle: 'فني', salaryType: 'monthly', isZkLinked: true }),
      makeEmployee({ id: '2', name: 'خالد عمر', badgeNumber: '202', deptName: 'الإدارة', jobTitle: 'محاسب', salaryType: 'monthly', isZkLinked: false, phone: '0925550001' }),
      makeEmployee({ id: '3', name: 'علي محمود', badgeNumber: '303', deptName: 'الورشة', jobTitle: 'عامل', salaryType: 'daily', isZkLinked: false }),
    ];

    // Match by dept + salaryType
    expect(
      filterEmployees(list, {
        searchQuery: '',
        selectedDept: 'الورشة',
        selectedSalaryType: 'daily',
        selectedZkLink: 'manual',
      }).map(e => e.id),
    ).toEqual(['3']);

    // Match by badge number
    expect(
      filterEmployees(list, {
        searchQuery: '101',
        selectedDept: 'all',
        selectedSalaryType: 'all',
        selectedZkLink: 'zk',
      }).map(e => e.id),
    ).toEqual(['1']);

    // Match by phone / jobTitle
    expect(
      filterEmployees(list, {
        searchQuery: '092555',
        selectedDept: 'all',
        selectedSalaryType: 'all',
        selectedZkLink: 'all',
      }).map(e => e.id),
    ).toEqual(['2']);
  });

  it('handles empty arrays and missing/null/NaN/zero salaries safely without NaN', () => {
    expect(
      filterEmployees([], {
        searchQuery: 'x',
        selectedDept: 'all',
        selectedSalaryType: 'all',
        selectedZkLink: 'all',
      }),
    ).toEqual([]);

    expect(computeEmployeesStats([])).toEqual({
      total: 0,
      zkCount: 0,
      manualCount: 0,
      monthlyCount: 0,
      dailyCount: 0,
      totalSalaries: 0,
    });

    const partialEmployees: HREmployee[] = [
      makeEmployee({ id: 'a', basicSalary: 0, deptName: undefined, badgeNumber: undefined, jobTitle: undefined }),
      makeEmployee({ id: 'b', basicSalary: Number.NaN, isZkLinked: false, salaryType: 'monthly' }),
      makeEmployee({ id: 'c', salaryType: 'daily', dailyRate: 80, isZkLinked: false }),
    ];

    const stats = computeEmployeesStats(partialEmployees);
    expect(stats.total).toBe(3);
    expect(stats.zkCount).toBe(1);
    expect(stats.manualCount).toBe(2);
    expect(stats.monthlyCount).toBe(2);
    expect(stats.dailyCount).toBe(1);
    expect(stats.totalSalaries).toBe(0);
    expect(Number.isNaN(stats.totalSalaries)).toBe(false);
    expect(extractEmployeeDepartments(partialEmployees)).toEqual(['الورشة']);
  });

  it('validates employee form fields and duplicate badges cleanly', () => {
    const existing = [
      makeEmployee({ id: 'e1', badgeNumber: '10', isZkLinked: true }),
      makeEmployee({ id: 'e2', badgeNumber: 'M-5', isZkLinked: false }),
    ];

    expect(validateEmployeeForm(makeEmployee({ id: 'e3', name: '   ' }), existing).valid).toBe(false);
    expect(validateEmployeeForm(makeEmployee({ id: 'e3', badgeNumber: '', isZkLinked: true }), existing).valid).toBe(false);
    expect(validateEmployeeForm(makeEmployee({ id: 'e3', badgeNumber: '10', isZkLinked: true }), existing).valid).toBe(false);
    expect(validateEmployeeForm(makeEmployee({ id: 'e3', badgeNumber: '', isZkLinked: false }), existing)).toEqual({
      valid: true,
      trimmedBadge: '',
      isZk: false,
    });
    expect(validateEmployeeForm(makeEmployee({ id: 'e3', badgeNumber: 'M-5', isZkLinked: false }), existing).valid).toBe(false);
  });

  it('extracts dual morning and evening shift IDs cleanly', () => {
    const shifts: HRShift[] = [
      { id: 's1', name: 'الصباحية', startTime: '09:00', endTime: '13:00', lateGraceMinutes: 0, earlyGraceMinutes: 0, workHours: 4 },
      { id: 's2', name: 'المسائية', startTime: '14:00', endTime: '18:00', lateGraceMinutes: 0, earlyGraceMinutes: 0, workHours: 4 },
    ];
    expect(findDualShiftIds(shifts)).toEqual(['s1', 's2']);
    expect(findDualShiftIds([])).toEqual([]);
  });
});
