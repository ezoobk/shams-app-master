import type { NextFunction, Request, RequestHandler, Response } from 'express';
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

export interface SqlDatabase {
  all: (sql: string, params?: unknown[]) => Promise<unknown[]>;
  get: (sql: string, params?: unknown[]) => Promise<unknown>;
}

export interface RouteDatabaseDeps {
  getDb: () => SqlDatabase;
  hydrateRows: <T = unknown>(table: string, rows: unknown[]) => T[];
}

export interface HrDataReader {
  getHrSettings: () => Promise<HRSettings>;
  getShifts: () => Promise<HRShift[]>;
  getEmployees: () => Promise<HREmployee[]>;
  getEmployeeById: (id: string) => Promise<HREmployee | null>;
  getAttendanceLogs: (datePrefix?: string) => Promise<HRAttendanceLog[]>;
  getLeaves: (employeeId?: string) => Promise<HRLeave[]>;
  getOvertimeRecords: (filter?: { employeeId?: string; date?: string }) => Promise<HROvertimeRecord[]>;
  getTransactions: (employeeId?: string) => Promise<HRTransaction[]>;
  getSettlements: (filter?: { employeeId?: string; month?: string }) => Promise<HREndOfServiceSettlement[]>;
}

export type AsyncRouteHandler = (req: Request, res: Response) => Promise<unknown>;
export type RouteTxWrapper = (handler: AsyncRouteHandler) => RequestHandler[];

export type HrRouterDeps =
  | RouteDatabaseDeps
  | {
      reader: HrDataReader;
      wrapRoute?: RouteTxWrapper;
    };

export const DEFAULT_SERVER_HR_SETTINGS: HRSettings = {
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

/**
 * Legacy SQLite adapter preserving 100% compatibility with `electron/server.cjs` until Electron cutover.
 */
export function createSqliteHrDataReader({ getDb, hydrateRows }: RouteDatabaseDeps): HrDataReader {
  return {
    async getHrSettings(): Promise<HRSettings> {
      const db = getDb();
      const row = (await db.get("SELECT value FROM store WHERE key = 'shams_hr_settings'")) as
        | { value?: string }
        | undefined;
      return row?.value ? (JSON.parse(row.value) as HRSettings) : DEFAULT_SERVER_HR_SETTINGS;
    },
    async getShifts(): Promise<HRShift[]> {
      const rows = await getDb().all('SELECT * FROM hr_shifts');
      return hydrateRows<HRShift>('hr_shifts', rows);
    },
    async getEmployees(): Promise<HREmployee[]> {
      const rows = await getDb().all('SELECT * FROM hr_employees');
      return hydrateRows<HREmployee>('hr_employees', rows);
    },
    async getEmployeeById(id: string): Promise<HREmployee | null> {
      const row = await getDb().get('SELECT * FROM hr_employees WHERE id = ?', [id]);
      if (!row) return null;
      return hydrateRows<HREmployee>('hr_employees', [row])[0] ?? null;
    },
    async getAttendanceLogs(datePrefix?: string): Promise<HRAttendanceLog[]> {
      const db = getDb();
      const rows = datePrefix
        ? await db.all('SELECT * FROM hr_attendance_logs WHERE checkTime LIKE ?', [`${datePrefix}%`])
        : await db.all('SELECT * FROM hr_attendance_logs');
      return hydrateRows<HRAttendanceLog>('hr_attendance_logs', rows);
    },
    async getLeaves(employeeId?: string): Promise<HRLeave[]> {
      const db = getDb();
      const rows = employeeId
        ? await db.all('SELECT * FROM hr_leaves WHERE employeeId = ?', [employeeId])
        : await db.all('SELECT * FROM hr_leaves');
      return hydrateRows<HRLeave>('hr_leaves', rows);
    },
    async getOvertimeRecords(filter?: { employeeId?: string; date?: string }): Promise<HROvertimeRecord[]> {
      const db = getDb();
      try {
        if (filter?.employeeId && filter?.date) {
          return (await db.all(
            'SELECT * FROM hr_overtime_records WHERE employeeId = ? AND date = ?',
            [filter.employeeId, filter.date]
          )) as HROvertimeRecord[];
        }
        if (filter?.employeeId) {
          return (await db.all('SELECT * FROM hr_overtime_records WHERE employeeId = ?', [
            filter.employeeId,
          ])) as HROvertimeRecord[];
        }
        if (filter?.date) {
          return (await db.all('SELECT * FROM hr_overtime_records WHERE date = ?', [
            filter.date,
          ])) as HROvertimeRecord[];
        }
        return (await db.all('SELECT * FROM hr_overtime_records')) as HROvertimeRecord[];
      } catch {
        return [];
      }
    },
    async getTransactions(employeeId?: string): Promise<HRTransaction[]> {
      const db = getDb();
      const rows = employeeId
        ? await db.all('SELECT * FROM hr_transactions WHERE employeeId = ?', [employeeId])
        : await db.all('SELECT * FROM hr_transactions');
      return hydrateRows<HRTransaction>('hr_transactions', rows);
    },
    async getSettlements(filter?: {
      employeeId?: string;
      month?: string;
    }): Promise<HREndOfServiceSettlement[]> {
      const db = getDb();
      if (filter?.employeeId && filter?.month) {
        const rows = await db.all('SELECT * FROM hr_settlements WHERE employeeId = ? AND month = ?', [
          filter.employeeId,
          filter.month,
        ]);
        return hydrateRows<HREndOfServiceSettlement>('hr_settlements', rows);
      }
      if (filter?.month) {
        const rows = await db.all('SELECT * FROM hr_settlements WHERE month = ?', [filter.month]);
        return hydrateRows<HREndOfServiceSettlement>('hr_settlements', rows);
      }
      const rows = await db.all('SELECT * FROM hr_settlements');
      return hydrateRows<HREndOfServiceSettlement>('hr_settlements', rows);
    },
  };
}

/**
 * Resolves either the injected PostgreSQL reader or wraps legacy SQLite `{ getDb, hydrateRows }`.
 */
export function resolveHrReaderAndBinder(deps: HrRouterDeps): {
  reader: HrDataReader;
  bindRoute: (handler: AsyncRouteHandler) => RequestHandler[];
} {
  if ('reader' in deps) {
    const wrapRoute = deps.wrapRoute;
    return {
      reader: deps.reader,
      bindRoute: (handler: AsyncRouteHandler) =>
        wrapRoute
          ? wrapRoute(handler)
          : [
              (req: Request, res: Response, next: NextFunction) => {
                void Promise.resolve(handler(req, res)).catch(next);
              },
            ],
    };
  }

  return {
    reader: createSqliteHrDataReader(deps),
    bindRoute: (handler: AsyncRouteHandler) => [
      (req: Request, res: Response, next: NextFunction) => {
        void Promise.resolve(handler(req, res)).catch(next);
      },
    ],
  };
}
