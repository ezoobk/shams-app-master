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
  HRMonthAttendanceAnalysis,
  HROvertimeRecord,
} from '../../src/types/index';
import {
  resolveHrReaderAndBinder,
  type HrRouterDeps,
  type RouteDatabaseDeps,
  type SqlDatabase,
} from './hrDataReader';

export type { SqlDatabase, RouteDatabaseDeps, HrRouterDeps };

export function createAttendanceRouter(deps: HrRouterDeps): Router {
  const router = Router();
  const { reader, bindRoute } = resolveHrReaderAndBinder(deps);

  router.post(
    '/analyze-day',
    ...bindRoute(async (req: Request, res: Response) => {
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
        const shifts = await reader.getShifts();
        const logs = await reader.getAttendanceLogs(date);
        const hrSettings = await reader.getHrSettings();
        const logsIndex = buildAttendanceLogsIndex(logs);

        if (employeeId) {
          const emp = await reader.getEmployeeById(employeeId);
          if (!emp) {
            return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
          }
          const leaves = await reader.getLeaves(employeeId);
          const overtimeRecords = await reader.getOvertimeRecords({ employeeId, date });

          const dayAnalysis = analyzeDayAttendance({
            dateStr: date,
            emp,
            shifts,
            logsIndex,
            leaves,
            overtimeRecords,
            hrSettings,
          });
          return res.json({ success: true, data: dayAnalysis });
        }

        const allEmployees = await reader.getEmployees();
        const leaves = await reader.getLeaves();
        const overtimeRecords = await reader.getOvertimeRecords({ date });

        let employees = allEmployees;
        if (employeeIds && employeeIds.length > 0) {
          const idSet = new Set(employeeIds.map(String));
          employees = employees.filter((e) => idSet.has(String(e.id)));
        } else if (!includeInactive) {
          employees = employees.filter((e) => e.isActive !== false);
        }

        const analyses = employees.map((emp) =>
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
    })
  );

  router.post(
    '/analyze-month',
    ...bindRoute(async (req: Request, res: Response) => {
      const parseResult = AnalyzeMonthSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({
          success: false,
          error: 'بيانات غير صالحة',
          details: parseResult.error.format(),
        });
      }

      const {
        yearMonth,
        employeeId,
        employeeIds,
        includeInactive,
        startDate,
        endDate,
        periodStart,
        periodEnd,
      } = parseResult.data;
      const customStartDate = periodStart ?? startDate;
      const customEndDate = periodEnd ?? endDate;

      try {
        const shifts = await reader.getShifts();
        const logs = await reader.getAttendanceLogs();
        const hrSettings = await reader.getHrSettings();
        const logsIndex = buildAttendanceLogsIndex(logs);

        if (employeeId) {
          const emp = await reader.getEmployeeById(employeeId);
          if (!emp) {
            return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
          }
          const leaves = await reader.getLeaves(employeeId);
          const overtimeRecords = await reader.getOvertimeRecords({ employeeId });

          const monthAnalysis = analyzeMonthAttendance({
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

          return res.json({ success: true, data: monthAnalysis });
        }

        const allEmployees = await reader.getEmployees();
        const leaves = await reader.getLeaves();
        const overtimeRecords = await reader.getOvertimeRecords();

        let employees = allEmployees;
        if (employeeIds && employeeIds.length > 0) {
          const idSet = new Set(employeeIds.map(String));
          employees = employees.filter((e) => idSet.has(String(e.id)));
        } else if (!includeInactive) {
          employees = employees.filter((e) => e.isActive !== false);
        }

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
    })
  );

  router.post(
    '/detect-overtime',
    ...bindRoute(async (req: Request, res: Response) => {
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
        const employees = await reader.getEmployees();
        const shifts = await reader.getShifts();
        const logs = await reader.getAttendanceLogs(date);
        const overtimeRecords = await reader.getOvertimeRecords({ date }).catch((): HROvertimeRecord[] => []);
        const hrSettings = await reader.getHrSettings();
        const logsIndex = buildAttendanceLogsIndex(logs);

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
    })
  );

  return router;
}
