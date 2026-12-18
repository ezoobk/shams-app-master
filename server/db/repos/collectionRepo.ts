import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { getTenantContext, requireTenantContext, txQuery } from '../tenantContext';
import {
  assertValidTable,
  buildWhereAndOrder,
  cleanDateInput,
  pgRowToApi,
  serializePgInput,
  type ApiRecord,
  type CollectionFilterOptions,
} from './collectionMappings';
import { ensureRequiredColumnsForUpsert } from './requiredFallbacks';
import {
  mergeMissingEstimateAttachments,
  mergeMissingWorkOrderAttachments,
} from './attachmentMergeHelpers';
import type { TableDef } from './tableDefinitions';
import {
  hydrateSignedUrlsDeep,
  prepareStorageRefsForSave,
} from '../../services/storage/storageService';
import { reserveStorageInTx } from '../../services/resourceQuotaService';

/** The server's local day (UTC is yesterday's date between midnight and 2 am in Libya). */
function localServerDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MAX_PAGE_LIMIT = 200;
const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export class DuplicateConflictError extends Error {
  readonly statusCode = 409;
  readonly code = 'DUPLICATE_CONFLICT';
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateConflictError';
  }
}

export interface PaginationParams extends CollectionFilterOptions {
  page: number;
  limit: number;
}

export interface PaginatedResult<T = ApiRecord> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function resolveStorageCategory(tableOrKey: string): string {
  if (tableOrKey === 'users') return 'signatures';
  if (tableOrKey === 'shams_appSettings') return 'branding';
  return tableOrKey.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'attachments';
}

export async function getCollection(
  table: string,
  filters: CollectionFilterOptions = {}
): Promise<ApiRecord[]> {
  const def = assertValidTable(table);
  const { whereSql, params, orderBySql } = buildWhereAndOrder(def, filters);
  const res = await txQuery<ApiRecord>(
    `SELECT * FROM public.${def.table} ${whereSql} ORDER BY ${orderBySql}`,
    params
  );
  const rows = res.rows.map((r) => pgRowToApi(def.table, r, true));
  const tenantId = getTenantContext()?.tenantId;
  return tenantId ? await hydrateSignedUrlsDeep(tenantId, rows) : rows;
}

export async function getCollectionPaginated(
  table: string,
  opts: PaginationParams
): Promise<PaginatedResult> {
  const def = assertValidTable(table);
  const page = Number.isFinite(opts.page) && opts.page >= 1 ? Math.trunc(opts.page) : 1;
  const rawLimit = Number.isFinite(opts.limit) && opts.limit >= 1 ? Math.trunc(opts.limit) : 50;
  const limit = Math.min(rawLimit, MAX_PAGE_LIMIT);
  const offset = (page - 1) * limit;

  const { whereSql, params, orderBySql } = buildWhereAndOrder(def, opts);

  const countRes = await txQuery<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM public.${def.table} ${whereSql}`,
    params
  );
  const total = countRes.rows[0]?.total ?? 0;

  const dataParams = [...params, limit, offset];
  const rowsRes = await txQuery<ApiRecord>(
    `SELECT * FROM public.${def.table} ${whereSql} ORDER BY ${orderBySql} LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams
  );

  const items = rowsRes.rows.map((r) => pgRowToApi(def.table, r, true));
  const tenantId = getTenantContext()?.tenantId;
  const hydratedItems = tenantId ? await hydrateSignedUrlsDeep(tenantId, items) : items;

  return {
    items: hydratedItems,
    total,
    page,
    limit,
    totalPages: total === 0 ? 1 : Math.ceil(total / limit),
  };
}

export async function getById(table: string, id: string): Promise<ApiRecord | null> {
  const def = assertValidTable(table);
  const cleanId = table === 'estimates' ? String(id).replace(/\.0$/, '') : String(id);
  const scopedTenantId = getTenantContext()?.tenantId ?? null;
  const res = await txQuery<ApiRecord>(
    `SELECT * FROM public.${def.table} WHERE id = $1 AND ($2::uuid IS NULL OR tenant_id = $2) LIMIT 1`,
    [cleanId, scopedTenantId]
  );
  if (res.rowCount === 0) return null;
  const row = pgRowToApi(def.table, res.rows[0], false);
  return scopedTenantId ? await hydrateSignedUrlsDeep(scopedTenantId, row) : row;
}

export async function getEstimateAttachments(id: string): Promise<unknown[] | null> {
  const cleanId = String(id).replace(/\.0$/, '');
  const res = await txQuery<{ attachments: unknown }>(
    'SELECT attachments FROM public.estimates WHERE id = $1 OR id = $2 LIMIT 1',
    [cleanId, `${cleanId}.0`]
  );
  if (res.rowCount === 0) return null;
  const raw = Array.isArray(res.rows[0]?.attachments) ? res.rows[0].attachments : [];
  const tenantId = getTenantContext()?.tenantId;
  return tenantId ? await hydrateSignedUrlsDeep(tenantId, raw) : raw;
}

async function prepareItemForUpsert(def: TableDef, item: ApiRecord, tenantId: string): Promise<ApiRecord> {
  let prepared: ApiRecord = { ...item };

  if (def.table === 'estimates') {
    const cleanId = String(prepared.id ?? '').replace(/\.0$/, '');
    prepared.id = cleanId;
    prepared.attachments = await mergeMissingEstimateAttachments(cleanId, prepared.attachments);
  } else if (def.table === 'work_orders') {
    prepared.items = await mergeMissingWorkOrderAttachments(String(prepared.id ?? ''), prepared.items);
  }

  prepared = await prepareStorageRefsForSave(tenantId, resolveStorageCategory(def.table), prepared, (bytes) =>
    reserveStorageInTx(tenantId, bytes)
  );

  if (def.table === 'letters') {
    const toVal = prepared.to || prepared.customerName || prepared.to_name || null;
    prepared.to_name = toVal;
    prepared.data = { ...prepared };
  } else if (def.table === 'shipping_orders') {
    prepared.data = { ...prepared };
  } else if (def.table === 'audit_logs') {
    prepared.data = { ...prepared };
  } else if (def.table === 'hr_employees') {
    const rawIds = Array.isArray(prepared.shiftIds) && prepared.shiftIds.length > 0
      ? prepared.shiftIds
      : prepared.shiftId
        ? [prepared.shiftId]
        : [];
    prepared.shiftIds = rawIds;
    prepared.shiftId = rawIds[0] ?? prepared.shiftId ?? null;
    const zkLinked = prepared.isZkLinked !== false;
    prepared.isZkLinked = zkLinked;
    prepared.attendanceMode =
      prepared.attendanceMode ||
      (zkLinked ? 'biometric' : prepared.salaryType === 'daily' ? 'manual' : 'auto_present');
  } else if (def.table === 'hr_attendance_logs') {
    const checkRaw = String(prepared.checkTime ?? '');
    prepared.logDate = prepared.logDate || cleanDateInput(checkRaw) || localServerDay();
  } else if (def.table === 'users') {
    if (typeof prepared.username === 'string') {
      prepared.username = prepared.username.trim();
    }
    const rawPw = typeof prepared.password === 'string' ? prepared.password : '';
    if (rawPw.trim() !== '' && BCRYPT_REGEX.test(rawPw)) {
      prepared.passwordHash = rawPw;
    } else if (rawPw.trim() !== '') {
      prepared.passwordHash = await bcrypt.hash(rawPw, 12);
    } else {
      const existing = await txQuery<{ password_hash: string }>(
        'SELECT password_hash FROM public.users WHERE id = $1 LIMIT 1',
        [String(prepared.id ?? '')]
      );
      // A new user saved without a password cannot sign in until an admin sets one.
      prepared.passwordHash =
        existing.rows[0]?.password_hash ||
        (await bcrypt.hash(crypto.randomBytes(24).toString('base64url'), 12));
    }
    const { password: _pw, passwordHash: _ph, password_hash: _ph2, isOwner: _io, is_owner: _io2, ...safeExtra } = prepared;
    prepared.data = safeExtra;
  }

  return ensureRequiredColumnsForUpsert(def.table, prepared);
}

export interface UpsertCollectionResult {
  insertedItems: ApiRecord[];
}

export async function upsertCollection(table: string, items: ApiRecord[]): Promise<UpsertCollectionResult> {
  const def = assertValidTable(table);
  if (!Array.isArray(items) || items.length === 0) return { insertedItems: [] };

  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[Repo] يتطلب الإدراج/التحديث وجود tenantId نشط في الجلسة.');
  }

  // Server-maintained columns (e.g. invoices.paid_amount) are never overwritten by client upserts.
  const writableColumns = def.columns.filter((c) => !c.readOnly);
  const pgCols = writableColumns.map((c) => c.pgCol);
  const insertCols = ['tenant_id', ...pgCols].join(', ');
  const placeholders = ['tenant_id', ...pgCols].map((_, idx) => `$${idx + 1}`).join(', ');
  const updateAssignments = pgCols
    .filter((col) => col !== 'id')
    .map((col) => `${col} = EXCLUDED.${col}`)
    .join(', ');

  const conflictTarget = '(tenant_id, id)';
  const hasUpdatedAt = def.table !== 'audit_logs' && def.table !== 'hr_attendance_logs';
  const updateSql = updateAssignments
    ? hasUpdatedAt
      ? `${updateAssignments}, updated_at = NOW()`
      : updateAssignments
    : 'id = EXCLUDED.id';

  const sql = `
    INSERT INTO public.${def.table} (${insertCols})
    VALUES (${placeholders})
    ON CONFLICT ${conflictTarget}
    DO UPDATE SET ${updateSql}
    RETURNING (xmax = 0) AS inserted
  `;

  if (def.table === 'users') {
    const seenUsernames = new Map<string, string>();
    for (const rawItem of items) {
      const itemId = String(rawItem?.id ?? '').trim();
      const trimmedUsername = typeof rawItem?.username === 'string' ? rawItem.username.trim() : '';
      const norm = trimmedUsername.toLowerCase();
      if (!norm) continue;
      const existingId = seenUsernames.get(norm);
      if (existingId !== undefined && existingId !== itemId) {
        throw new DuplicateConflictError('اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر');
      }
      seenUsernames.set(norm, itemId);
    }
  }

  const insertedItems: ApiRecord[] = [];
  for (const rawItem of items) {
    const prepared = await prepareItemForUpsert(def, rawItem, ctx.tenantId);
    const values: unknown[] = [
      ctx.tenantId,
      ...writableColumns.map((col) => serializePgInput(prepared[col.apiKey], col)),
    ];
    try {
      const res = await txQuery<{ inserted: boolean }>(sql, values);
      if (res.rows[0]?.inserted === true) {
        insertedItems.push({ ...rawItem, ...prepared });
      }
    } catch (err: unknown) {
      const pgErr = err as { code?: string; constraint?: string };
      if (
        pgErr.code === '23505' &&
        (def.table === 'users' || (pgErr.constraint || '').toLowerCase().includes('username'))
      ) {
        throw new DuplicateConflictError('اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر');
      }
      throw err;
    }
  }
  return { insertedItems };
}

export async function deleteFromCollection(table: string, ids: Array<string | number>): Promise<number> {
  const def = assertValidTable(table);
  if (!Array.isArray(ids) || ids.length === 0) return 0;

  const expanded = new Set<string>();
  for (const rawId of ids) {
    if (rawId === null || rawId === undefined) continue;
    const strId = String(rawId);
    expanded.add(strId);
    if (strId.endsWith('.0')) {
      expanded.add(strId.replace(/\.0$/, ''));
    } else {
      expanded.add(`${strId}.0`);
    }
  }

  const finalIds = Array.from(expanded);
  if (finalIds.length === 0) return 0;

  const res = await txQuery(
    `DELETE FROM public.${def.table} WHERE id = ANY($1::text[])`,
    [finalIds]
  );
  return res.rowCount ?? 0;
}

export async function getStoreObject<T = unknown>(key: string): Promise<T | null> {
  const res = await txQuery<{ value: T | null }>(
    'SELECT value FROM public.store WHERE key = $1 LIMIT 1',
    [key]
  );
  const raw = res.rowCount && res.rows[0] ? res.rows[0].value : null;
  if (raw === null || raw === undefined) return null;
  const tenantId = getTenantContext()?.tenantId;
  return tenantId ? await hydrateSignedUrlsDeep(tenantId, raw) : raw;
}

export async function setStoreObject(key: string, value: unknown): Promise<void> {
  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[Repo] يتطلب حفظ store وجود tenantId نشط في الجلسة.');
  }
  const normalizedValue = await prepareStorageRefsForSave(
    ctx.tenantId,
    resolveStorageCategory(key),
    value ?? null,
    (bytes) => reserveStorageInTx(ctx.tenantId as string, bytes)
  );
  await txQuery(
    `INSERT INTO public.store (tenant_id, key, value, updated_at)
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT (tenant_id, key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [ctx.tenantId, key, JSON.stringify(normalizedValue)]
  );
}
