import { Router, type Request, type Response } from 'express';
import { AnalyzeDaySchema, AnalyzeMonthSchema } from '../schemas/serviceSchemas';
import {
  analyzeDayAttendance,
  analyzeMonthAttendance,
  buildAttendanceLogsIndex,
} from '../services/attendance/index';
import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HROvertimeRecord,
  HRSettings,
} from '../../src/types/index';

export interface SqlDatabase {
  all: (sql: string, params?: unknown[]) => Promise<unknown[]>;
  get: (sql: string, params?: unknown[]) => Promise<unknown>;
}

export interface RouteDatabaseDeps {
  getDb: () => SqlDatabase;
  hydrateRows: <T = unknown>(table: string, rows: unknown[]) => T[];
}

export function createAttendanceRouter({ getDb, hydrateRows }: RouteDatabaseDeps): Router {
  const router = Router();

  router.post('/analyze-day', async (req: Request, res: Response) => {
    const parseResult = AnalyzeDaySchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { date, employeeId } = parseResult.data;

    try {
      const db = getDb();
      const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
      if (!empRow) {
        return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
      }

      const [hydratedEmp] = hydrateRows('hr_employees', [empRow]) as HREmployee[];
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows('hr_shifts', shiftRows) as HRShift[];

      const logRows = await db.all(
        'SELECT * FROM hr_attendance_logs WHERE checkTime LIKE ?',
        [`${date}%`]
      );
      const logs = hydrateRows('hr_attendance_logs', logRows) as HRAttendanceLog[];
      const logsIndex = buildAttendanceLogsIndex(logs);

      const leaveRows = await db.all(
        'SELECT * FROM hr_leaves WHERE employeeId = ?',
        [employeeId]
      );
      const leaves = hydrateRows('hr_leaves', leaveRows) as HRLeave[];

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all(
          'SELECT * FROM hr_overtime_records WHERE employeeId = ? AND date = ?',
          [employeeId, date]
        );
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const settingsRow = (await db.get(
        "SELECT value FROM store WHERE key = 'shams_hr_settings'"
      )) as { value?: string } | undefined;
      const hrSettings: HRSettings = settingsRow?.value
        ? JSON.parse(settingsRow.value)
        : {
            zktecoDbPath: '',
            defaultShiftId: '',
            generalOvertimeMode: 'percent',
            generalOvertimePercent: 125,
            generalOvertimeFixedRate: 0,
            workDaysPerMonth: 26,
            standardHoursPerDay: 8,
            autoSyncEnabled: false,
            weekendDays: ['Friday'],
          };

      const dayAnalysis = analyzeDayAttendance({
        dateStr: date,
        emp: hydratedEmp,
        shifts,
        logsIndex,
        leaves,
        overtimeRecords,
        hrSettings,
      });

      return res.json({ success: true, data: dayAnalysis });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  router.post('/analyze-month', async (req: Request, res: Response) => {
    const parseResult = AnalyzeMonthSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { yearMonth, employeeId, startDate, endDate } = parseResult.data;

    try {
      const db = getDb();
      if (!employeeId) {
        return res.status(400).json({ success: false, error: 'معرّف الموظف مطلوب لتحليل الشهر' });
      }

      const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
      if (!empRow) {
        return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
      }

      const [hydratedEmp] = hydrateRows('hr_employees', [empRow]) as HREmployee[];
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows('hr_shifts', shiftRows) as HRShift[];

      const logRows = await db.all('SELECT * FROM hr_attendance_logs');
      const logs = hydrateRows('hr_attendance_logs', logRows) as HRAttendanceLog[];
      const logsIndex = buildAttendanceLogsIndex(logs);

      const leaveRows = await db.all(
        'SELECT * FROM hr_leaves WHERE employeeId = ?',
        [employeeId]
      );
      const leaves = hydrateRows('hr_leaves', leaveRows) as HRLeave[];

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all(
          'SELECT * FROM hr_overtime_records WHERE employeeId = ?',
          [employeeId]
        );
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const settingsRow = (await db.get(
        "SELECT value FROM store WHERE key = 'shams_hr_settings'"
      )) as { value?: string } | undefined;
      const hrSettings: HRSettings = settingsRow?.value
        ? JSON.parse(settingsRow.value)
        : {
            zktecoDbPath: '',
            defaultShiftId: '',
            generalOvertimeMode: 'percent',
            generalOvertimePercent: 125,
            generalOvertimeFixedRate: 0,
            workDaysPerMonth: 26,
            standardHoursPerDay: 8,
            autoSyncEnabled: false,
            weekendDays: ['Friday'],
          };

      const monthAnalysis = analyzeMonthAttendance({
        yearMonthStr: yearMonth,
        emp: hydratedEmp,
        shifts,
        logsIndex,
        leaves,
        overtimeRecords,
        hrSettings,
        customStartDate: startDate,
        customEndDate: endDate,
      });

      return res.json({ success: true, data: monthAnalysis });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  return router;
}
