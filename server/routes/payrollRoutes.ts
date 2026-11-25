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
import type { HROvertimeRecord } from '../../src/types/index';
import { resolveHrReaderAndBinder, type HrRouterDeps } from './hrDataReader';

export function createPayrollRouter(deps: HrRouterDeps): Router {
  const router = Router();
  const { reader, bindRoute } = resolveHrReaderAndBinder(deps);

  router.post(
    '/calculate-employee',
    ...bindRoute(async (req: Request, res: Response) => {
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
        const emp = await reader.getEmployeeById(employeeId);
        if (!emp) {
          return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
        }

        const shifts = await reader.getShifts();
        const logs = await reader.getAttendanceLogs();
        const leaves = await reader.getLeaves(employeeId);
        const transactions = await reader.getTransactions(employeeId);
        const settlements = await reader.getSettlements({ employeeId, month: yearMonth });
        const overtimeRecords = await reader
          .getOvertimeRecords({ employeeId })
          .catch((): HROvertimeRecord[] => []);
        const hrSettings = await reader.getHrSettings();

        const logsIndex = buildAttendanceLogsIndex(logs);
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
    })
  );

  router.post(
    '/calculate-period',
    ...bindRoute(async (req: Request, res: Response) => {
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
        const employees = await reader.getEmployees();
        const shifts = await reader.getShifts();
        const attendanceLogs = await reader.getAttendanceLogs();
        const leaves = await reader.getLeaves();
        const transactions = await reader.getTransactions();
        const settlements = await reader.getSettlements({ month: yearMonth });
        const overtimeRecords = await reader.getOvertimeRecords().catch((): HROvertimeRecord[] => []);
        const hrSettings = await reader.getHrSettings();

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
    })
  );

  router.post(
    '/calculate-settlement',
    ...bindRoute(async (req: Request, res: Response) => {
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
        const emp = await reader.getEmployeeById(employeeId);
        if (!emp) {
          return res.status(404).json({ success: false, error: 'الموظف غير موجود' });
        }

        const shifts = await reader.getShifts();
        const logs = await reader.getAttendanceLogs();
        const leaves = await reader.getLeaves(employeeId);
        const transactions = await reader.getTransactions(employeeId);
        const overtimeRecords = await reader
          .getOvertimeRecords({ employeeId })
          .catch((): HROvertimeRecord[] => []);
        const hrSettings = await reader.getHrSettings();

        const logsIndex = buildAttendanceLogsIndex(logs);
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
    })
  );

  return router;
}
