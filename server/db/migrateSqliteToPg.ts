import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { PoolClient } from 'pg';
import { createPool } from './pool';
import { loadLocalEnvIfPresent } from './migrate';
import { ensureDefaultTenantAndSeedCounters } from './seedDefaultTenant';
import { TABLE_DEFINITIONS } from './repos/tableDefinitions';
import type { ApiRecord } from './repos/collectionMappings';
import {
  FINANCIAL_CHECK_RULES,
  normalizeSqliteRowForPg,
  parseStoreValue,
  serializeSqliteNormalizedRow,
  toMillisInt,
} from './sqliteMappers';

export interface TableVerificationRow {
  table: string;
  sqliteCount: number;
  pgCount: number;
  sumsVerified: string[];
}

export interface SqliteMigrationReport {
  sqlitePath: string;
  tenantId: string;
  countersSeeded: Record<string, number>;
  tables: TableVerificationRow[];
}

function resolveSqlitePath(explicitPath?: string): string {
  if (explicitPath?.trim()) return path.resolve(explicitPath.trim());
  const argPath = process.argv.find((a) => a.startsWith('--sqlite-path='))?.split('=')[1];
  if (argPath?.trim()) return path.resolve(argPath.trim());
  if (process.env.SQLITE_DB_PATH?.trim()) return path.resolve(process.env.SQLITE_DB_PATH.trim());
  return path.resolve(process.cwd(), 'electron', 'database', 'ShamsDatabase.sqlite');
}

function getExistingSqliteTables(sqliteDb: DatabaseSync): Set<string> {
  const rows = sqliteDb
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

async function upsertOperationalTableRows(
  pgClient: PoolClient,
  table: string,
  tenantId: string,
  sqliteRows: ApiRecord[]
): Promise<void> {
  const def = TABLE_DEFINITIONS[table];
  if (!def || sqliteRows.length === 0) return;

  const pgCols = def.columns.map((c) => c.pgCol);
  const insertCols = ['tenant_id', ...pgCols].join(', ');
  const placeholders = ['tenant_id', ...pgCols].map((_, idx) => `$${idx + 1}`).join(', ');
  const updateAssignments = pgCols
    .filter((col) => col !== 'id')
    .map((col) => `${col} = EXCLUDED.${col}`)
    .join(', ');

  const conflictTarget = table === 'users' ? '(tenant_id, id)' : '(tenant_id, id)';
  const hasUpdatedAt = table !== 'audit_logs' && table !== 'hr_attendance_logs';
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

  for (const raw of sqliteRows) {
    const normalized = await normalizeSqliteRowForPg(table, raw);
    const params = serializeSqliteNormalizedRow(table, tenantId, normalized);
    await pgClient.query(sql, params);
  }
}

async function verifyTableIntegrity(
  pgClient: PoolClient,
  table: string,
  tenantId: string,
  sqliteRows: ApiRecord[]
): Promise<TableVerificationRow> {
  const sqliteCount = sqliteRows.length;
  const pgCountRes = await pgClient.query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM public.${table} WHERE tenant_id = $1`,
    [tenantId]
  );
  const pgCount = pgCountRes.rows[0]?.cnt ?? 0;

  if (pgCount !== sqliteCount) {
    throw new Error(
      `[Integrity Failure] عدم تطابق عدد الصفوف في جدول "${table}": SQLite=${sqliteCount}, PostgreSQL=${pgCount}`
    );
  }

  const sumsVerified: string[] = [];
  const rules = FINANCIAL_CHECK_RULES[table] || [];
  for (const rule of rules) {
    let sqliteSumMillis = 0;
    for (const r of sqliteRows) {
      sqliteSumMillis += toMillisInt(r[rule.sqliteCol]);
    }

    const pgSumRes = await pgClient.query<{ total_val: string }>(
      `SELECT COALESCE(SUM(${rule.pgCol}), 0)::text AS total_val FROM public.${table} WHERE tenant_id = $1`,
      [tenantId]
    );
    const pgSumMillis = toMillisInt(pgSumRes.rows[0]?.total_val ?? '0');

    if (pgSumMillis !== sqliteSumMillis) {
      throw new Error(
        `[Financial Sum Failure] عدم تطابق مجموع "${table}.${rule.pgCol}": SQLite=${(sqliteSumMillis / 1000).toFixed(3)}, PostgreSQL=${(pgSumMillis / 1000).toFixed(3)}`
      );
    }
    sumsVerified.push(`${rule.label}=${(pgSumMillis / 1000).toFixed(3)}`);
  }

  return { table, sqliteCount, pgCount, sumsVerified };
}

/**
 * Migrates all 25 tables from a read-only SQLite ShamsDatabase into PostgreSQL 17 idempotently
 * inside a single atomic transaction with full Row Count + 3-decimal Financial Sum verification.
 */
export async function migrateSqliteToPg(explicitSqlitePath?: string): Promise<SqliteMigrationReport> {
  loadLocalEnvIfPresent(process.cwd());

  const migrationUrl = (process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL)?.trim();
  if (!migrationUrl) {
    throw new Error('[SQLite->PG] متغير البيئة MIGRATION_DATABASE_URL مفقود.');
  }

  const sqlitePath = resolveSqlitePath(explicitSqlitePath);
  console.log(`[SQLite->PG] Reading SQLite (readonly: true): ${sqlitePath}`);
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`[SQLite->PG] ملف قاعدة SQLite غير موجود: ${sqlitePath}`);
  }

  const sqliteDb = new DatabaseSync(sqlitePath, { readOnly: true });
  const pgPool = createPool(migrationUrl);
  const pgClient = await pgPool.connect();

  try {
    const existingTables = getExistingSqliteTables(sqliteDb);
    const storeRows = existingTables.has('store')
      ? (sqliteDb.prepare('SELECT key, value FROM store').all() as Array<{ key: string; value: unknown }>)
      : [];
    const countersStoreEntry = storeRows.find((r) => r.key === 'shams_idCounters');
    const parsedCounters = countersStoreEntry ? parseStoreValue(countersStoreEntry.value) : undefined;

    await pgClient.query('BEGIN');

    try {
      const seedRes = await ensureDefaultTenantAndSeedCounters(pgClient, parsedCounters);
      const { tenantId } = seedRes;
      const reportRows: TableVerificationRow[] = [];

      // 1. Migrate `store` (key-value table)
      for (const sRow of storeRows) {
        const parsedVal = parseStoreValue(sRow.value);
        await pgClient.query(
          `INSERT INTO public.store (tenant_id, key, value, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (tenant_id, key)
           DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [tenantId, String(sRow.key), JSON.stringify(parsedVal ?? null)]
        );
      }
      reportRows.push(await verifyTableIntegrity(pgClient, 'store', tenantId, storeRows));

      // 2. Migrate all 24 operational collections and audit Row Counts + Financial Sums
      for (const table of Object.keys(TABLE_DEFINITIONS)) {
        const sqliteRows = existingTables.has(table)
          ? (sqliteDb.prepare(`SELECT * FROM ${table}`).all() as ApiRecord[])
          : [];
        await upsertOperationalTableRows(pgClient, table, tenantId, sqliteRows);
        reportRows.push(await verifyTableIntegrity(pgClient, table, tenantId, sqliteRows));
      }

      // 3. Re-sync counters after migrated document rows exist so GREATEST covers max document seq
      const finalSeed = await ensureDefaultTenantAndSeedCounters(pgClient, parsedCounters);
      await pgClient.query('COMMIT');

      return {
        sqlitePath,
        tenantId,
        countersSeeded: finalSeed.countersSeeded,
        tables: reportRows,
      };
    } catch (err) {
      await pgClient.query('ROLLBACK');
      throw err;
    }
  } finally {
    pgClient.release();
    await pgPool.end();
    sqliteDb.close();
  }
}

export async function migrateSqliteToPgCLI(): Promise<void> {
  try {
    const report = await migrateSqliteToPg();
    console.log(`[SQLite->PG] Migration COMMITTED cleanly for tenant ${report.tenantId}.`);
    console.log('[SQLite->PG] Counters:', JSON.stringify(report.countersSeeded));
    for (const row of report.tables) {
      const sumNote = row.sumsVerified.length > 0 ? ` | Sums: ${row.sumsVerified.join(', ')}` : '';
      console.log(`  - ${row.table}: SQLite=${row.sqliteCount} | PG=${row.pgCount}${sumNote}`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[SQLite->PG] Migration FAILED (Rolled Back): ${msg}`);
    process.exitCode = 1;
  }
}
