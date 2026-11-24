import { Router, type Request, type Response } from 'express';
import {
  CalculateEmployeePayrollSchema,
  CalculateMonthPayrollSchema,
  CalculateSettlementSchema,
} from '../schemas/serviceSchemas';
import {
  calculateEmployeePayroll,
  calculatePeriodPayroll,
  calculateSettlementComputation,
} from '../services/payrollService';
import {
  analyzeMonthAttendance,
  buildAttendanceLogsIndex,
} from '../services/attendance/index';
import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HRTransaction,
  HREndOfServiceSettlement,
  HROvertimeRecord,
  HRSettings,
} from '../../src/types/index';
import type { RouteDatabaseDeps, SqlDatabase } from './attendanceRoutes';

export function createPayrollRouter({ getDb, hydrateRows }: RouteDatabaseDeps): Router {
  const router = Router();

  const getSettings = async (db: SqlDatabase): Promise<HRSettings> => {
    const row = (await db.get("SELECT value FROM store WHERE key = 'shams_hr_settings'")) as
      | { value?: string }
      | undefined;
    return row?.value
      ? JSON.parse(row.value)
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
  };

  router.post('/calculate-employee', async (req: Request, res: Response) => {
    const parseResult = CalculateEmployeePayrollSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { employeeId, yearMonth, customStartDate, customEndDate, periodStart, periodEnd } =
      parseResult.data;
    const effectiveStart = periodStart ?? customStartDate;
    const effectiveEnd = periodEnd ?? customEndDate;

    try {
      const db = getDb();
      const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
      if (!empRow) {
        return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
      }

      const [emp] = hydrateRows<HREmployee>('hr_employees', [empRow]);
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);

      const logRows = await db.all('SELECT * FROM hr_attendance_logs');
      const logs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);
      const logsIndex = buildAttendanceLogsIndex(logs);

      const leaveRows = await db.all('SELECT * FROM hr_leaves WHERE employeeId = ?', [employeeId]);
      const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);

      const transRows = await db.all('SELECT * FROM hr_transactions WHERE employeeId = ?', [employeeId]);
      const transactions = hydrateRows<HRTransaction>('hr_transactions', transRows);

      const settlementRows = await db.all(
        'SELECT * FROM hr_settlements WHERE employeeId = ? AND month = ?',
        [employeeId, yearMonth]
      );
      const settlements = hydrateRows<HREndOfServiceSettlement>('hr_settlements', settlementRows);

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records WHERE employeeId = ?', [employeeId]);
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const hrSettings = await getSettings(db);

      const monthData = analyzeMonthAttendance({
        yearMonthStr: yearMonth,
        emp,
        shifts,
        logsIndex,
        leaves,
        overtimeRecords,
        hrSettings,
        customStartDate: effectiveStart,
        customEndDate: effectiveEnd,
      });

      const payrollItem = calculateEmployeePayroll({
        emp,
        yearMonthStr: yearMonth,
        monthData,
        transactions,
        settlements,
        hrSettings,
      });

      return res.json({ success: true, data: payrollItem });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  router.post('/calculate-period', async (req: Request, res: Response) => {
    const parseResult = CalculateMonthPayrollSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { yearMonth, customStartDate, customEndDate, periodStart, periodEnd } = parseResult.data;
    const effectiveStart = periodStart ?? customStartDate;
    const effectiveEnd = periodEnd ?? customEndDate;

    try {
      const db = getDb();
      const empRows = await db.all('SELECT * FROM hr_employees');
      const employees = hydrateRows<HREmployee>('hr_employees', empRows);

      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);

      const logRows = await db.all('SELECT * FROM hr_attendance_logs');
      const attendanceLogs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);

      const leaveRows = await db.all('SELECT * FROM hr_leaves');
      const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);

      const transRows = await db.all('SELECT * FROM hr_transactions');
      const transactions = hydrateRows<HRTransaction>('hr_transactions', transRows);

      const settlementRows = await db.all('SELECT * FROM hr_settlements WHERE month = ?', [yearMonth]);
      const settlements = hydrateRows<HREndOfServiceSettlement>('hr_settlements', settlementRows);

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records');
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const hrSettings = await getSettings(db);

      const payrollItems = calculatePeriodPayroll({
        employees,
        yearMonthStr: yearMonth,
        shifts,
        attendanceLogs,
        leaves,
        transactions,
        settlements,
        overtimeRecords,
        hrSettings,
        customStartDate: effectiveStart,
        customEndDate: effectiveEnd,
      });

      return res.json({ success: true, data: payrollItems });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  router.post('/calculate-settlement', async (req: Request, res: Response) => {
    const parseResult = CalculateSettlementSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const {
      employeeId,
      terminationDate,
      month,
      startDate: reqStartDate,
      endDate: reqEndDate,
      leaveBalanceDays,
      leaveBalancePayout,
      endOfServiceGratuity,
      otherDeductions,
      notes,
    } = parseResult.data;

    try {
      const db = getDb();
      const empRow = await db.get('SELECT * FROM hr_employees WHERE id = ?', [employeeId]);
      if (!empRow) {
        return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
      }

      const [emp] = hydrateRows<HREmployee>('hr_employees', [empRow]);
      const shiftRows = await db.all('SELECT * FROM hr_shifts');
      const shifts = hydrateRows<HRShift>('hr_shifts', shiftRows);

      const logRows = await db.all('SELECT * FROM hr_attendance_logs');
      const logs = hydrateRows<HRAttendanceLog>('hr_attendance_logs', logRows);
      const logsIndex = buildAttendanceLogsIndex(logs);

      const leaveRows = await db.all('SELECT * FROM hr_leaves WHERE employeeId = ?', [employeeId]);
      const leaves = hydrateRows<HRLeave>('hr_leaves', leaveRows);

      const transRows = await db.all('SELECT * FROM hr_transactions WHERE employeeId = ?', [employeeId]);
      const transactions = hydrateRows<HRTransaction>('hr_transactions', transRows);

      let overtimeRecords: HROvertimeRecord[] = [];
      try {
        const otRows = await db.all('SELECT * FROM hr_overtime_records WHERE employeeId = ?', [employeeId]);
        overtimeRecords = otRows as HROvertimeRecord[];
      } catch {}

      const hrSettings = await getSettings(db);
      const effectiveStart = reqStartDate || `${month}-01`;
      const effectiveEnd = reqEndDate || terminationDate;

      const monthData = analyzeMonthAttendance({
        yearMonthStr: month,
        emp,
        shifts,
        logsIndex,
        leaves,
        overtimeRecords,
        hrSettings,
        customStartDate: effectiveStart,
        customEndDate: effectiveEnd,
      });

      const settlement = calculateSettlementComputation({
        emp,
        month,
        terminationDate,
        startDate: effectiveStart,
        endDate: effectiveEnd,
        monthData,
        transactions,
        hrSettings,
        leaveBalanceDays,
        leaveBalancePayout,
        endOfServiceGratuity,
        otherDeductions,
        notes,
      });

      return res.json({
        success: true,
        data: {
          ...settlement,
          monthAttendance: monthData,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ success: false, error: msg });
    }
  });

  return router;
}
