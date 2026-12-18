import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { PoolClient } from 'pg';
import { createPool } from './pool';
import { loadLocalEnvIfPresent } from './migrate';
import { ensureDefaultTenantAndSeedCounters, type SeedTenantOptions } from './seedDefaultTenant';
import { TABLE_DEFINITIONS } from './repos/tableDefinitions';
import type { ApiRecord } from './repos/collectionMappings';
import {
  FINANCIAL_CHECK_RULES,
  normalizeLegacyAppSettings,
  normalizeSqliteRowForPg,
  parseStoreValue,
  remapLegacyStoreKey,
  serializeSqliteNormalizedRow,
  toMillisInt,
  type NormalizeSqliteOptions,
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
  tenantSlug: string;
  countersSeeded: Record<string, number>;
  tables: TableVerificationRow[];
}

export interface MigrateSqliteOptions {
  sqlitePath?: string;
  tenantSlug?: string;
  tenantName?: string;
  plan?: 'starter' | 'pro' | 'enterprise';
  status?: 'trial' | 'active';
  maxUsers?: number;
  usernameOverrides?: Record<string, string>;
}

function getCliArg(prefix: string): string | undefined {
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : undefined;
}

function parseUsernameMap(raw?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!raw) return map;
  for (const pair of raw.split(',')) {
    const idx = pair.indexOf(':');
    if (idx <= 0) continue;
    const from = pair.slice(0, idx).trim().toLowerCase();
    const to = pair.slice(idx + 1).trim();
    if (from && to) map[from] = to;
  }
  return map;
}

function resolveSqlitePath(explicitPath?: string): string {
  if (explicitPath?.trim()) return path.resolve(explicitPath.trim());
  const argPath = getCliArg('--sqlite-path=');
  if (argPath) return path.resolve(argPath);
  if (process.env.SQLITE_DB_PATH?.trim()) return path.resolve(process.env.SQLITE_DB_PATH.trim());
  return path.resolve(process.cwd(), 'electron', 'database', 'ShamsDatabase.sqlite');
}

function resolveCliOptions(input?: string | MigrateSqliteOptions): MigrateSqliteOptions {
  if (typeof input === 'string') {
    return { sqlitePath: input };
  }
  const opts: MigrateSqliteOptions = { ...(input ?? {}) };
  const cliPlan = getCliArg('--plan=');
  const cliStatus = getCliArg('--status=');
  const cliMaxUsers = getCliArg('--max-users=');
  const cliUsernameMap = getCliArg('--username-map=');

  if (!opts.tenantSlug) opts.tenantSlug = getCliArg('--tenant-slug=');
  if (!opts.tenantName) opts.tenantName = getCliArg('--tenant-name=');
  if (!opts.plan && (cliPlan === 'starter' || cliPlan === 'pro' || cliPlan === 'enterprise')) {
    opts.plan = cliPlan;
  }
  if (!opts.status && (cliStatus === 'trial' || cliStatus === 'active')) {
    opts.status = cliStatus;
  }
  if (opts.maxUsers === undefined && cliMaxUsers) {
    const n = Number.parseInt(cliMaxUsers, 10);
    if (Number.isFinite(n) && n > 0) opts.maxUsers = n;
  }
  if (!opts.usernameOverrides && cliUsernameMap) {
    opts.usernameOverrides = parseUsernameMap(cliUsernameMap);
  }
  return opts;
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
  sqliteRows: ApiRecord[],
  normalizeOpts?: NormalizeSqliteOptions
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

  const conflictTarget = '(tenant_id, id)';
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
    const normalized = await normalizeSqliteRowForPg(table, raw, normalizeOpts);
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
 * Migrates all 25 tables from a read-only SQLite database into PostgreSQL 17 idempotently
 * inside a single atomic transaction with full Row Count + 3-decimal Financial Sum verification.
 */
export async function migrateSqliteToPg(
  input?: string | MigrateSqliteOptions
): Promise<SqliteMigrationReport> {
  loadLocalEnvIfPresent(process.cwd());

  const opts = resolveCliOptions(input);
  const migrationUrl = (process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL)?.trim();
  if (!migrationUrl) {
    throw new Error('[SQLite->PG] متغير البيئة MIGRATION_DATABASE_URL مفقود.');
  }

  const sqlitePath = resolveSqlitePath(opts.sqlitePath);
  console.log(`[SQLite->PG] Reading SQLite (readonly: true): ${sqlitePath}`);
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`[SQLite->PG] ملف قاعدة SQLite غير موجود: ${sqlitePath}`);
  }

  const sqliteDb = new DatabaseSync(sqlitePath, { readOnly: true });
  const pgPool = createPool(migrationUrl);
  const pgClient = await pgPool.connect();

  try {
    const existingTables = getExistingSqliteTables(sqliteDb);
    const rawStoreRows = existingTables.has('store')
      ? (sqliteDb.prepare('SELECT key, value FROM store').all() as Array<{ key: string; value: unknown }>)
      : [];

    const normalizedStoreMap = new Map<string, unknown>();
    for (const sRow of rawStoreRows) {
      const mappedKey = remapLegacyStoreKey(String(sRow.key));
      let parsedVal = parseStoreValue(sRow.value);
      if (mappedKey === 'shams_appSettings') {
        parsedVal = normalizeLegacyAppSettings(parsedVal);
      }
      normalizedStoreMap.set(mappedKey, parsedVal ?? null);
    }

    const parsedCounters = normalizedStoreMap.get('shams_idCounters');
    const appSettingsObj = normalizedStoreMap.get('shams_appSettings') as
      | Record<string, unknown>
      | undefined;

    const derivedTenantName =
      opts.tenantName ||
      (opts.tenantSlug && opts.tenantSlug !== 'shams' && typeof appSettingsObj?.companyNameAr === 'string'
        ? appSettingsObj.companyNameAr.replace(/\s+/g, ' ').trim()
        : undefined);

    const seedOptions: SeedTenantOptions | undefined =
      opts.tenantSlug || opts.tenantName || opts.plan || opts.status || opts.maxUsers !== undefined
        ? {
            slug: opts.tenantSlug,
            name: derivedTenantName,
            plan: opts.plan,
            status: opts.status,
            maxUsers: opts.maxUsers,
            settings:
              appSettingsObj && typeof appSettingsObj === 'object'
                ? {
                    currency: appSettingsObj.currency ?? 'د.ل',
                    invoicePrefix: appSettingsObj.invoicePrefix ?? 'Ref',
                    companyNameEn:
                      typeof appSettingsObj.companyNameEn === 'string'
                        ? appSettingsObj.companyNameEn.replace(/\s+/g, ' ').trim()
                        : undefined,
                  }
                : undefined,
            onboardingCompleted: true,
          }
        : undefined;

    const normalizeOpts: NormalizeSqliteOptions | undefined = opts.usernameOverrides
      ? { usernameOverrides: opts.usernameOverrides }
      : undefined;

    await pgClient.query('BEGIN');

    try {
      const seedRes = await ensureDefaultTenantAndSeedCounters(
        pgClient,
        parsedCounters,
        seedOptions
      );
      const { tenantId, slug: tenantSlug } = seedRes;
      const reportRows: TableVerificationRow[] = [];

      // 1. Migrate `store` (key-value table with legacy key/header normalization)
      const storeEntries = Array.from(normalizedStoreMap.entries());
      for (const [storeKey, storeVal] of storeEntries) {
        await pgClient.query(
          `INSERT INTO public.store (tenant_id, key, value, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (tenant_id, key)
           DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [tenantId, storeKey, JSON.stringify(storeVal ?? null)]
        );
      }
      reportRows.push(
        await verifyTableIntegrity(
          pgClient,
          'store',
          tenantId,
          storeEntries.map(([key, value]) => ({ key, value }))
        )
      );

      // 2. Migrate all 24 operational collections and audit Row Counts + Financial Sums
      for (const table of Object.keys(TABLE_DEFINITIONS)) {
        const sqliteRows = existingTables.has(table)
          ? (sqliteDb.prepare(`SELECT * FROM ${table}`).all() as ApiRecord[])
          : [];
        await upsertOperationalTableRows(pgClient, table, tenantId, sqliteRows, normalizeOpts);
        reportRows.push(await verifyTableIntegrity(pgClient, table, tenantId, sqliteRows));
      }

      // Ensure tenant has a designated owner user (required by 005 owner guard)
      await pgClient.query(
        `UPDATE public.users AS u
         SET is_owner = TRUE, updated_at = NOW()
         WHERE u.uid = (
           SELECT u2.uid FROM public.users u2
           WHERE u2.tenant_id = $1 AND u2.role = 'admin' AND u2.is_active = TRUE
           ORDER BY (u2.id = 'admin-root') DESC, u2.created_at ASC, u2.id ASC
           LIMIT 1
         )
         AND NOT EXISTS (
           SELECT 1 FROM public.users u3 WHERE u3.tenant_id = $1 AND u3.is_owner = TRUE
         )`,
        [tenantId]
      );

      // 3. Re-sync counters after migrated document rows exist so GREATEST covers max document seq
      const finalSeed = await ensureDefaultTenantAndSeedCounters(
        pgClient,
        parsedCounters,
        seedOptions
      );

      // Keep store.shams_idCounters aligned with tenant_counters (next seq = lastIssued + 1)
      const syncedStoreCounters: Record<string, number> = {
        ...(typeof parsedCounters === 'object' && parsedCounters !== null
          ? (parsedCounters as Record<string, number>)
          : {}),
      };
      for (const [k, lastIssued] of Object.entries(finalSeed.countersSeeded)) {
        const currentNext = Number.parseInt(String(syncedStoreCounters[k] ?? 1), 10) || 1;
        syncedStoreCounters[k] = Math.max(currentNext, lastIssued + 1);
      }
      await pgClient.query(
        `INSERT INTO public.store (tenant_id, key, value, updated_at)
         VALUES ($1, 'shams_idCounters', $2::jsonb, NOW())
         ON CONFLICT (tenant_id, key)
         DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [tenantId, JSON.stringify(syncedStoreCounters)]
      );

      await pgClient.query('COMMIT');

      return {
        sqlitePath,
        tenantId,
        tenantSlug,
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
    console.log(
      `[SQLite->PG] Migration COMMITTED cleanly for tenant "${report.tenantSlug}" (${report.tenantId}).`
    );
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
