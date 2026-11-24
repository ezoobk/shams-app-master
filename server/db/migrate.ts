import fs from 'node:fs';
import path from 'node:path';
import { getClient, closePool } from './pool';

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
  totalFiles: number;
}

/**
 * Loads missing environment variables from a local `.env` file when running CLI tools.
 */
function loadLocalEnvIfPresent(rootDir: string): void {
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
 * Runs all pending `.sql` migrations inside `server/db/migrations` in order.
 * Safe and idempotent across repeated invocations.
 */
export async function runMigrations(migrationsDir?: string): Promise<MigrationRunResult> {
  const rootDir = process.cwd();
  loadLocalEnvIfPresent(rootDir);

  const targetDir = migrationsDir || path.join(rootDir, 'server', 'db', 'migrations');
  if (!fs.existsSync(targetDir)) {
    throw new Error(`[DB Migrate] مجلد الترحيلات غير موجود: ${targetDir}`);
  }

  const sqlFiles = fs
    .readdirSync(targetDir)
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const client = await getClient();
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

    return { applied, skipped, totalFiles: sqlFiles.length };
  } finally {
    client.release();
  }
}

/**
 * CLI entry point used by `npm run db:migrate`.
 */
export async function runMigrationsCLI(): Promise<void> {
  try {
    const res = await runMigrations();
    console.log(
      `[DB Migrate] Completed. Applied: ${res.applied.length} (${res.applied.join(', ') || 'none'}), Skipped: ${res.skipped.length}`
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[DB Migrate] Failed: ${message}`);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
