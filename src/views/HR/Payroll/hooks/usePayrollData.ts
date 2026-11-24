import { useState, useMemo } from 'react';
import type {
  HRPayrollRecord,
  HRPayrollItem,
  HRTransaction,
} from '../../../../types';
import {
  generateAvailableMonths,
  calculatePayrollTotals,
} from '../utils/payrollCalculations';
import type { PayrollTotals } from '../types';

export interface UsePayrollDataProps {
  payrollRecords: HRPayrollRecord[];
  transactions: HRTransaction[];
  calculatePayrollForMonth: (
    yearMonthStr: string,
    customStartDate?: string,
    customEndDate?: string
  ) => HRPayrollItem[];
}

export function usePayrollData({
  payrollRecords,
  transactions,
  calculatePayrollForMonth,
}: UsePayrollDataProps) {
  const currentYearMonth = useMemo(() => new Date().toISOString().slice(0, 7), []);

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [isLiveMode, setIsLiveMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableMonths = useMemo(() => {
    return generateAvailableMonths(currentYearMonth, payrollRecords, transactions);
  }, [currentYearMonth, payrollRecords, transactions]);

  const handleSelectMonth = (monthStr: string) => {
    setSelectedMonth(monthStr);
    setIsLiveMode(false);
    if (!monthStr) {
      setStartDate('');
      setEndDate('');
      return;
    }

    const [y, m] = monthStr.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');

    const existing = payrollRecords.find((r) => r.month === monthStr);
    if (existing?.startDate && existing?.endDate) {
      setStartDate(existing.startDate);
      setEndDate(existing.endDate);
    } else {
      setStartDate(`${y}-${pad(m)}-01`);
      setEndDate(`${y}-${pad(m)}-${pad(lastDay)}`);
    }
  };

  const applyPresetFullMonth = () => {
    if (!selectedMonth) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    setStartDate(`${y}-${pad(m)}-01`);
    setEndDate(`${y}-${pad(m)}-${pad(lastDay)}`);
    setIsLiveMode(true);
  };

  const applyPresetCycle25 = () => {
    if (!selectedMonth) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const pad = (n: number) => String(n).padStart(2, '0');
    setStartDate(`${prevY}-${pad(prevM)}-25`);
    setEndDate(`${y}-${pad(m)}-24`);
    setIsLiveMode(true);
  };

  const applyPresetCycle26 = () => {
    if (!selectedMonth) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevY = m === 1 ? y - 1 : y;
    const prevM = m === 1 ? 12 : m - 1;
    const pad = (n: number) => String(n).padStart(2, '0');
    setStartDate(`${prevY}-${pad(prevM)}-26`);
    setEndDate(`${y}-${pad(m)}-25`);
    setIsLiveMode(true);
  };

  const existingFinalized = useMemo(() => {
    if (!selectedMonth) return null;
    return payrollRecords.find((r) => r.month === selectedMonth) || null;
  }, [payrollRecords, selectedMonth]);

  const livePayrollItems = useMemo(() => {
    if (!selectedMonth) return [];
    if (existingFinalized && existingFinalized.data && !isLiveMode) {
      return existingFinalized.data;
    }
    return calculatePayrollForMonth(
      selectedMonth,
      startDate || undefined,
      endDate || undefined
    );
  }, [selectedMonth, startDate, endDate, existingFinalized, isLiveMode, calculatePayrollForMonth]);

  const filteredItems = useMemo(() => {
    return livePayrollItems.filter((item) => {
      if (!searchQuery) return true;
      return (
        item.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(item.badgeNumber || '').includes(searchQuery) ||
        item.deptName.toLowerCase().includes(searchQuery.toLowerCase())
      );
    });
  }, [livePayrollItems, searchQuery]);

  const totals: PayrollTotals = useMemo(() => {
    return calculatePayrollTotals(livePayrollItems);
  }, [livePayrollItems]);

  const getEmployeeTransactions = (empId: string): HRTransaction[] => {
    if (!selectedMonth) return [];
    return transactions.filter((t) => {
      const matchEmp = String(t.employeeId) === String(empId);
      if (!matchEmp || t.status === 'cancelled') return false;
      const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
      return transMonth === selectedMonth;
    });
  };

  return {
    currentYearMonth,
    selectedMonth,
    startDate,
    endDate,
    isLiveMode,
    searchQuery,
    availableMonths,
    existingFinalized,
    livePayrollItems,
    filteredItems,
    totals,
    setSelectedMonth,
    setStartDate,
    setEndDate,
    setIsLiveMode,
    setSearchQuery,
    handleSelectMonth,
    applyPresetFullMonth,
    applyPresetCycle25,
    applyPresetCycle26,
    getEmployeeTransactions,
  };
}
