import { Router, type Request, type Response } from 'express';
import {
  AnalyzeDaySchema,
  AnalyzeMonthSchema,
  DetectOvertimeSchema,
} from '../schemas/serviceSchemas';
import {
  analyzeDayAttendance,
  analyzeMonthAttendance,
  buildAttendanceLogsIndex,
  detectDayOvertimePeriods,
} from '../services/attendance/index';
import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HROvertimeRecord,
  HRSettings,
  HRMonthAttendanceAnalysis,
} from '../../src/types/index';

export interface SqlDatabase {
  all: (sql: string, params?: unknown[]) => Promise<unknown[]>;
  get: (sql: string, params?: unknown[]) => Promise<unknown>;
}

export interface RouteDatabaseDeps {
  getDb: () => SqlDatabase;
  hydrateRows: <T = unknown>(table: string, rows: unknown[]) => T[];
}

const DEFAULT_SERVER_HR_SETTINGS: HRSettings = {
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

async function loadHrSettings(db: SqlDatabase): Promise<HRSettings> {
  const row = (await db.get("SELECT value FROM store WHERE key = 'shams_hr_settings'")) as
    | { value?: string }
    | undefined;
  return row?.value ? JSON.parse(row.value) : DEFAULT_SERVER_HR_SETTINGS;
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

    const { date, employeeId, employeeIds, includeInactive } = parseResult.data;

    try {
      const db = getDb();
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);
      const logRows = await db.all(
        'SELECT * FROM hr_attendance_logs WHERE checkTime LIKE ?',
        [`${date}%`]
      );
      const logs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);
      const logsIndex = buildAttendanceLogsIndex(logs);
      const hrSettings = await loadHrSettings(db);

      if (employeeId) {
        const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
        if (!empRow) {
          return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
        }
        const [hydratedEmp] = hydrateRows<HREmployee>('hr_employees', [empRow]);
        const leaveRows = await db.all('SELECT * FROM hr_leaves WHERE employeeId = ?', [employeeId]);
        const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);
        let overtimeRecords: HROvertimeRecord[] = [];
        try {
          const otRows = await db.all(
            'SELECT * FROM hr_overtime_records WHERE employeeId = ? AND date = ?',
            [employeeId, date]
          );
          overtimeRecords = otRows as HROvertimeRecord[];
        } catch {}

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
      }

      // Batch mode for all active (or requested) employees in 1 HTTP round-trip
      const empRows = await db.all('SELECT * FROM hr_employees');
      let employees = hydrateRows<HREmployee>('hr_employees', empRows);
      if (employeeIds && employeeIds.length > 0) {
        const idSet = new Set(employeeIds.map(String));
        employees = employees.filter(e => idSet.has(String(e.id)));
      } else if (!includeInactive) {
        employees = employees.filter(e => e.isActive !== false);
      }

      const leaveRows = await db.all('SELECT * FROM hr_leaves');
      const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);
      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records WHERE date = ?', [date]);
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const analyses = employees.map(emp =>
        analyzeDayAttendance({
          dateStr: date,
          emp,
          shifts,
          logsIndex,
          leaves,
          overtimeRecords,
          hrSettings,
        })
      );

      return res.json({ success: true, data: analyses });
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

    const { yearMonth, employeeId, employeeIds, includeInactive, startDate, endDate, periodStart, periodEnd } =
      parseResult.data;
    const customStartDate = periodStart ?? startDate;
    const customEndDate = periodEnd ?? endDate;

    try {
      const db = getDb();
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);
      const logRows = await db.all('SELECT * FROM hr_attendance_logs');
      const logs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);
      const logsIndex = buildAttendanceLogsIndex(logs);
      const hrSettings = await loadHrSettings(db);

      if (employeeId) {
        const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
        if (!empRow) {
          return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
        }
        const [hydratedEmp] = hydrateRows<HREmployee>('hr_employees', [empRow]);
        const leaveRows = await db.all('SELECT * FROM hr_leaves WHERE employeeId = ?', [employeeId]);
        const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);
        let overtimeRecords: HROvertimeRecord[] = [];
        try {
          const otRows = await db.all(
            'SELECT * FROM hr_overtime_records WHERE employeeId = ?',
            [employeeId]
          );
          overtimeRecords = otRows as HROvertimeRecord[];
        } catch {}

        const monthAnalysis = analyzeMonthAttendance({
          yearMonthStr: yearMonth,
          emp: hydratedEmp,
          shifts,
          logsIndex,
          leaves,
          overtimeRecords,
          hrSettings,
          customStartDate,
          customEndDate,
        });

        return res.json({ success: true, data: monthAnalysis });
      }

      // Batch mode: return map keyed by employee.id in ONE DB scan & ONE HTTP response
      const empRows = await db.all('SELECT * FROM hr_employees');
      let employees = hydrateRows<HREmployee>('hr_employees', empRows);
      if (employeeIds && employeeIds.length > 0) {
        const idSet = new Set(employeeIds.map(String));
        employees = employees.filter(e => idSet.has(String(e.id)));
      } else if (!includeInactive) {
        employees = employees.filter(e => e.isActive !== false);
      }

      const leaveRows = await db.all('SELECT * FROM hr_leaves');
      const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);
      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records');
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const resultByEmployee: Record<string, HRMonthAttendanceAnalysis> = {};
      for (const emp of employees) {
        resultByEmployee[emp.id] = analyzeMonthAttendance({
          yearMonthStr: yearMonth,
          emp,
          shifts,
          logsIndex,
          leaves,
          overtimeRecords,
          hrSettings,
          customStartDate,
          customEndDate,
        });
      }

      return res.json({ success: true, data: resultByEmployee });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  router.post('/detect-overtime', async (req: Request, res: Response) => {
    const parseResult = DetectOvertimeSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { date } = parseResult.data;

    try {
      const db = getDb();
      const empRows = await db.all('SELECT * FROM hr_employees');
      const employees = hydrateRows<HREmployee>('hr_employees', empRows);
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);
      const logRows = await db.all(
        'SELECT * FROM hr_attendance_logs WHERE checkTime LIKE ?',
        [`${date}%`]
      );
      const logs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);
      const logsIndex = buildAttendanceLogsIndex(logs);

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records WHERE date = ?', [date]);
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const hrSettings = await loadHrSettings(db);
      const periods = detectDayOvertimePeriods({
        dateStr: date,
        employees,
        shifts,
        logsIndex,
        overtimeRecords,
        hrSettings,
      });

      return res.json({ success: true, data: periods });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  return router;
}
