import React, { createContext, useContext, useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useDatabaseCollection } from '../hooks/useDatabaseCollection';
import { useDatabaseObject } from '../hooks/useDatabaseObject';
import { useHRCalculations } from '../hooks/useHRCalculations';
import { useHRMutators } from '../hooks/useHRMutators';
import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRTransaction,
  HRLeave,
  HRPayrollRecord,
  HRPayrollItem,
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
  HRSettings,
  HREndOfServiceSettlement,
  HROvertimeRecord,
  HRDetectedOvertimePeriod,
  HRSyncStats,
} from '../types';
import { zkSyncAttendance, zkGetStats, isAuthenticated, type ApiResult } from '../api/client';
import { useSubscription } from './SubscriptionContext';
import type { CalculateSettlementRequest, ServerSettlementResult } from '../api/servicesApi';
import {
  DEFAULT_HR_SETTINGS,
  getCombinedEmployeeShift,
  getEmployeeShiftsList,
  isLogMatchingEmployee,
  resolveDefaultShift,
} from './hrShiftHelpers';

export { isLogMatchingEmployee };
export type { HRSettings, HRSyncStats } from '../types';

interface HRContextType {
  employees: HREmployee[];
  setEmployees: (val: HREmployee[] | ((prev: HREmployee[]) => HREmployee[])) => Promise<ApiResult>;
  shifts: HRShift[];
  setShifts: (val: HRShift[] | ((prev: HRShift[]) => HRShift[])) => Promise<ApiResult>;
  attendanceLogs: HRAttendanceLog[];
  setAttendanceLogs: (val: HRAttendanceLog[] | ((prev: HRAttendanceLog[]) => HRAttendanceLog[])) => Promise<ApiResult>;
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
  hrSettings: HRSettings;
  setHrSettings: (val: HRSettings | ((prev: HRSettings) => HRSettings)) => Promise<ApiResult>;
  isSyncing: boolean;
  syncStats: HRSyncStats | null;
  triggerSync: (options?: {
    fullSync?: boolean;
    matchActiveOnly?: boolean;
    purgeMissing?: boolean;
    logsOnly?: boolean;
    syncEmployees?: boolean;
    silentOnAgentRequired?: boolean;
  }) => Promise<{
    success: boolean;
    error?: string;
    code?: string;
    silent?: boolean;
    inProgress?: boolean;
    insertedLogsCount?: number;
    [key: string]: unknown;
  }>;

  // Shift UI helpers & Server-Backed Calculation Endpoints (Single Source of Truth)
  getEmployeeShift: (emp: HREmployee) => HRShift;
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  hrRevision: number;
  invalidateHRCache: () => void;
  fetchDayAttendanceBatch: (dateStr: string, signal?: AbortSignal) => Promise<HRDayAttendanceAnalysis[]>;
  fetchDayAttendanceForEmployee: (dateStr: string, employeeId: string, signal?: AbortSignal) => Promise<HRDayAttendanceAnalysis | null>;
  fetchMonthAttendanceBatch: (yearMonth: string, periodStart?: string, periodEnd?: string, signal?: AbortSignal) => Promise<Record<string, HRMonthAttendanceAnalysis>>;
  fetchMonthAttendanceForEmployee: (yearMonth: string, employeeId: string, periodStart?: string, periodEnd?: string, signal?: AbortSignal) => Promise<HRMonthAttendanceAnalysis | null>;
  fetchPayrollForMonth: (yearMonth: string, periodStart?: string, periodEnd?: string, signal?: AbortSignal) => Promise<HRPayrollItem[]>;
  fetchDayOvertimePeriods: (dateStr: string, signal?: AbortSignal) => Promise<HRDetectedOvertimePeriod[]>;
  fetchSettlementCalculation: (params: CalculateSettlementRequest, signal?: AbortSignal) => Promise<ServerSettlementResult | null>;

  // Mutators
  saveEmployee: (emp: HREmployee) => Promise<boolean>;
  deleteEmployee: (id: string) => Promise<boolean>;
  deleteEmployeesBulk: (ids: string[]) => Promise<boolean>;
  saveShift: (shift: HRShift) => Promise<boolean>;
  deleteShift: (id: string) => Promise<boolean>;
  saveTransaction: (trans: HRTransaction) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<boolean>;
  saveLeave: (leave: HRLeave) => Promise<boolean>;
  deleteLeave: (id: string) => Promise<boolean>;
  finalizePayroll: (record: HRPayrollRecord) => Promise<boolean>;
  deletePayrollRecord: (idOrMonth: string) => Promise<boolean>;
  createSettlement: (settlement: HREndOfServiceSettlement) => Promise<boolean>;
  deleteSettlement: (id: string) => Promise<boolean>;
  saveOvertimeRecord: (record: HROvertimeRecord) => Promise<boolean>;
  saveOvertimeRecordsBulk: (records: HROvertimeRecord[]) => Promise<boolean>;
  deleteOvertimeRecord: (id: string) => Promise<boolean>;
}

const HRContext = createContext<HRContextType | undefined>(undefined);

export const HRProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [employees, setEmployees] = useDatabaseCollection<HREmployee>('hr_employees', []);
  const [shifts, setShifts] = useDatabaseCollection<HRShift>('hr_shifts', []);
  const [attendanceLogs, setAttendanceLogs] = useDatabaseCollection<HRAttendanceLog>('hr_attendance_logs', []);
  const [transactions, setTransactions] = useDatabaseCollection<HRTransaction>('hr_transactions', []);
  const [leaves, setLeaves] = useDatabaseCollection<HRLeave>('hr_leaves', []);
  const [payrollRecords, setPayrollRecords] = useDatabaseCollection<HRPayrollRecord>('hr_payroll_records', []);
  const [settlements, setSettlements] = useDatabaseCollection<HREndOfServiceSettlement>('hr_settlements', []);
  const [overtimeRecords, setOvertimeRecords] = useDatabaseCollection<HROvertimeRecord>('hr_overtime_records', []);
  const [hrSettings, setHrSettings] = useDatabaseObject<HRSettings>('shams_hr_settings', DEFAULT_HR_SETTINGS);

  const { isLoading: subLoading, hasFeature } = useSubscription();
  const zktecoAllowed = !subLoading && hasFeature('zkteco');

  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);
  const agentModeUnsupportedRef = useRef(false);
  const statsPromiseRef = useRef<Promise<void> | null>(null);
  const [syncStats, setSyncStats] = useState<HRSyncStats | null>(null);

  const calculations = useHRCalculations();

  const mutators = useHRMutators({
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
  });

  useEffect(() => {
    const loadStats = () => {
      if (!isAuthenticated() || !zktecoAllowed) {
        setSyncStats(null);
        return;
      }
      statsPromiseRef.current = zkGetStats()
        .then(res => {
          if (res.success && res.data) {
            if (res.data.directSyncSupported === false) {
              agentModeUnsupportedRef.current = true;
            }
            // On the website the only truth is when the agent last sent punches, not an old desktop sync.
            setSyncStats(
              res.data.directSyncSupported === false
                ? { lastSyncAt: res.data.lastSync, connectionMode: 'agent', agentConnected: Boolean(res.data.connectedAgentsCount) }
                : res.data.stats || { lastSyncAt: res.data.lastSync }
            );
          }
        })
        .catch(() => undefined);
    };

    loadStats();
    window.addEventListener('shams-auth-changed', loadStats);
    return () => window.removeEventListener('shams-auth-changed', loadStats);
  }, [zktecoAllowed]);

  const triggerSync = async (
    options: {
      fullSync?: boolean;
      matchActiveOnly?: boolean;
      purgeMissing?: boolean;
      logsOnly?: boolean;
      syncEmployees?: boolean;
      silentOnAgentRequired?: boolean;
    } = {}
  ) => {
    if (!zktecoAllowed) {
      return {
        success: false,
        code: 'FEATURE_NOT_IN_PLAN',
        error: 'ميزة مزامنة البصمة غير متاحة في باقتك الحالية.',
      };
    }
    if (options.silentOnAgentRequired) {
      if (statsPromiseRef.current) {
        await statsPromiseRef.current.catch(() => undefined);
      }
      if (agentModeUnsupportedRef.current) {
        return {
          success: false,
          code: 'AGENT_REQUIRED',
          silent: true,
          error: 'السحب المباشر غير مفعّل في وضع الخادم المستقل.',
        };
      }
    }

    if (isSyncingRef.current) {
      return { success: false, inProgress: true, error: 'عملية سحب البصمات جارية بالفعل...' };
    }
    isSyncingRef.current = true;
    setIsSyncing(true);
    try {
      const mode = hrSettings.zkConnectionMode || 'direct';
      const isEmployeesSync = Boolean(options.syncEmployees || options.matchActiveOnly || options.purgeMissing);
      const logsOnly = options.logsOnly ?? !isEmployeesSync;

      const res = await zkSyncAttendance({
        mode,
        ip: hrSettings.zkDeviceIp || DEFAULT_HR_SETTINGS.zkDeviceIp,
        port: hrSettings.zkDevicePort || DEFAULT_HR_SETTINGS.zkDevicePort,
        path: hrSettings.zktecoDbPath || DEFAULT_HR_SETTINGS.zktecoDbPath,
        fullSync: options.fullSync,
        matchActiveOnly: options.matchActiveOnly,
        purgeMissing: options.purgeMissing,
        logsOnly,
        syncEmployees: isEmployeesSync,
      });

      if (res.success) {
        setSyncStats({
          lastSyncAt: new Date().toISOString(),
          insertedLogsCount: res.insertedLogsCount,
          usersCount: res.totalUsers || res.activeUsersCount,
          path: hrSettings.zktecoDbPath,
          connectionMode: res.connectionMode || mode,
          ip: hrSettings.zkDeviceIp,
          serialNumber: res.device?.serialNumber,
          lastError: undefined,
        });

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'hr_attendance_logs' }));
          if ((res.upsertedUsersCount ?? 0) > 0 || (res.purgedUsersCount ?? 0) > 0 || (res.deactivatedUsersCount ?? 0) > 0 || isEmployeesSync) {
            window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'hr_employees' }));
            window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'hr_shifts' }));
          }
        }
        calculations.invalidateHRCache();
      } else if (res.status === 501 || res.code === 'AGENT_REQUIRED') {
        agentModeUnsupportedRef.current = true;
        if (options.silentOnAgentRequired) {
          return { ...res, code: 'AGENT_REQUIRED', silent: true };
        }
      } else {
        setSyncStats(prev => ({
          ...(prev || {}),
          lastError: res.error,
          lastErrorAt: new Date().toISOString(),
        }));
      }
      return res;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setSyncStats(prev => ({
        ...(prev || {}),
        lastError: msg,
        lastErrorAt: new Date().toISOString(),
      }));
      return { success: false, error: msg };
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  };

  const defaultShift = useMemo<HRShift>(
    () => resolveDefaultShift(shifts, hrSettings.defaultShiftId),
    [shifts, hrSettings.defaultShiftId]
  );

  const getEmployeeShifts = useCallback(
    (emp: HREmployee): HRShift[] => getEmployeeShiftsList(emp, shifts, defaultShift),
    [shifts, defaultShift]
  );

  const getEmployeeShift = useCallback(
    (emp: HREmployee): HRShift => getCombinedEmployeeShift(emp, shifts, defaultShift),
    [shifts, defaultShift]
  );

  return (
    <HRContext.Provider
      value={{
        employees, setEmployees,
        shifts, setShifts,
        attendanceLogs, setAttendanceLogs,
        transactions, setTransactions,
        leaves, setLeaves,
        payrollRecords, setPayrollRecords,
        settlements, setSettlements,
        overtimeRecords, setOvertimeRecords,
        hrSettings, setHrSettings,
        isSyncing, syncStats, triggerSync,
        getEmployeeShift, getEmployeeShifts,
        ...calculations, ...mutators,
      }}
    >
      {children}
    </HRContext.Provider>
  );
};

export const useHR = () => {
  const context = useContext(HRContext);
  if (!context) {
    throw new Error('useHR must be used within an HRProvider');
  }
  return context;
};
