import fs from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { createPool } from './pool';

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
  totalFiles: number;
  passwordSynced: boolean;
}

/**
 * Loads missing environment variables from a local `.env` file when running CLI tools.
 */
export function loadLocalEnvIfPresent(rootDir: string = process.cwd()): void {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

/**
 * Ensures the target PostgreSQL database exists by inspecting the maintenance database first.
 */
async function ensureDatabaseExists(connectionUrl: string): Promise<void> {
  const parsed = new URL(connectionUrl);
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!dbName) {
    throw new Error('[DB Migrate] اسم قاعدة البيانات مفقود في رابط الاتصال.');
  }
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`[DB Migrate] اسم قاعدة البيانات غير صالح: ${dbName}`);
  }

  const maintenanceUrl = new URL(connectionUrl);
  maintenanceUrl.pathname = '/postgres';

  const maintenancePool = createPool(maintenanceUrl.toString());
  try {
    const res = await maintenancePool.query<{ exists: number }>(
      'SELECT 1 AS exists FROM pg_database WHERE datname = $1',
      [dbName]
    );
    if (res.rowCount === 0) {
      await maintenancePool.query(`CREATE DATABASE "${dbName}" ENCODING 'UTF8'`);
      console.log(`[DB Migrate] Created database "${dbName}".`);
    }
  } finally {
    await maintenancePool.end();
  }
}

/**
 * Safely sets or updates the `shams_app` password from `APP_DB_PASSWORD` without any literals in SQL files.
 */
async function syncAppRolePassword(client: PoolClient, appPassword: string | undefined): Promise<boolean> {
  const trimmed = appPassword?.trim();
  const roleRes = await client.query<{ exists: number }>(
    "SELECT 1 AS exists FROM pg_roles WHERE rolname = 'shams_app'"
  );
  if (roleRes.rowCount === 0) {
    return false;
  }

  if (!trimmed) {
    console.warn('[DB Migrate] APP_DB_PASSWORD غير مضبوط؛ تم الإبقاء على كلمة مرور shams_app الحالية.');
    return false;
  }

  await client.query('BEGIN');
  try {
    await client.query("SELECT set_config('app.pending_shams_password', $1, true)", [trimmed]);
    await client.query(`
      DO $$
      DECLARE
        pwd TEXT := current_setting('app.pending_shams_password', true);
      BEGIN
        IF pwd IS NOT NULL AND pwd <> '' THEN
          EXECUTE format('ALTER ROLE shams_app WITH PASSWORD %L', pwd);
        END IF;
      END $$;
    `);
    await client.query("SELECT set_config('app.pending_shams_password', '', true)");
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

/**
 * Runs all pending `.sql` migrations inside `server/db/migrations` in order.
 * Connects via MIGRATION_DATABASE_URL (fallback: DATABASE_URL).
 */
export async function runMigrations(migrationsDir?: string): Promise<MigrationRunResult> {
  const rootDir = process.cwd();
  loadLocalEnvIfPresent(rootDir);

  const migrationUrl = (
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_MIGRATION_URL ??
    process.env.DATABASE_URL
  )?.trim();
  if (!migrationUrl) {
    throw new Error(
      '[DB Migrate] متغيرا البيئة MIGRATION_DATABASE_URL و DATABASE_URL مفقودان. يرجى ضبطهما في .env.'
    );
  }

  const targetDir = migrationsDir || path.join(rootDir, 'server', 'db', 'migrations');
  if (!fs.existsSync(targetDir)) {
    throw new Error(`[DB Migrate] مجلد الترحيلات غير موجود: ${targetDir}`);
  }

  const sqlFiles = fs
    .readdirSync(targetDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  await ensureDatabaseExists(migrationUrl);

  const migrationPool = createPool(migrationUrl);
  const client = await migrationPool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existingRows = await client.query<{ filename: string }>(
      'SELECT filename FROM _migrations ORDER BY id ASC'
    );
    const appliedSet = new Set(existingRows.rows.map((r) => r.filename));

    for (const filename of sqlFiles) {
      if (appliedSet.has(filename)) {
        skipped.push(filename);
        continue;
      }

      const fullPath = path.join(targetDir, filename);
      const sqlContent = fs.readFileSync(fullPath, 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sqlContent);
        await client.query('INSERT INTO _migrations (filename) VALUES ($1)', [filename]);
        await client.query('COMMIT');
        applied.push(filename);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    const passwordSynced = await syncAppRolePassword(client, process.env.APP_DB_PASSWORD);
    return { applied, skipped, totalFiles: sqlFiles.length, passwordSynced };
  } finally {
    client.release();
    await migrationPool.end();
  }
}

/**
 * CLI entry point used by `npm run db:migrate`.
 */
export async function runMigrationsCLI(): Promise<void> {
  try {
    const res = await runMigrations();
    console.log(
      `[DB Migrate] Completed. Applied: ${res.applied.length} (${res.applied.join(', ') || 'none'}), Skipped: ${res.skipped.length}, AppPasswordSynced: ${res.passwordSynced}`
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[DB Migrate] Failed: ${message}`);
    process.exitCode = 1;
  }
}
