import type { PoolClient } from 'pg';
import { loadLocalEnvIfPresent } from './migrate';
import { createPool } from './pool';
import { prepareStorageRefsForSave } from '../services/storage/storageService';

export interface StorageMigrationSummary {
  tenantsScanned: number;
  rowsUpdated: number;
  remainingBase64Hits: number;
}

const BASE64_PATTERN = /data:(image|application\/pdf)[^"]*base64,/i;

interface JsonColumnTarget {
  table: string;
  pkCol: string;
  category: string;
  columns: string[];
  hasUpdatedAt: boolean;
}

const MIGRATION_TARGETS: readonly JsonColumnTarget[] = [
  { table: 'store', pkCol: 'key', category: 'branding', columns: ['value'], hasUpdatedAt: true },
  { table: 'users', pkCol: 'id', category: 'signatures', columns: ['data'], hasUpdatedAt: true },
  {
    table: 'letters',
    pkCol: 'id',
    category: 'letters',
    columns: ['sender_signature', 'sender_stamp', 'data'],
    hasUpdatedAt: true,
  },
  { table: 'estimates', pkCol: 'id', category: 'estimates', columns: ['attachments'], hasUpdatedAt: true },
  {
    table: 'work_orders',
    pkCol: 'id',
    category: 'work_orders',
    columns: ['items', 'attachments'],
    hasUpdatedAt: true,
  },
  {
    table: 'invoices',
    pkCol: 'id',
    category: 'invoices',
    columns: ['items', 'attachments', 'created_by'],
    hasUpdatedAt: true,
  },
  {
    table: 'deleted_invoices',
    pkCol: 'id',
    category: 'deleted_invoices',
    columns: ['items', 'attachments', 'created_by'],
    hasUpdatedAt: true,
  },
  {
    table: 'purchase_invoices',
    pkCol: 'id',
    category: 'purchases',
    columns: ['attachments', 'items'],
    hasUpdatedAt: true,
  },
  {
    table: 'shipping_orders',
    pkCol: 'id',
    category: 'shipping',
    columns: ['data'],
    hasUpdatedAt: true,
  },
  {
    table: 'audit_logs',
    pkCol: 'id',
    category: 'audit_logs',
    columns: ['data'],
    hasUpdatedAt: false,
  },
];

function containsBase64Payload(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return BASE64_PATTERN.test(val);
  try {
    return BASE64_PATTERN.test(JSON.stringify(val));
  } catch {
    return false;
  }
}

async function migrateTargetColumnRows(
  client: PoolClient,
  tenantId: string,
  target: JsonColumnTarget
): Promise<number> {
  let updated = 0;
  const colList = target.columns.join(', ');
  const whereAny = target.columns
    .map((c) => `${c}::text ~* 'data:(image|application/pdf)[^"]*base64,'`)
    .join(' OR ');

  const res = await client.query<Record<string, unknown>>(
    `SELECT ${target.pkCol}, ${colList}
     FROM public.${target.table}
     WHERE tenant_id = $1 AND (${whereAny})`,
    [tenantId]
  );

  for (const row of res.rows) {
    const pkVal = String(row[target.pkCol]);
    const assignments: string[] = [];
    const params: unknown[] = [tenantId, pkVal];

    for (const col of target.columns) {
      const rawColVal = row[col];
      if (!containsBase64Payload(rawColVal)) continue;

      const rowCat =
        target.table === 'store' && pkVal === 'shams_appSettings' ? 'branding' : target.category;
      const migratedVal = await prepareStorageRefsForSave(tenantId, rowCat, rawColVal);
      params.push(typeof rawColVal === 'string' ? migratedVal : JSON.stringify(migratedVal));
      const pIdx = params.length;
      const castSuffix = typeof rawColVal === 'string' ? '' : '::jsonb';
      assignments.push(`${col} = $${pIdx}${castSuffix}`);
    }

    if (assignments.length > 0) {
      if (target.hasUpdatedAt) assignments.push('updated_at = NOW()');
      await client.query(
        `UPDATE public.${target.table}
         SET ${assignments.join(', ')}
         WHERE tenant_id = $1 AND ${target.pkCol} = $2`,
        params
      );
      updated += 1;
    }
  }

  return updated;
}

async function countRemainingBase64(client: PoolClient): Promise<number> {
  let hits = 0;
  for (const target of MIGRATION_TARGETS) {
    const whereAny = target.columns
      .map((c) => `${c}::text ~* 'data:(image|application/pdf)[^"]*base64,'`)
      .join(' OR ');
    const cntRes = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM public.${target.table} WHERE ${whereAny}`
    );
    hits += cntRes.rows[0]?.cnt ?? 0;
  }
  return hits;
}

/**
 * Idempotently offloads all existing Base64 images/PDFs stored in PostgreSQL tables into
 * tenant-scoped object storage (`tenants/{tenantId}/...`), verifying 0 Base64 rows remain.
 */
export async function migrateStorageToS3(): Promise<StorageMigrationSummary> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = (process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL)?.trim();
  if (!migrationUrl) {
    throw new Error('[Storage Migrate] متغير MIGRATION_DATABASE_URL مفقود.');
  }

  const pool = createPool(migrationUrl);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const tenantsRes = await client.query<{ id: string; slug: string }>(
      'SELECT id, slug FROM public.tenants ORDER BY created_at ASC'
    );

    let rowsUpdated = 0;
    for (const t of tenantsRes.rows) {
      for (const target of MIGRATION_TARGETS) {
        const count = await migrateTargetColumnRows(client, t.id, target);
        if (count > 0) {
          console.log(
            `[Storage Migrate] Tenant ${t.slug} (${t.id}): ${target.table} -> migrated ${count} rows`
          );
          rowsUpdated += count;
        }
      }
    }

    const remainingBase64Hits = await countRemainingBase64(client);
    if (remainingBase64Hits > 0) {
      throw new Error(
        `[Storage Migrate] لا تزال توجد ${remainingBase64Hits} صفوف تحتوي على Base64 في PostgreSQL.`
      );
    }

    await client.query('COMMIT');
    console.log(
      `[Storage Migrate] PASSED: tenants=${tenantsRes.rows.length}, rowsUpdated=${rowsUpdated}, REMAINING_BASE64=${remainingBase64Hits}`
    );
    return {
      tenantsScanned: tenantsRes.rows.length,
      rowsUpdated,
      remainingBase64Hits,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function migrateStorageToS3CLI(): Promise<void> {
  try {
    await migrateStorageToS3();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Storage Migrate] Failed: ${msg}`);
    process.exitCode = 1;
  }
}
