import { useState, useMemo } from 'react';
import { isLogMatchingEmployee } from '../../../../context/HRContext';
import type {
  HREmployee,
  HRAttendanceLog,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { ActiveSubTab, EmployeeMonthlySummary } from '../types';

export interface UseMonthlyReportDataProps {
  employees: HREmployee[];
  attendanceLogs: HRAttendanceLog[];
  analyzeMonthAttendance: (month: string, employee: HREmployee) => HRMonthAttendanceAnalysis;
}

export function useMonthlyReportData({
  employees,
  attendanceLogs,
  analyzeMonthAttendance,
}: UseMonthlyReportDataProps) {
  const currentYearMonth = useMemo(() => new Date().toISOString().slice(0, 7), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);
  const [activeSubTab, setActiveSubTab] = useState<ActiveSubTab>('matrix');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected employee for timecard
  const selectedEmployee = useMemo(() => {
    return employees.find((e) => e.id === selectedEmpId) || employees[0];
  }, [employees, selectedEmpId]);

  // Monthly summary for all active employees (only computed when viewing the matrix tab)
  const allEmployeesMonthly = useMemo((): EmployeeMonthlySummary[] => {
    if (activeSubTab !== 'matrix') return [];
    return employees
      .filter((e) => e.isActive !== false)
      .map((emp) => {
        const stats = analyzeMonthAttendance(selectedMonth, emp);
        return {
          employee: emp,
          stats,
        };
      });
  }, [employees, selectedMonth, analyzeMonthAttendance, attendanceLogs, activeSubTab]);

  // Filtered rows for general matrix
  const filteredMatrix = useMemo((): EmployeeMonthlySummary[] => {
    if (activeSubTab !== 'matrix') return [];
    return allEmployeesMonthly.filter((item) => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.employee.name.toLowerCase().includes(q) ||
        String(item.employee.badgeNumber || '').includes(searchQuery) ||
        (item.employee.deptName && item.employee.deptName.toLowerCase().includes(q))
      );
    });
  }, [allEmployeesMonthly, searchQuery, activeSubTab]);

  // Fast Set of dates that have manual modifications for the selected employee
  const manualModifiedDatesSet = useMemo(() => {
    if (!selectedEmployee) return new Set<string>();
    const set = new Set<string>();
    const len = attendanceLogs.length;

    for (let i = 0; i < len; i++) {
      const l = attendanceLogs[i];
      const isMatch = isLogMatchingEmployee(l, selectedEmployee);
      if (
        isMatch &&
        (l.source === 'manual' || l.checkType === 'ABSENT' || (l.notes && l.notes.includes('يدو')))
      ) {
        if (l.checkTime) {
          set.add(l.checkTime.slice(0, 10));
        }
      }
    }
    return set;
  }, [selectedEmployee, attendanceLogs]);

  // Timecard data for the selected employee
  const employeeTimecardData = useMemo(() => {
    if (!selectedEmployee) return null;
    return analyzeMonthAttendance(selectedMonth, selectedEmployee);
  }, [selectedEmployee, selectedMonth, analyzeMonthAttendance, attendanceLogs]);

  return {
    selectedMonth,
    setSelectedMonth,
    activeSubTab,
    setActiveSubTab,
    selectedEmpId,
    setSelectedEmpId,
    searchQuery,
    setSearchQuery,
    selectedEmployee,
    allEmployeesMonthly,
    filteredMatrix,
    manualModifiedDatesSet,
    employeeTimecardData,
  };
}
