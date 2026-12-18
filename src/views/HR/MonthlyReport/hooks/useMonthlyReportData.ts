import { useState, useMemo, useEffect } from 'react';
import { isLogMatchingEmployee } from '../../../../context/HRContext';
import type {
  HREmployee,
  HRAttendanceLog,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { ActiveSubTab, EmployeeMonthlySummary } from '../types';
import { localYearMonth } from '../../../../utils/localDate';

export interface UseMonthlyReportDataProps {
  employees: HREmployee[];
  attendanceLogs: HRAttendanceLog[];
  hrRevision: number;
  fetchMonthAttendanceBatch: (
    yearMonth: string,
    periodStart?: string,
    periodEnd?: string,
    signal?: AbortSignal
  ) => Promise<Record<string, HRMonthAttendanceAnalysis>>;
  fetchMonthAttendanceForEmployee: (
    yearMonth: string,
    employeeId: string,
    periodStart?: string,
    periodEnd?: string,
    signal?: AbortSignal
  ) => Promise<HRMonthAttendanceAnalysis | null>;
}

export function useMonthlyReportData({
  employees,
  attendanceLogs,
  hrRevision,
  fetchMonthAttendanceBatch,
  fetchMonthAttendanceForEmployee,
}: UseMonthlyReportDataProps) {
  const currentYearMonth = useMemo(() => localYearMonth(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);
  const [activeSubTab, setActiveSubTab] = useState<ActiveSubTab>('matrix');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');

  const [batchMap, setBatchMap] = useState<Record<string, HRMonthAttendanceAnalysis>>({});
  const [isLoadingMatrix, setIsLoadingMatrix] = useState<boolean>(false);

  const [employeeTimecardData, setEmployeeTimecardData] = useState<HRMonthAttendanceAnalysis | null>(null);
  const [isLoadingTimecard, setIsLoadingTimecard] = useState<boolean>(false);

  const selectedEmployee = useMemo(() => {
    return employees.find((e) => e.id === selectedEmpId) || employees[0];
  }, [employees, selectedEmpId]);

  useEffect(() => {
    if (activeSubTab !== 'matrix') return;
    const controller = new AbortController();
    setIsLoadingMatrix(true);

    fetchMonthAttendanceBatch(selectedMonth, undefined, undefined, controller.signal)
      .then((mapResult) => {
        if (!controller.signal.aborted && mapResult) {
          setBatchMap(mapResult);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingMatrix(false);
        }
      });

    return () => controller.abort();
  }, [selectedMonth, activeSubTab, hrRevision, fetchMonthAttendanceBatch]);

  useEffect(() => {
    if (!selectedEmployee) {
      setEmployeeTimecardData(null);
      return;
    }
    const controller = new AbortController();
    setIsLoadingTimecard(true);

    fetchMonthAttendanceForEmployee(
      selectedMonth,
      selectedEmployee.id,
      undefined,
      undefined,
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setEmployeeTimecardData(res);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingTimecard(false);
        }
      });

    return () => controller.abort();
  }, [selectedEmployee, selectedMonth, hrRevision, fetchMonthAttendanceForEmployee]);

  const allEmployeesMonthly = useMemo((): EmployeeMonthlySummary[] => {
    if (activeSubTab !== 'matrix') return [];
    return employees
      .filter((e) => e.isActive !== false && batchMap[e.id])
      .map((emp) => ({
        employee: emp,
        stats: batchMap[emp.id],
      }));
  }, [employees, batchMap, activeSubTab]);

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
    isLoadingMatrix,
    isLoadingTimecard,
  };
}
