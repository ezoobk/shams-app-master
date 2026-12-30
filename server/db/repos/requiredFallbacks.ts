import { normalizeUnitPair } from '../../../src/config/units';
import { normalizePriceTiers } from '../../../src/config/linePricing';
import {
  cleanDateInput,
  cleanTimestamptzInput,
  type ApiRecord,
} from './collectionMappings';

function monthToFirstDay(month: unknown): string | null {
  if (typeof month !== 'string') return null;
  const m = month.trim();
  return /^\d{4}-\d{2}$/.test(m) ? `${m}-01` : null;
}

function toNonNullText(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function toNonEmptyText(val: unknown, fallback: string): string {
  if (val === null || val === undefined) return fallback;
  const s = String(val);
  return s.trim() === '' ? fallback : s;
}

function toPlainObject(val: unknown): ApiRecord {
  return typeof val === 'object' && val !== null && !Array.isArray(val) ? (val as ApiRecord) : {};
}

const REQUIRED_NAME_TABLES = new Set([
  'customers',
  'drivers',
  'master_materials',
  'material_categories',
  'works_of',
  'master_items',
  'estimate_categories',
  'work_templates',
  'pos_layouts',
  'suppliers',
]);

/**
 * Enforces deterministic non-null values for every PostgreSQL `NOT NULL` column across all 24
 * collections, shared cleanly by SQLite migration (`sqliteMappers`) and runtime upserts (`collectionRepo`).
 * Does NOT alter real financial amounts.
 */
export function ensureRequiredColumnsForUpsert(table: string, record: ApiRecord): ApiRecord {
  const out: ApiRecord = { ...record };
  const nowIso = new Date().toISOString();
  // The server's own day: the UTC date is yesterday's between midnight and 2 am in Libya.
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  out.id = toNonNullText(out.id, '');
  if (REQUIRED_NAME_TABLES.has(table)) {
    out.name = toNonNullText(out.name, '');
  }

  switch (table) {
    case 'master_materials': {
      // Canonical label + standard code ("ق" → قطعة/pcs); unknown units stay free text with a null code.
      const pair = normalizeUnitPair(out.unit, out.unitCode);
      out.unit = toNonNullText(pair.unit, '');
      out.unitCode = pair.unitCode;
      if (out.priceTiers !== undefined) out.priceTiers = normalizePriceTiers(out.priceTiers);
      break;
    }

    case 'deleted_invoices':
      out.deletedAt =
        cleanTimestamptzInput(out.deletedAt) ??
        cleanTimestamptzInput(out.updatedAt) ??
        cleanTimestamptzInput(out.createdAt) ??
        cleanTimestamptzInput(out.date) ??
        nowIso;
      break;

    case 'shipping_orders':
      if (out.data === null || out.data === undefined) {
        out.data = {};
      }
      break;

    case 'users':
      out.username = toNonEmptyText(out.username, toNonEmptyText(out.id, 'user'));
      out.displayName = toNonNullText(out.displayName, '');
      out.role = toNonEmptyText(out.role, 'user');
      out.permissions = toPlainObject(out.permissions);
      out.data = toPlainObject(out.data);
      break;

    case 'audit_logs': {
      const dataObj = toPlainObject(out.data);
      out.data = dataObj;
      out.timestamp =
        cleanTimestamptzInput(out.timestamp) ??
        cleanTimestamptzInput(dataObj.timestamp) ??
        cleanTimestamptzInput(out.createdAt) ??
        nowIso;
      break;
    }

    case 'hr_shifts':
      out.name = toNonNullText(out.name, '');
      out.startTime = toNonEmptyText(out.startTime, '08:00');
      out.endTime = toNonEmptyText(out.endTime, '17:00');
      out.workDays = Array.isArray(out.workDays) ? out.workDays : [];
      break;

    case 'hr_employees':
      out.name = toNonNullText(out.name, '');
      out.salaryType = toNonEmptyText(out.salaryType, 'monthly');
      out.overtimeMode = toNonEmptyText(out.overtimeMode, 'general');
      out.shiftIds = Array.isArray(out.shiftIds)
        ? out.shiftIds
        : out.shiftId
          ? [out.shiftId]
          : [];
      out.attendanceMode = toNonEmptyText(
        out.attendanceMode,
        out.isZkLinked !== false ? 'biometric' : out.salaryType === 'daily' ? 'manual' : 'auto_present'
      );
      break;

    case 'hr_attendance_logs': {
      const checkIso =
        cleanTimestamptzInput(out.checkTime) ??
        cleanTimestamptzInput(out.logDate) ??
        nowIso;
      out.userId = toNonNullText(out.userId ?? out.badgeNumber, '');
      out.checkTime = checkIso;
      out.logDate =
        cleanDateInput(out.logDate) ??
        cleanDateInput(out.checkTime) ??
        checkIso.slice(0, 10);
      out.source = toNonEmptyText(out.source, 'zkteco');
      break;
    }

    case 'hr_transactions':
      out.employeeId = toNonNullText(out.employeeId, '');
      out.type = toNonNullText(out.type, '');
      out.date =
        cleanDateInput(out.date) ??
        monthToFirstDay(out.month) ??
        cleanDateInput(out.createdAt) ??
        todayIso;
      out.status = toNonEmptyText(out.status, 'pending');
      break;

    case 'hr_leaves': {
      out.employeeId = toNonNullText(out.employeeId, '');
      out.type = toNonNullText(out.type, '');
      const cleanStart = cleanDateInput(out.startDate);
      const cleanEnd = cleanDateInput(out.endDate);
      const resolvedStart = cleanStart ?? cleanEnd ?? todayIso;
      out.startDate = resolvedStart;
      out.endDate = cleanEnd ?? resolvedStart;
      out.status = toNonEmptyText(out.status, 'approved');
      break;
    }

    case 'hr_payroll_records': {
      const resolvedGen =
        cleanTimestamptzInput(out.generatedAt) ??
        cleanTimestamptzInput(out.approvedAt) ??
        cleanTimestamptzInput(out.endDate) ??
        cleanTimestamptzInput(monthToFirstDay(out.month)) ??
        nowIso;
      out.generatedAt = resolvedGen;
      out.month = toNonEmptyText(out.month, resolvedGen.slice(0, 7));
      break;
    }

    case 'hr_settlements': {
      out.employeeId = toNonNullText(out.employeeId, '');
      out.employeeName = toNonNullText(out.employeeName, '');
      const monthFirst = monthToFirstDay(out.month);
      const resolvedSettlement =
        cleanDateInput(out.settlementDate) ??
        cleanDateInput(out.endDate) ??
        cleanDateInput(out.startDate) ??
        monthFirst ??
        todayIso;
      out.settlementDate = resolvedSettlement;
      out.month = toNonEmptyText(out.month, resolvedSettlement.slice(0, 7));
      out.startDate = cleanDateInput(out.startDate) ?? monthFirst ?? resolvedSettlement;
      out.endDate = cleanDateInput(out.endDate) ?? resolvedSettlement;
      out.reason = toNonNullText(out.reason, '');
      break;
    }

    case 'hr_overtime_records':
      out.employeeId = toNonNullText(out.employeeId, '');
      out.date =
        cleanDateInput(out.date) ??
        cleanDateInput(out.reviewedAt) ??
        cleanDateInput(out.createdAt) ??
        todayIso;
      out.periodType = toNonEmptyText(out.periodType, 'overtime');
      out.status = toNonEmptyText(out.status, 'pending');
      break;

    default:
      break;
  }

  return out;
}
