import type {
  HRAttendanceLog,
  HREmployee,
  HREndOfServiceSettlement,
  HRLeave,
  HROvertimeRecord,
  HRSettings,
  HRShift,
  HRTransaction,
} from '../../src/types/index';
import { pgRowToApi, type ApiRecord } from '../db/repos/collectionMappings';
import { getById, getCollection, getStoreObject } from '../db/repos/collectionRepo';
import { txQuery } from '../db/tenantContext';
import { DEFAULT_SERVER_HR_SETTINGS, type HrDataReader } from './hrDataReader';

/**
 * PostgreSQL + RLS implementation of `HrDataReader`, delegating all queries to `collectionRepo` and
 * `txQuery` inside the active tenant-scoped request transaction.
 */
export function createPgHrDataReader(): HrDataReader {
  return {
    async getHrSettings(): Promise<HRSettings> {
      const stored = await getStoreObject<HRSettings>('shams_hr_settings');
      return stored ?? DEFAULT_SERVER_HR_SETTINGS;
    },

    async getShifts(): Promise<HRShift[]> {
      const rows = await getCollection('hr_shifts');
      return rows as unknown as HRShift[];
    },

    async getEmployees(): Promise<HREmployee[]> {
      const rows = await getCollection('hr_employees');
      return rows as unknown as HREmployee[];
    },

    async getEmployeeById(id: string): Promise<HREmployee | null> {
      const row = await getById('hr_employees', id);
      return row ? (row as unknown as HREmployee) : null;
    },

    async getAttendanceLogs(datePrefix?: string): Promise<HRAttendanceLog[]> {
      if (!datePrefix) {
        const rows = await getCollection('hr_attendance_logs');
        return rows as unknown as HRAttendanceLog[];
      }
      const res = await txQuery<ApiRecord>(
        `SELECT * FROM public.hr_attendance_logs
         WHERE log_date = $1::date
            OR TO_CHAR(check_time AT TIME ZONE 'Africa/Tripoli', 'YYYY-MM-DD') = $1::text
         ORDER BY check_time DESC, id DESC`,
        [datePrefix]
      );
      return res.rows.map((r) => pgRowToApi('hr_attendance_logs', r, true)) as unknown as HRAttendanceLog[];
    },

    async getLeaves(employeeId?: string): Promise<HRLeave[]> {
      if (!employeeId) {
        const rows = await getCollection('hr_leaves');
        return rows as unknown as HRLeave[];
      }
      const res = await txQuery<ApiRecord>(
        'SELECT * FROM public.hr_leaves WHERE employee_id = $1 ORDER BY start_date DESC, id DESC',
        [employeeId]
      );
      return res.rows.map((r) => pgRowToApi('hr_leaves', r, true)) as unknown as HRLeave[];
    },

    async getOvertimeRecords(filter?: { employeeId?: string; date?: string }): Promise<HROvertimeRecord[]> {
      if (filter?.employeeId && filter?.date) {
        const res = await txQuery<ApiRecord>(
          'SELECT * FROM public.hr_overtime_records WHERE employee_id = $1 AND date = $2 ORDER BY date DESC, id DESC',
          [filter.employeeId, filter.date]
        );
        return res.rows.map((r) => pgRowToApi('hr_overtime_records', r, true)) as unknown as HROvertimeRecord[];
      }
      if (filter?.employeeId) {
        const res = await txQuery<ApiRecord>(
          'SELECT * FROM public.hr_overtime_records WHERE employee_id = $1 ORDER BY date DESC, id DESC',
          [filter.employeeId]
        );
        return res.rows.map((r) => pgRowToApi('hr_overtime_records', r, true)) as unknown as HROvertimeRecord[];
      }
      if (filter?.date) {
        const res = await txQuery<ApiRecord>(
          'SELECT * FROM public.hr_overtime_records WHERE date = $1 ORDER BY date DESC, id DESC',
          [filter.date]
        );
        return res.rows.map((r) => pgRowToApi('hr_overtime_records', r, true)) as unknown as HROvertimeRecord[];
      }
      const rows = await getCollection('hr_overtime_records');
      return rows as unknown as HROvertimeRecord[];
    },

    async getTransactions(employeeId?: string): Promise<HRTransaction[]> {
      if (!employeeId) {
        const rows = await getCollection('hr_transactions');
        return rows as unknown as HRTransaction[];
      }
      const res = await txQuery<ApiRecord>(
        'SELECT * FROM public.hr_transactions WHERE employee_id = $1 ORDER BY date DESC, id DESC',
        [employeeId]
      );
      return res.rows.map((r) => pgRowToApi('hr_transactions', r, true)) as unknown as HRTransaction[];
    },

    async getSettlements(filter?: {
      employeeId?: string;
      month?: string;
    }): Promise<HREndOfServiceSettlement[]> {
      if (filter?.employeeId && filter?.month) {
        const res = await txQuery<ApiRecord>(
          'SELECT * FROM public.hr_settlements WHERE employee_id = $1 AND month = $2 ORDER BY settlement_date DESC, id DESC',
          [filter.employeeId, filter.month]
        );
        return res.rows.map((r) => pgRowToApi('hr_settlements', r, true)) as unknown as HREndOfServiceSettlement[];
      }
      if (filter?.month) {
        const res = await txQuery<ApiRecord>(
          'SELECT * FROM public.hr_settlements WHERE month = $1 ORDER BY settlement_date DESC, id DESC',
          [filter.month]
        );
        return res.rows.map((r) => pgRowToApi('hr_settlements', r, true)) as unknown as HREndOfServiceSettlement[];
      }
      const rows = await getCollection('hr_settlements');
      return rows as unknown as HREndOfServiceSettlement[];
    },
  };
}
