import bcrypt from 'bcrypt';
import {
  cleanDateInput,
  cleanTimestamptzInput,
  serializePgInput,
  toNumericValue,
  type ApiRecord,
} from './repos/collectionMappings';
import { ensureRequiredColumnsForUpsert } from './repos/requiredFallbacks';
import { TABLE_DEFINITIONS } from './repos/tableDefinitions';

const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export function parseJsonSafe(raw: unknown, fallback: unknown): unknown {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return fallback;
  }
}

export function toMillisInt(val: unknown): number {
  const num = toNumericValue(val, 0);
  return Math.round(num * 1000);
}

export function parseBoolFlag(val: unknown, fallback = false): boolean {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val).trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes';
}

export function parseStoreValue(rawValue: unknown): unknown {
  if (rawValue === null || rawValue === undefined) return null;
  if (typeof rawValue !== 'string') return rawValue;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return rawValue;
  }
}

const LEGACY_STORE_KEY_MAP: Readonly<Record<string, string>> = {
  aletqan_appSettings: 'shams_appSettings',
  aletqan_idCounters: 'shams_idCounters',
};

export function remapLegacyStoreKey(key: string): string {
  const clean = String(key ?? '').trim();
  return LEGACY_STORE_KEY_MAP[clean] ?? clean;
}

const LEGACY_BUILTIN_ID_MAP: Readonly<Record<string, string>> = {
  'builtin-name-ar': 'company-ar',
  'builtin-name-en': 'company-en',
  'builtin-address': 'address',
  'builtin-cr': 'cr',
  'builtin-phones': 'phones',
  'builtin-email': 'email',
  'builtin-website': 'website',
};

function mapLegacyAlign(rawZone: unknown, rawAlign: unknown): 'start' | 'center' | 'end' {
  const z = String(rawZone ?? '').trim().toLowerCase();
  if (z === 'right') return 'start';
  if (z === 'center') return 'center';
  if (z === 'left') return 'end';
  const a = String(rawAlign ?? '').trim().toLowerCase();
  if (a === 'right' || a === 'start') return 'start';
  if (a === 'center') return 'center';
  if (a === 'left' || a === 'end') return 'end';
  return 'start';
}

function isLegacyPrintHeaderConfig(cfg: Record<string, unknown>): boolean {
  if ('showHeader' in cfg || 'showBottomBorder' in cfg || 'hiddenHeaderHeight' in cfg) {
    return true;
  }
  const items = Array.isArray(cfg.items) ? cfg.items : [];
  return items.some(
    (it) =>
      typeof it === 'object' &&
      it !== null &&
      ('zone' in it || 'bindingKey' in it || 'fontSize' in it || 'fontWeight' in it)
  );
}

/**
 * Converts legacy desktop `aletqan_appSettings` / `shams_appSettings` (including old `zone`/`fontSize`/`bindingKey`
 * printHeaderConfig) into the SaaS `AppSettings` + `PrintHeaderConfig` schema while keeping Base64 intact for storage offload.
 */
export function normalizeLegacyAppSettings(rawSettings: unknown): unknown {
  if (typeof rawSettings !== 'object' || rawSettings === null || Array.isArray(rawSettings)) {
    return rawSettings;
  }
  const settings: Record<string, unknown> = { ...(rawSettings as Record<string, unknown>) };
  if (!settings.currency) settings.currency = 'د.ل';
  if (!settings.invoicePrefix) settings.invoicePrefix = 'Ref';

  const rawHeader = settings.printHeaderConfig;
  if (typeof rawHeader !== 'object' || rawHeader === null || Array.isArray(rawHeader)) {
    return settings;
  }

  const hdr = rawHeader as Record<string, unknown>;
  if (!isLegacyPrintHeaderConfig(hdr)) {
    return settings;
  }

  const rawItems = Array.isArray(hdr.items) ? (hdr.items as Array<Record<string, unknown>>) : [];
  const logoItem = rawItems.find(
    (it) => it?.id === 'builtin-logo' || it?.bindingKey === 'logoBase64'
  );
  const logoPosition = logoItem
    ? mapLegacyAlign(logoItem.zone, logoItem.align)
    : 'center';

  const convertedItems: Array<Record<string, unknown>> = [];
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const rawId = String(it.id ?? '');
    if (rawId === 'builtin-logo' || it.bindingKey === 'logoBase64') {
      continue;
    }

    const mappedId = LEGACY_BUILTIN_ID_MAP[rawId] ?? (rawId || `hdr-${convertedItems.length}`);
    const bindingKey = typeof it.bindingKey === 'string' ? it.bindingKey : '';
    const resolvedVal =
      bindingKey && settings[bindingKey] !== undefined && settings[bindingKey] !== null
        ? String(settings[bindingKey])
        : typeof it.value === 'string'
          ? it.value
          : '';

    const rawFontSize = Number(it.fontSizePx ?? it.fontSize ?? 13);
    const fontSizePx = Number.isFinite(rawFontSize)
      ? Math.min(36, Math.max(8, Math.round(rawFontSize)))
      : 13;
    const rawWeight = String(it.fontWeight ?? '').toLowerCase();
    const bold =
      typeof it.bold === 'boolean'
        ? it.bold
        : rawWeight === 'bold' || rawWeight === 'black' || rawWeight === 'extrabold' || rawWeight === 'semibold';

    const itemType =
      it.type === 'phone' || it.type === 'email' || it.type === 'link' || it.type === 'image'
        ? it.type
        : 'text';

    convertedItems.push({
      id: mappedId,
      type: itemType,
      ...(typeof it.label === 'string' && it.label.trim() && !it.isBuiltIn
        ? { label: it.label.trim() }
        : {}),
      value: resolvedVal,
      ...(typeof it.storageKey === 'string' && it.storageKey.trim()
        ? { storageKey: it.storageKey.trim() }
        : {}),
      ...(typeof it.url === 'string' && it.url.trim() ? { url: it.url.trim() } : {}),
      align: mapLegacyAlign(it.zone, it.align),
      color: typeof it.color === 'string' && it.color.trim() ? it.color.trim() : '#1e293b',
      fontSizePx,
      bold,
      dir: it.dir === 'ltr' ? 'ltr' : 'rtl',
      visible: it.visible !== false,
      order: convertedItems.length,
    });
  }

  const hiddenHeight = Number(hdr.hiddenHeaderHeight ?? 0);
  const preprintedMargin =
    Number.isFinite(hiddenHeight) && hiddenHeight > 0
      ? Math.min(90, Math.max(0, Math.round(hiddenHeight)))
      : 35;

  settings.printHeaderConfig = {
    hideHeaderForPreprinted: hdr.showHeader === false,
    preprintedTopMarginMm: preprintedMargin,
    defaultMode: 'standard',
    customerSalutationStyle: 'formal_sada',
    showDivider: hdr.showBottomBorder !== false,
    logoPosition,
    items: convertedItems,
  };

  return settings;
}

export interface NormalizeSqliteOptions {
  usernameOverrides?: Readonly<Record<string, string>>;
}

function sqliteColKeysForTable(table: string): Record<string, string> {
  // Maps SQLite column names where they differ from TableDef apiKey
  if (table === 'estimates') return { desc: 'desc' };
  return {};
}

export async function normalizeSqliteRowForPg(
  table: string,
  rawRow: ApiRecord,
  options?: NormalizeSqliteOptions
): Promise<ApiRecord> {
  if (table === 'users') {
    const parsedData = (parseJsonSafe(rawRow.data, {}) as ApiRecord) || {};
    const merged: ApiRecord = { ...parsedData };
    const id = String(merged.id ?? rawRow.id ?? '');
    const rawUsername = String(merged.username ?? id).trim();
    const overrideKey = rawUsername.toLowerCase();
    const username =
      (options?.usernameOverrides && options.usernameOverrides[overrideKey]) || rawUsername;
    const displayName = String(merged.displayName ?? '');
    const rawRole = String(merged.role ?? 'user').trim() || 'user';
    const role = rawRole === 'super_admin' ? 'admin' : rawRole;
    const rawPassword = typeof merged.password === 'string' ? merged.password : '';
    const passwordHash =
      rawPassword && BCRYPT_REGEX.test(rawPassword)
        ? rawPassword
        : await bcrypt.hash(rawPassword || 'shams123', 12);

    const { password: _pw, passwordHash: _ph, password_hash: _ph2, ...safeExtra } = merged;
    safeExtra.username = username;
    return ensureRequiredColumnsForUpsert('users', {
      id,
      username,
      displayName,
      passwordHash,
      role,
      jobTitle: merged.jobTitle ?? null,
      permissions:
        typeof merged.permissions === 'object' && merged.permissions !== null
          ? merged.permissions
          : {},
      data: safeExtra,
      isActive: merged.isActive === undefined ? true : parseBoolFlag(merged.isActive, true),
    });
  }

  if (table === 'audit_logs') {
    const parsedData = (parseJsonSafe(rawRow.data, {}) as ApiRecord) || {};
    return ensureRequiredColumnsForUpsert('audit_logs', {
      id: String(rawRow.id ?? ''),
      timestamp: cleanTimestamptzInput(rawRow.timestamp ?? parsedData.timestamp),
      actionType: parsedData.actionType ?? null,
      entityType: parsedData.entityType ?? null,
      entityId: parsedData.entityId ?? null,
      userId: parsedData.userId ?? null,
      data: parsedData,
    });
  }

  if (table === 'shipping_orders') {
    const parsed = parseJsonSafe(rawRow.data, {});
    const obj =
      typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as ApiRecord)
        : null;
    const driverObj =
      obj && typeof obj.driver === 'object' && obj.driver !== null
        ? (obj.driver as ApiRecord)
        : null;

    return ensureRequiredColumnsForUpsert('shipping_orders', {
      id: String(rawRow.id ?? obj?.id ?? ''),
      date: cleanDateInput(rawRow.date ?? obj?.date),
      destination: rawRow.destination ?? obj?.destination ?? null,
      customerName: obj?.customerName ?? null,
      driverId: obj?.driverId ?? driverObj?.id ?? null,
      driverName: obj?.driverName ?? driverObj?.name ?? null,
      truckNumber: obj?.truckNumber ?? driverObj?.truckNumber ?? null,
      data: parsed ?? {},
    });
  }

  const def = TABLE_DEFINITIONS[table];
  if (!def) {
    throw new Error(`[SQLiteMapper] جدول غير معروف: ${table}`);
  }

  const extraSqliteKeys = sqliteColKeysForTable(table);
  const normalized: ApiRecord = {};

  for (const col of def.columns) {
    const sqliteKey = extraSqliteKeys[col.apiKey] ?? col.apiKey;
    const rawVal = rawRow[sqliteKey] !== undefined ? rawRow[sqliteKey] : rawRow[col.pgCol];

    if (col.kind === 'json_array') {
      const parsed = parseJsonSafe(rawVal, col.defaultVal ?? []);
      normalized[col.apiKey] = Array.isArray(parsed) ? parsed : [];
    } else if (col.kind === 'json_object') {
      const parsed = parseJsonSafe(rawVal, col.defaultVal ?? {});
      normalized[col.apiKey] =
        typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {};
    } else if (col.kind === 'jsonb') {
      const fallback = col.defaultVal ?? null;
      const parsed = parseStoreValue(rawVal);
      normalized[col.apiKey] = parsed === null ? fallback : parsed;
    } else if (col.kind === 'boolean') {
      normalized[col.apiKey] = parseBoolFlag(rawVal, Boolean(col.defaultVal));
    } else if (col.kind === 'numeric' || col.kind === 'int') {
      normalized[col.apiKey] = rawVal;
    } else if (col.kind === 'date') {
      normalized[col.apiKey] = cleanDateInput(rawVal);
    } else if (col.kind === 'timestamptz') {
      normalized[col.apiKey] = cleanTimestamptzInput(rawVal);
    } else {
      normalized[col.apiKey] = rawVal === undefined ? col.defaultVal ?? null : rawVal;
    }
  }

  if (table === 'estimates') {
    normalized.id = String(normalized.id ?? '').replace(/\.0$/, '');
  } else if (table === 'letters') {
    const extra = (normalized.data as ApiRecord) ?? {};
    normalized.to_name = normalized.to_name ?? extra.to ?? extra.customerName ?? null;
  } else if (table === 'hr_employees') {
    const shiftIds = Array.isArray(normalized.shiftIds) ? normalized.shiftIds : [];
    if (shiftIds.length === 0 && normalized.shiftId) {
      normalized.shiftIds = [normalized.shiftId];
    }
    const zkLinked = parseBoolFlag(normalized.isZkLinked, true);
    normalized.isZkLinked = zkLinked;
    normalized.attendanceMode =
      normalized.attendanceMode ||
      (zkLinked ? 'biometric' : normalized.salaryType === 'daily' ? 'manual' : 'auto_present');
  } else if (table === 'hr_attendance_logs') {
    normalized.checkTime = cleanTimestamptzInput(rawRow.checkTime) ?? cleanTimestamptzInput(rawRow.logDate);
    normalized.logDate = cleanDateInput(rawRow.logDate ?? rawRow.checkTime);
  }

  return ensureRequiredColumnsForUpsert(table, normalized);
}

export function serializeSqliteNormalizedRow(
  table: string,
  tenantId: string,
  normalized: ApiRecord
): unknown[] {
  const def = TABLE_DEFINITIONS[table];
  if (!def) {
    throw new Error(`[SQLiteMapper] جدول غير معروف: ${table}`);
  }
  return [tenantId, ...def.columns.map((col) => serializePgInput(normalized[col.apiKey], col))];
}

export interface FinancialCheckColumn {
  sqliteCol: string;
  pgCol: string;
  label: string;
}

export const FINANCIAL_CHECK_RULES: Readonly<Record<string, readonly FinancialCheckColumn[]>> = {
  master_materials: [{ sqliteCol: 'defaultPrice', pgCol: 'default_price', label: 'default_price' }],
  estimates: [
    { sqliteCol: 'sellPrice', pgCol: 'sell_price', label: 'sell_price' },
    { sqliteCol: 'totalCost', pgCol: 'total_cost', label: 'total_cost' },
  ],
  invoices: [
    { sqliteCol: 'total', pgCol: 'total', label: 'total' },
    { sqliteCol: 'discount', pgCol: 'discount', label: 'discount' },
    { sqliteCol: 'netTotal', pgCol: 'net_total', label: 'net_total' },
  ],
  deleted_invoices: [
    { sqliteCol: 'total', pgCol: 'total', label: 'total' },
    { sqliteCol: 'discount', pgCol: 'discount', label: 'discount' },
    { sqliteCol: 'netTotal', pgCol: 'net_total', label: 'net_total' },
  ],
  purchase_invoices: [
    { sqliteCol: 'total', pgCol: 'total', label: 'total' },
    { sqliteCol: 'discount', pgCol: 'discount', label: 'discount' },
    { sqliteCol: 'netTotal', pgCol: 'net_total', label: 'net_total' },
  ],
  hr_employees: [
    { sqliteCol: 'basicSalary', pgCol: 'basic_salary', label: 'basic_salary' },
    { sqliteCol: 'dailyRate', pgCol: 'daily_rate', label: 'daily_rate' },
  ],
  hr_transactions: [{ sqliteCol: 'amount', pgCol: 'amount', label: 'amount' }],
  hr_payroll_records: [
    { sqliteCol: 'totalNet', pgCol: 'total_net', label: 'total_net' },
    { sqliteCol: 'totalDeductions', pgCol: 'total_deductions', label: 'total_deductions' },
    { sqliteCol: 'totalAdditions', pgCol: 'total_additions', label: 'total_additions' },
  ],
  hr_settlements: [
    { sqliteCol: 'netPayable', pgCol: 'net_payable', label: 'net_payable' },
    { sqliteCol: 'totalAdditions', pgCol: 'total_additions', label: 'total_additions' },
    { sqliteCol: 'totalDeductions', pgCol: 'total_deductions', label: 'total_deductions' },
  ],
  hr_overtime_records: [{ sqliteCol: 'amount', pgCol: 'amount', label: 'amount' }],
};
