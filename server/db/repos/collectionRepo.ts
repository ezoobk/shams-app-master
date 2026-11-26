import bcrypt from 'bcrypt';
import { requireTenantContext, txQuery } from '../tenantContext';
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
import type { TableDef } from './tableDefinitions';

const MAX_PAGE_LIMIT = 200;
const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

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
  return res.rows.map((r) => pgRowToApi(def.table, r, true));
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

  return {
    items: rowsRes.rows.map((r) => pgRowToApi(def.table, r, true)),
    total,
    page,
    limit,
    totalPages: total === 0 ? 1 : Math.ceil(total / limit),
  };
}

export async function getById(table: string, id: string): Promise<ApiRecord | null> {
  const def = assertValidTable(table);
  const cleanId = table === 'estimates' ? String(id).replace(/\.0$/, '') : String(id);
  const res = await txQuery<ApiRecord>(`SELECT * FROM public.${def.table} WHERE id = $1 LIMIT 1`, [
    cleanId,
  ]);
  if (res.rowCount === 0) return null;
  return pgRowToApi(def.table, res.rows[0], false);
}

export async function getEstimateAttachments(id: string): Promise<unknown[] | null> {
  const cleanId = String(id).replace(/\.0$/, '');
  const res = await txQuery<{ attachments: unknown }>(
    'SELECT attachments FROM public.estimates WHERE id = $1 OR id = $2 LIMIT 1',
    [cleanId, `${cleanId}.0`]
  );
  if (res.rowCount === 0) return null;
  return Array.isArray(res.rows[0]?.attachments) ? res.rows[0].attachments : [];
}

async function mergeMissingEstimateAttachments(id: string, incoming: unknown): Promise<unknown> {
  if (
    !Array.isArray(incoming) ||
    !incoming.some((a) => typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data)
  ) {
    return incoming;
  }
  const existing = await getEstimateAttachments(id);
  if (!existing) return incoming;

  const byName = new Map<string, ApiRecord>();
  for (const a of existing) {
    if (typeof a === 'object' && a !== null && typeof (a as ApiRecord).name === 'string') {
      byName.set((a as ApiRecord).name as string, a as ApiRecord);
    }
  }
  return incoming.map((a) => {
    if (typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data) {
      const match = byName.get(String((a as ApiRecord).name ?? ''));
      if (match) return match;
    }
    return a;
  });
}

async function mergeMissingWorkOrderAttachments(id: string, incomingItems: unknown): Promise<unknown> {
  if (!Array.isArray(incomingItems)) return incomingItems;
  const needsMerge = incomingItems.some(
    (it) =>
      typeof it === 'object' &&
      it !== null &&
      Array.isArray((it as ApiRecord).attachments) &&
      ((it as ApiRecord).attachments as unknown[]).some(
        (a) => typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data
      )
  );
  if (!needsMerge) return incomingItems;

  const existing = await getById('work_orders', id);
  const existingItems = existing && Array.isArray(existing.items) ? existing.items : [];
  if (existingItems.length === 0) return incomingItems;

  const byItemKey = new Map<string, ApiRecord>();
  for (const it of existingItems) {
    if (typeof it === 'object' && it !== null) {
      const rec = it as ApiRecord;
      const key = String(rec.serialNumber ?? rec.id ?? '');
      if (key) byItemKey.set(key, rec);
    }
  }

  return incomingItems.map((it) => {
    if (typeof it !== 'object' || it === null) return it;
    const rec = it as ApiRecord;
    if (!Array.isArray(rec.attachments)) return it;
    const match = byItemKey.get(String(rec.serialNumber ?? rec.id ?? ''));
    if (!match || !Array.isArray(match.attachments)) return it;

    const byAttName = new Map<string, ApiRecord>();
    for (const att of match.attachments) {
      if (typeof att === 'object' && att !== null && typeof (att as ApiRecord).name === 'string') {
        byAttName.set((att as ApiRecord).name as string, att as ApiRecord);
      }
    }
    const mergedAtts = rec.attachments.map((att) => {
      if (typeof att === 'object' && att !== null && (att as ApiRecord).hasData && !(att as ApiRecord).data) {
        return byAttName.get(String((att as ApiRecord).name ?? '')) ?? att;
      }
      return att;
    });
    return { ...rec, attachments: mergedAtts };
  });
}

async function prepareItemForUpsert(def: TableDef, item: ApiRecord): Promise<ApiRecord> {
  const prepared: ApiRecord = { ...item };

  if (def.table === 'estimates') {
    const cleanId = String(prepared.id ?? '').replace(/\.0$/, '');
    prepared.id = cleanId;
    prepared.attachments = await mergeMissingEstimateAttachments(cleanId, prepared.attachments);
  } else if (def.table === 'work_orders') {
    prepared.items = await mergeMissingWorkOrderAttachments(String(prepared.id ?? ''), prepared.items);
  } else if (def.table === 'letters') {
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
    prepared.logDate = prepared.logDate || cleanDateInput(checkRaw) || new Date().toISOString().slice(0, 10);
  } else if (def.table === 'users') {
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
      prepared.passwordHash =
        existing.rows[0]?.password_hash || (await bcrypt.hash('shams123', 12));
    }
    const { password: _pw, passwordHash: _ph, password_hash: _ph2, ...safeExtra } = prepared;
    prepared.data = safeExtra;
  }

  return ensureRequiredColumnsForUpsert(def.table, prepared);
}

export async function upsertCollection(table: string, items: ApiRecord[]): Promise<void> {
  const def = assertValidTable(table);
  if (!Array.isArray(items) || items.length === 0) return;

  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[Repo] يتطلب الإدراج/التحديث وجود tenantId نشط في الجلسة.');
  }

  const pgCols = def.columns.map((c) => c.pgCol);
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
  `;

  for (const rawItem of items) {
    const prepared = await prepareItemForUpsert(def, rawItem);
    const values: unknown[] = [
      ctx.tenantId,
      ...def.columns.map((col) => serializePgInput(prepared[col.apiKey], col)),
    ];
    await txQuery(sql, values);
  }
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
  return res.rowCount && res.rows[0] ? res.rows[0].value : null;
}

export async function setStoreObject(key: string, value: unknown): Promise<void> {
  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[Repo] يتطلب حفظ store وجود tenantId نشط في الجلسة.');
  }
  await txQuery(
    `INSERT INTO public.store (tenant_id, key, value, updated_at)
     VALUES ($1, $2, $3::jsonb, NOW())
     ON CONFLICT (tenant_id, key)
     DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [ctx.tenantId, key, JSON.stringify(value ?? null)]
  );
}
