import { useCallback } from 'react';
import type { ApiResult } from '../api/client';
import type {
  HREmployee,
  HRShift,
  HRTransaction,
  HRLeave,
  HRPayrollRecord,
  HREndOfServiceSettlement,
  HROvertimeRecord,
} from '../types';

export interface UseHRMutatorsProps {
  employees: HREmployee[];
  setEmployees: (val: HREmployee[] | ((prev: HREmployee[]) => HREmployee[])) => Promise<ApiResult>;
  shifts: HRShift[];
  setShifts: (val: HRShift[] | ((prev: HRShift[]) => HRShift[])) => Promise<ApiResult>;
  transactions: HRTransaction[];
  setTransactions: (val: HRTransaction[] | ((prev: HRTransaction[]) => HRTransaction[])) => Promise<ApiResult>;
  leaves: HRLeave[];
  setLeaves: (val: HRLeave[] | ((prev: HRLeave[]) => HRLeave[])) => Promise<ApiResult>;
  payrollRecords: HRPayrollRecord[];
  setPayrollRecords: (val: HRPayrollRecord[] | ((prev: HRPayrollRecord[]) => HRPayrollRecord[])) => Promise<ApiResult>;
  settlements: HREndOfServiceSettlement[];
  setSettlements: (val: HREndOfServiceSettlement[] | ((prev: HREndOfServiceSettlement[]) => HREndOfServiceSettlement[])) => Promise<ApiResult>;
  overtimeRecords: HROvertimeRecord[];
  setOvertimeRecords: (val: HROvertimeRecord[] | ((prev: HROvertimeRecord[]) => HROvertimeRecord[])) => Promise<ApiResult>;
}

export function useHRMutators({
  employees,
  setEmployees,
  shifts,
  setShifts,
  transactions,
  setTransactions,
  leaves,
  setLeaves,
  payrollRecords,
  setPayrollRecords,
  settlements,
  setSettlements,
  overtimeRecords,
  setOvertimeRecords,
}: UseHRMutatorsProps) {
  const saveEmployee = useCallback(async (emp: HREmployee) => {
    const shiftIdsArr = Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0 ? emp.shiftIds : (emp.shiftId ? [emp.shiftId] : []);
    const isZk = emp.isZkLinked !== false;
    const defaultAttMode = isZk ? 'biometric' : (emp.salaryType === 'daily' ? 'manual' : 'auto_present');
    const normalizedEmp: HREmployee = {
      ...emp,
      badgeNumber: emp.badgeNumber ? String(emp.badgeNumber).trim() : '',
      isZkLinked: isZk,
      attendanceMode: emp.attendanceMode || defaultAttMode,
      shiftId: shiftIdsArr[0] || emp.shiftId || '',
      shiftIds: shiftIdsArr,
    };
    const existingIdx = employees.findIndex(e => e.id === emp.id);
    if (existingIdx >= 0) {
      await setEmployees(employees.map(e => (e.id === emp.id ? normalizedEmp : e)));
    } else {
      await setEmployees([normalizedEmp, ...employees]);
    }
    return true;
  }, [employees, setEmployees]);

  const deleteEmployee = useCallback(async (id: string) => {
    await setEmployees(employees.filter(e => e.id !== id));
    return true;
  }, [employees, setEmployees]);

  const deleteEmployeesBulk = useCallback(async (ids: string[]) => {
    const idSet = new Set(ids);
    await setEmployees(employees.filter(e => !idSet.has(e.id)));
    return true;
  }, [employees, setEmployees]);

  const saveShift = useCallback(async (shift: HRShift) => {
    const existingIdx = shifts.findIndex(s => s.id === shift.id);
    if (existingIdx >= 0) {
      await setShifts(shifts.map(s => (s.id === shift.id ? shift : s)));
    } else {
      await setShifts([...shifts, shift]);
    }
    return true;
  }, [shifts, setShifts]);

  const deleteShift = useCallback(async (id: string) => {
    await setShifts(shifts.filter(s => s.id !== id));
    return true;
  }, [shifts, setShifts]);

  const saveTransaction = useCallback(async (trans: HRTransaction) => {
    const existingIdx = transactions.findIndex(t => t.id === trans.id);
    if (existingIdx >= 0) {
      await setTransactions(transactions.map(t => (t.id === trans.id ? trans : t)));
    } else {
      await setTransactions([trans, ...transactions]);
    }
    return true;
  }, [transactions, setTransactions]);

  const deleteTransaction = useCallback(async (id: string) => {
    await setTransactions(transactions.filter(t => t.id !== id));
    return true;
  }, [transactions, setTransactions]);

  const saveLeave = useCallback(async (leave: HRLeave) => {
    const existingIdx = leaves.findIndex(l => l.id === leave.id);
    if (existingIdx >= 0) {
      await setLeaves(leaves.map(l => (l.id === leave.id ? leave : l)));
    } else {
      await setLeaves([leave, ...leaves]);
    }
    return true;
  }, [leaves, setLeaves]);

  const deleteLeave = useCallback(async (id: string) => {
    await setLeaves(leaves.filter(l => l.id !== id));
    return true;
  }, [leaves, setLeaves]);

  const finalizePayroll = useCallback(async (record: HRPayrollRecord) => {
    const existingIdx = payrollRecords.findIndex(p => p.id === record.id || p.month === record.month);
    if (existingIdx >= 0) {
      await setPayrollRecords(payrollRecords.map(p => (p.id === record.id || p.month === record.month ? record : p)));
    } else {
      await setPayrollRecords([record, ...payrollRecords]);
    }

    const updatedTrans = transactions.map(t => {
      const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
      if (transMonth === record.month && t.status !== 'cancelled') {
        return { ...t, status: 'settled' as const };
      }
      return t;
    });
    await setTransactions(updatedTrans);

    return true;
  }, [payrollRecords, setPayrollRecords, transactions, setTransactions]);

  const deletePayrollRecord = useCallback(async (idOrMonth: string) => {
    const record = payrollRecords.find(p => p.id === idOrMonth || p.month === idOrMonth);
    const targetMonth = record?.month || idOrMonth;

    await setPayrollRecords(payrollRecords.filter(p => p.id !== idOrMonth && p.month !== idOrMonth));

    const updatedTrans = transactions.map(t => {
      const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
      if (transMonth === targetMonth && t.status === 'settled') {
        return { ...t, status: 'pending' as const };
      }
      return t;
    });
    await setTransactions(updatedTrans);

    return true;
  }, [payrollRecords, setPayrollRecords, transactions, setTransactions]);

  const createSettlement = useCallback(async (settlement: HREndOfServiceSettlement) => {
    const existingIdx = settlements.findIndex(s => s.id === settlement.id);
    if (existingIdx >= 0) {
      await setSettlements(settlements.map(s => (s.id === settlement.id ? settlement : s)));
    } else {
      await setSettlements([settlement, ...settlements]);
    }

    const emp = employees.find(e => String(e.id) === String(settlement.employeeId));
    if (emp) {
      const updatedEmp: HREmployee = {
        ...emp,
        isActive: false,
        terminationDate: settlement.settlementDate,
        terminationReason: settlement.reason,
      };
      await saveEmployee(updatedEmp);
    }

    const updatedTrans = transactions.map(t => {
      if (String(t.employeeId) === String(settlement.employeeId)) {
        const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
        if (transMonth === settlement.month && t.status !== 'cancelled') {
          return { ...t, status: 'settled' as const };
        }
      }
      return t;
    });
    await setTransactions(updatedTrans);

    return true;
  }, [settlements, setSettlements, employees, saveEmployee, transactions, setTransactions]);

  const deleteSettlement = useCallback(async (id: string) => {
    const target = settlements.find(s => s.id === id);
    if (!target) return false;

    await setSettlements(settlements.filter(s => s.id !== id));

    const emp = employees.find(e => String(e.id) === String(target.employeeId));
    if (emp && emp.terminationDate === target.settlementDate) {
      const updatedEmp: HREmployee = {
        ...emp,
        isActive: true,
        terminationDate: undefined,
        terminationReason: undefined,
      };
      await saveEmployee(updatedEmp);
    }

    const updatedTrans = transactions.map(t => {
      if (String(t.employeeId) === String(target.employeeId)) {
        const transMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
        if (transMonth === target.month && t.status === 'settled') {
          return { ...t, status: 'pending' as const };
        }
      }
      return t;
    });
    await setTransactions(updatedTrans);

    return true;
  }, [settlements, setSettlements, employees, saveEmployee, transactions, setTransactions]);

  const saveOvertimeRecord = useCallback(async (record: HROvertimeRecord) => {
    const existingIdx = overtimeRecords.findIndex(r => r.id === record.id);
    if (existingIdx >= 0) {
      await setOvertimeRecords(overtimeRecords.map(r => (r.id === record.id ? record : r)));
    } else {
      await setOvertimeRecords([record, ...overtimeRecords]);
    }
    return true;
  }, [overtimeRecords, setOvertimeRecords]);

  const saveOvertimeRecordsBulk = useCallback(async (records: HROvertimeRecord[]) => {
    const map = new Map(overtimeRecords.map(r => [r.id, r]));
    for (const rec of records) {
      map.set(rec.id, rec);
    }
    await setOvertimeRecords(Array.from(map.values()));
    return true;
  }, [overtimeRecords, setOvertimeRecords]);

  const deleteOvertimeRecord = useCallback(async (id: string) => {
    await setOvertimeRecords(overtimeRecords.filter(r => r.id !== id));
    return true;
  }, [overtimeRecords, setOvertimeRecords]);

  return {
    saveEmployee,
    deleteEmployee,
    deleteEmployeesBulk,
    saveShift,
    deleteShift,
    saveTransaction,
    deleteTransaction,
    saveLeave,
    deleteLeave,
    finalizePayroll,
    deletePayrollRecord,
    createSettlement,
    deleteSettlement,
    saveOvertimeRecord,
    saveOvertimeRecordsBulk,
    deleteOvertimeRecord,
  };
}
