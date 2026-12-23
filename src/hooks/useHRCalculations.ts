import { useState, useRef, useCallback, useEffect } from 'react';
import { isAuthenticated } from '../api/client';
import { useSubscription } from '../context/SubscriptionContext';
import {
  apiAnalyzeDayAttendance,
  apiAnalyzeMonthAttendance,
  apiDetectDayOvertimePeriods,
  apiCalculatePeriodPayroll,
  apiCalculateSettlement,
  type CalculateSettlementRequest,
  type ServerSettlementResult,
} from '../api/servicesApi';
import type {
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
  HRPayrollItem,
  HRDetectedOvertimePeriod,
} from '../types';

const HR_COLLECTION_KEYS = new Set([
  'hr_employees',
  'hr_shifts',
  'hr_attendance_logs',
  'hr_transactions',
  'hr_leaves',
  'hr_payroll_records',
  'hr_settlements',
  'hr_overtime_records',
  'shams_hr_settings',
]);

export function useHRCalculations() {
  const { isLoading: subLoading, hasFeature } = useSubscription();
  // Attendance analysis comes with the attendance module; payroll and settlements need full HR.
  const hrAllowed = !subLoading && hasFeature('attendance');
  const payrollAllowed = !subLoading && hasFeature('hr');
  const [hrRevision, setHrRevision] = useState(0);

  const dayBatchCacheRef = useRef<Map<string, HRDayAttendanceAnalysis[]>>(new Map());
  const daySingleCacheRef = useRef<Map<string, HRDayAttendanceAnalysis>>(new Map());
  const monthBatchCacheRef = useRef<Map<string, Record<string, HRMonthAttendanceAnalysis>>>(new Map());
  const monthSingleCacheRef = useRef<Map<string, HRMonthAttendanceAnalysis>>(new Map());
  const payrollCacheRef = useRef<Map<string, HRPayrollItem[]>>(new Map());
  const overtimeCacheRef = useRef<Map<string, HRDetectedOvertimePeriod[]>>(new Map());

  const clearAllCaches = useCallback(() => {
    dayBatchCacheRef.current.clear();
    daySingleCacheRef.current.clear();
    monthBatchCacheRef.current.clear();
    monthSingleCacheRef.current.clear();
    payrollCacheRef.current.clear();
    overtimeCacheRef.current.clear();
  }, []);

  const invalidateHRCache = useCallback(() => {
    clearAllCaches();
    setHrRevision(prev => prev + 1);
  }, [clearAllCaches]);

  useEffect(() => {
    invalidateHRCache();
  }, [hrAllowed, payrollAllowed, invalidateHRCache]);

  useEffect(() => {
    const handleTableEvent = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail && HR_COLLECTION_KEYS.has(detail)) {
        invalidateHRCache();
      }
    };

    const handleAuthChange = () => {
      invalidateHRCache();
    };

    window.addEventListener('shams-db-committed', handleTableEvent);
    window.addEventListener('shams-db-change', handleTableEvent);
    window.addEventListener('shams-auth-changed', handleAuthChange);

    return () => {
      window.removeEventListener('shams-db-committed', handleTableEvent);
      window.removeEventListener('shams-db-change', handleTableEvent);
      window.removeEventListener('shams-auth-changed', handleAuthChange);
    };
  }, [invalidateHRCache]);

  const fetchDayAttendanceBatch = useCallback(
    async (dateStr: string, signal?: AbortSignal): Promise<HRDayAttendanceAnalysis[]> => {
      if (!dateStr || !isAuthenticated() || !hrAllowed) return [];
      const cached = dayBatchCacheRef.current.get(dateStr);
      if (cached) return cached;

      const res = await apiAnalyzeDayAttendance({ date: dateStr }, signal);
      if (res.success && Array.isArray(res.data)) {
        dayBatchCacheRef.current.set(dateStr, res.data);
        for (const item of res.data) {
          daySingleCacheRef.current.set(`${dateStr}|${item.employee.id}`, item);
        }
        return res.data;
      }
      return [];
    },
    [hrAllowed]
  );

  const fetchDayAttendanceForEmployee = useCallback(
    async (
      dateStr: string,
      employeeId: string,
      signal?: AbortSignal
    ): Promise<HRDayAttendanceAnalysis | null> => {
      if (!dateStr || !employeeId || !isAuthenticated() || !hrAllowed) return null;
      const key = `${dateStr}|${employeeId}`;
      const cachedSingle = daySingleCacheRef.current.get(key);
      if (cachedSingle) return cachedSingle;

      const batch = dayBatchCacheRef.current.get(dateStr);
      if (batch) {
        const hit = batch.find(item => String(item.employee.id) === String(employeeId));
        if (hit) {
          daySingleCacheRef.current.set(key, hit);
          return hit;
        }
      }

      const res = await apiAnalyzeDayAttendance({ date: dateStr, employeeId }, signal);
      if (res.success && res.data && !Array.isArray(res.data)) {
        daySingleCacheRef.current.set(key, res.data);
        return res.data;
      }
      return null;
    },
    [hrAllowed]
  );

  const fetchMonthAttendanceBatch = useCallback(
    async (
      yearMonth: string,
      periodStart?: string,
      periodEnd?: string,
      signal?: AbortSignal
    ): Promise<Record<string, HRMonthAttendanceAnalysis>> => {
      if (!yearMonth || !isAuthenticated() || !hrAllowed) return {};
      const key = `${yearMonth}|${periodStart || ''}|${periodEnd || ''}`;
      const cached = monthBatchCacheRef.current.get(key);
      if (cached) return cached;

      const res = await apiAnalyzeMonthAttendance(
        { yearMonth, periodStart, periodEnd },
        signal
      );
      if (res.success && res.data && typeof res.data === 'object' && !('dailyDetails' in res.data)) {
        const mapData = res.data as Record<string, HRMonthAttendanceAnalysis>;
        monthBatchCacheRef.current.set(key, mapData);
        for (const [empId, analysis] of Object.entries(mapData)) {
          monthSingleCacheRef.current.set(`${key}|${empId}`, analysis);
        }
        return mapData;
      }
      return {};
    },
    [hrAllowed]
  );

  const fetchMonthAttendanceForEmployee = useCallback(
    async (
      yearMonth: string,
      employeeId: string,
      periodStart?: string,
      periodEnd?: string,
      signal?: AbortSignal
    ): Promise<HRMonthAttendanceAnalysis | null> => {
      if (!yearMonth || !employeeId || !isAuthenticated() || !hrAllowed) return null;
      const periodKey = `${yearMonth}|${periodStart || ''}|${periodEnd || ''}`;
      const empKey = `${periodKey}|${employeeId}`;
      const cached = monthSingleCacheRef.current.get(empKey);
      if (cached) return cached;

      const batchCached = monthBatchCacheRef.current.get(periodKey);
      if (batchCached && batchCached[employeeId]) {
        monthSingleCacheRef.current.set(empKey, batchCached[employeeId]);
        return batchCached[employeeId];
      }

      const res = await apiAnalyzeMonthAttendance(
        { yearMonth, employeeId, periodStart, periodEnd },
        signal
      );
      if (res.success && res.data && 'dailyDetails' in res.data) {
        monthSingleCacheRef.current.set(empKey, res.data);
        return res.data;
      }
      return null;
    },
    [hrAllowed]
  );

  const fetchPayrollForMonth = useCallback(
    async (
      yearMonth: string,
      periodStart?: string,
      periodEnd?: string,
      signal?: AbortSignal
    ): Promise<HRPayrollItem[]> => {
      if (!yearMonth || !isAuthenticated() || !payrollAllowed) return [];
      const key = `${yearMonth}|${periodStart || ''}|${periodEnd || ''}`;
      const cached = payrollCacheRef.current.get(key);
      if (cached) return cached;

      const res = await apiCalculatePeriodPayroll({ yearMonth, periodStart, periodEnd }, signal);
      if (res.success && Array.isArray(res.data)) {
        payrollCacheRef.current.set(key, res.data);
        return res.data;
      }
      return [];
    },
    [payrollAllowed]
  );

  const fetchDayOvertimePeriods = useCallback(
    async (dateStr: string, signal?: AbortSignal): Promise<HRDetectedOvertimePeriod[]> => {
      if (!dateStr || !isAuthenticated() || !hrAllowed) return [];
      const cached = overtimeCacheRef.current.get(dateStr);
      if (cached) return cached;

      const res = await apiDetectDayOvertimePeriods(dateStr, signal);
      if (res.success && Array.isArray(res.data)) {
        overtimeCacheRef.current.set(dateStr, res.data);
        return res.data;
      }
      return [];
    },
    [hrAllowed]
  );

  const fetchSettlementCalculation = useCallback(
    async (
      params: CalculateSettlementRequest,
      signal?: AbortSignal
    ): Promise<ServerSettlementResult | null> => {
      if (!params.employeeId || !params.month || !params.terminationDate || !isAuthenticated() || !payrollAllowed) {
        return null;
      }
      const res = await apiCalculateSettlement(params, signal);
      if (res.success && res.data) {
        return res.data;
      }
      return null;
    },
    [payrollAllowed]
  );

  return {
    hrRevision,
    invalidateHRCache,
    fetchDayAttendanceBatch,
    fetchDayAttendanceForEmployee,
    fetchMonthAttendanceBatch,
    fetchMonthAttendanceForEmployee,
    fetchPayrollForMonth,
    fetchDayOvertimePeriods,
    fetchSettlementCalculation,
  };
}
