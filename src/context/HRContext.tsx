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
import type { CalculateSettlementRequest, ServerSettlementResult } from '../api/servicesApi';

export type { HRSettings, HRSyncStats } from '../types';

const DEFAULT_HR_SETTINGS: HRSettings = {
  zkConnectionMode: 'direct',
  zkDeviceIp: '192.168.16.200',
  zkDevicePort: 4370,
  zktecoDbPath: 'K:\\shams\\55\\ZKTeco\\att2000.mdb',
  defaultShiftId: '5',
  generalOvertimeMode: 'percent',
  generalOvertimePercent: 125,
  generalOvertimeFixedRate: 15,
  overtimeThresholdScope: 'per_period',
  minOvertimeMinutes: 30,
  maxDailyOvertimeHours: 4,
  maxMonthlyOvertimeHours: 60,
  missingPunchPenaltyEnabled: true,
  missingPunchPenaltyHours: 3,
  missingPunchApplyMode: 'per_punch',
  missingPunchIncludeBreakPunches: false,
  workDaysPerMonth: 26,
  standardHoursPerDay: 8,
  autoSyncEnabled: true,
  weekendDays: ['Friday'],
};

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

/** Accurately determines whether an attendance log belongs to a given employee (PIN vs DB ID). */
export function isLogMatchingEmployee(log: HRAttendanceLog | undefined | null, emp: HREmployee | undefined | null): boolean {
  if (!log || !emp) return false;
  const isManual = log.source === 'manual' || (typeof log.id === 'string' && log.id.startsWith('MANUAL_'));
  if (isManual) {
    return String(log.userId) === String(emp.id);
  }
  if (emp.isZkLinked === false || !emp.badgeNumber || String(emp.badgeNumber).trim() === '') {
    return false;
  }
  const logBadge = String(log.badgeNumber || log.userId || '').trim();
  return logBadge === String(emp.badgeNumber).trim();
}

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
      if (!isAuthenticated()) return;
      statsPromiseRef.current = zkGetStats()
        .then(res => {
          if (res.success && res.data) {
            if (res.data.directSyncSupported === false) {
              agentModeUnsupportedRef.current = true;
            }
            setSyncStats(res.data.stats || { lastSyncAt: res.data.lastSync });
          }
        })
        .catch(() => undefined);
    };

    loadStats();
    window.addEventListener('shams-auth-changed', loadStats);
    return () => window.removeEventListener('shams-auth-changed', loadStats);
  }, []);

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
          ip: hrSettings.zkDeviceIp || '192.168.16.200',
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

  const defaultShift = useMemo<HRShift>(() => {
    return (
      shifts.find(s => s.isDefault || s.id === hrSettings.defaultShiftId || s.id === '5') || {
        id: 'default',
        name: 'دوام كامل',
        startTime: '08:00',
        endTime: '17:00',
        lateGraceMinutes: 10,
        earlyGraceMinutes: 10,
        workHours: 8,
        color: '#2563eb',
      }
    );
  }, [shifts, hrSettings.defaultShiftId]);

  const getEmployeeShifts = useCallback(
    (emp: HREmployee): HRShift[] => {
      const ids: string[] =
        Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0 ? emp.shiftIds : emp.shiftId ? [emp.shiftId] : [];
      if (ids.length === 0) return [defaultShift];
      const found = ids.map(id => shifts.find(s => s.id === id)).filter((s): s is HRShift => !!s);
      if (found.length === 0) return [defaultShift];
      return [...found].sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
    },
    [shifts, defaultShift]
  );

  const getEmployeeShift = useCallback(
    (emp: HREmployee): HRShift => {
      const empShifts = getEmployeeShifts(emp);
      if (empShifts.length === 1) return empShifts[0];
      const parseM = (t: string) => {
        const [h, m] = (t || '00:00').split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
      };
      const totalWorkHours = empShifts.reduce((sum, s) => {
        const span = Math.max(0, (parseM(s.endTime) - parseM(s.startTime)) / 60);
        const wh = s.workHours && s.workHours <= span ? Number(s.workHours) : span;
        return sum + wh;
      }, 0);
      return {
        id: empShifts.map(s => s.id).join('+'),
        name: empShifts.map(s => s.name).join(' + '),
        startTime: empShifts[0].startTime,
        endTime: empShifts[empShifts.length - 1].endTime,
        lateGraceMinutes: empShifts[0].lateGraceMinutes ?? 10,
        earlyGraceMinutes: empShifts[empShifts.length - 1].earlyGraceMinutes ?? 10,
        workHours: totalWorkHours,
        color: empShifts[0].color || '#2563eb',
        isSplitShift: true,
        splitBreakStart: empShifts[0].endTime,
        splitBreakEnd: empShifts[1]?.startTime,
      };
    },
    [getEmployeeShifts]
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
