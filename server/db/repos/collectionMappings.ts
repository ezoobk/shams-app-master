import { TABLE_DEFINITIONS, type ColumnDef, type TableDef } from './tableDefinitions';

export type ApiRecord = Record<string, unknown>;

export interface CollectionFilterOptions {
  search?: string;
  startDate?: string;
  endDate?: string;
  type?: string;
  status?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

export function assertValidTable(table: string): TableDef {
  const clean = typeof table === 'string' ? table.trim() : '';
  const def = TABLE_DEFINITIONS[clean];
  if (!def) {
    throw new Error(`[Repo] جدول غير مصرح به: "${table}"`);
  }
  return def;
}

export function toNumericValue(val: unknown, fallback = 0): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val.trim());
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function toNullableNumericValue(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : null;
}

const CHECK_TIME_FMT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Africa/Tripoli',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatCheckTimeForApi(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return CHECK_TIME_FMT.format(val);
  }
  if (typeof val === 'string') return val;
  return '';
}

function formatPgValueToApi(val: unknown, col: ColumnDef): unknown {
  if (val === null || val === undefined) {
    if (col.kind === 'json_array') return [];
    if (col.kind === 'json_object') return {};
    if (col.kind === 'numeric' || col.kind === 'int') return col.defaultVal ?? null;
    if (col.kind === 'boolean') return Boolean(col.defaultVal);
    return null;
  }

  switch (col.kind) {
    case 'numeric':
      return toNullableNumericValue(val);
    case 'int': {
      const n = toNullableNumericValue(val);
      return n === null ? null : Math.trunc(n);
    }
    case 'boolean':
      return Boolean(val);
    case 'date':
      if (val instanceof Date && !Number.isNaN(val.getTime())) {
        return val.toISOString().slice(0, 10);
      }
      return String(val).slice(0, 10);
    case 'timestamptz':
      if (col.pgCol === 'check_time') {
        return formatCheckTimeForApi(val);
      }
      return val instanceof Date ? val.toISOString() : String(val);
    case 'json_array':
      return Array.isArray(val) ? val : [];
    case 'json_object':
      return typeof val === 'object' && !Array.isArray(val) ? val : {};
    case 'jsonb':
    case 'text':
    default:
      return val;
  }
}

function trimHeavyAttachments(attachments: unknown): unknown[] {
  if (!Array.isArray(attachments)) return [];
  return attachments.map((att) => {
    if (
      typeof att === 'object' &&
      att !== null &&
      'data' in att &&
      typeof (att as { data: unknown }).data === 'string' &&
      (att as { data: string }).data.length > 500
    ) {
      const a = att as { name?: unknown; type?: unknown; size?: unknown; data: string };
      return {
        name: a.name,
        type: a.type,
        size: typeof a.size === 'number' ? a.size : a.data.length,
        hasData: true,
      };
    }
    return att;
  });
}

/**
 * Hydrates a PostgreSQL row into the exact frontend API object shape, converting NUMERIC(14,3) strings
 * into JS numbers and applying table-specific normalization (estimates `desc`, attachment trimming, etc.).
 */
export function pgRowToApi(table: string, row: ApiRecord, listMode = true): ApiRecord {
  const def = assertValidTable(table);
  const out: ApiRecord = {};

  for (const col of def.columns) {
    if (col.pgCol === 'password_hash') continue;
    out[col.apiKey] = formatPgValueToApi(row[col.pgCol], col);
  }

  if (table === 'estimates') {
    out.id = String(out.id ?? '').replace(/\.0$/, '');
    if (listMode) {
      out.attachments = trimHeavyAttachments(out.attachments);
    }
  } else if (table === 'work_orders' || table === 'invoices' || table === 'deleted_invoices') {
    if (listMode && Array.isArray(out.items)) {
      out.items = out.items.map((it) => {
        if (typeof it === 'object' && it !== null && 'attachments' in it) {
          return { ...it, attachments: trimHeavyAttachments((it as { attachments: unknown }).attachments) };
        }
        return it;
      });
    }
  } else if (table === 'letters') {
    const extra = (typeof out.data === 'object' && out.data !== null && !Array.isArray(out.data) ? out.data : {}) as ApiRecord;
    const toName = (out.to_name as string | null) || (extra.to as string | undefined) || (extra.customerName as string | undefined) || '';
    const merged: ApiRecord = {
      ...extra,
      ...out,
      to: toName,
      customerName: (out.to_name as string | null) || (extra.customerName as string | undefined) || (extra.to as string | undefined) || '',
    };
    delete merged.data;
    return merged;
  } else if (table === 'users') {
    const extra = (typeof out.data === 'object' && out.data !== null && !Array.isArray(out.data) ? out.data : {}) as ApiRecord;
    const { password: _p, passwordHash: _ph, password_hash: _ph2, ...safeExtra } = extra;
    const merged: ApiRecord = {
      ...safeExtra,
      ...out,
      isOwner: Boolean(row.is_owner),
    };
    delete merged.data;
    delete merged.password;
    delete merged.passwordHash;
    delete merged.password_hash;
    return merged;
  } else if (table === 'audit_logs') {
    const extra = (typeof out.data === 'object' && out.data !== null && !Array.isArray(out.data) ? out.data : {}) as ApiRecord;
    if (listMode) {
      const { previousState, nextState, ...summary } = extra;
      return {
        ...summary,
        id: out.id,
        timestamp: out.timestamp,
        hasPreviousState: Boolean(previousState),
        hasNextState: Boolean(nextState),
      };
    }
    return { ...extra, id: out.id, timestamp: out.timestamp };
  } else if (table === 'shipping_orders') {
    const extra = out.data;
    if (typeof extra === 'object' && extra !== null && !Array.isArray(extra) && 'id' in extra) {
      return { ...(extra as ApiRecord) };
    }
    return {
      id: out.id,
      date: out.date,
      destination: out.destination,
      customerName: out.customerName,
      driverId: out.driverId,
      driverName: out.driverName,
      truckNumber: out.truckNumber,
      items: Array.isArray(extra) ? extra : [],
    };
  }

  return out;
}

export function cleanDateInput(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const day = Number.parseInt(dmyMatch[1], 10);
    const month = Number.parseInt(dmyMatch[2], 10);
    const year = Number.parseInt(dmyMatch[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function cleanTimestamptzInput(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  // Normalize space-separated ZKTeco/manual local timestamps cleanly with Libya offset (+02:00)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s)) {
    const withSeconds = s.length === 16 ? `${s}:00` : s;
    return `${withSeconds.replace(' ', 'T')}+02:00`;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function serializePgInput(val: unknown, col: ColumnDef): unknown {
  const effective = val === undefined || val === null ? col.defaultVal : val;
  if (effective === null || effective === undefined) {
    if (col.kind === 'json_array') return '[]';
    if (col.kind === 'json_object') return '{}';
    if (col.kind === 'boolean') return Boolean(col.defaultVal);
    return null;
  }

  switch (col.kind) {
    case 'numeric':
      return typeof col.defaultVal === 'number'
        ? toNumericValue(effective, col.defaultVal)
        : toNullableNumericValue(effective);
    case 'int': {
      const n = toNullableNumericValue(effective);
      return n === null ? (typeof col.defaultVal === 'number' ? col.defaultVal : null) : Math.trunc(n);
    }
    case 'boolean':
      return Boolean(effective);
    case 'date':
      return cleanDateInput(effective) ?? cleanDateInput(col.defaultVal);
    case 'timestamptz':
      return cleanTimestamptzInput(effective) ?? cleanTimestamptzInput(col.defaultVal);
    case 'json_array':
      return JSON.stringify(Array.isArray(effective) ? effective : []);
    case 'json_object':
      return JSON.stringify(typeof effective === 'object' && effective !== null && !Array.isArray(effective) ? effective : {});
    case 'jsonb':
      return JSON.stringify(effective);
    case 'text':
    default: {
      const str = String(effective);
      if (str.trim() === '' && typeof col.defaultVal === 'string' && col.defaultVal.trim() !== '') {
        return col.defaultVal;
      }
      return str;
    }
  }
}

export function buildWhereAndOrder(
  def: TableDef,
  filters: CollectionFilterOptions
): { whereSql: string; params: unknown[]; orderBySql: string } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.search && filters.search.trim() !== '' && def.searchCols.length > 0) {
    const pattern = `%${filters.search.trim()}%`;
    params.push(pattern);
    const pIdx = params.length;
    const orParts = def.searchCols.map((col) => `COALESCE(${col}::text, '') ILIKE $${pIdx}`);
    clauses.push(`(${orParts.join(' OR ')})`);
  }

  if (def.dateFilterCol) {
    const cleanStart = cleanDateInput(filters.startDate);
    if (cleanStart) {
      params.push(cleanStart);
      clauses.push(`${def.dateFilterCol} >= $${params.length}`);
    }
    const cleanEnd = cleanDateInput(filters.endDate);
    if (cleanEnd) {
      params.push(cleanEnd);
      clauses.push(`${def.dateFilterCol} <= $${params.length}`);
    }
  }

  if (def.typeFilterCol && filters.type && filters.type.trim() !== '') {
    params.push(filters.type.trim());
    clauses.push(`${def.typeFilterCol} = $${params.length}`);
  }

  if (def.statusFilterCol && filters.status && filters.status.trim() !== '') {
    params.push(filters.status.trim());
    clauses.push(`${def.statusFilterCol} = $${params.length}`);
  }

  let orderBySql = def.defaultOrderBy;
  if (filters.sortBy && def.allowedSortCols[filters.sortBy]) {
    const safeCol = def.allowedSortCols[filters.sortBy];
    const safeDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';
    orderBySql = `${safeCol} ${safeDir}, id ${safeDir}`;
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params,
    orderBySql,
  };
}
