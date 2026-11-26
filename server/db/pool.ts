import pg, { type PoolClient, type PoolConfig, type QueryResult, type QueryResultRow } from 'pg';

const { Pool, types } = pg;

// Preserve PostgreSQL DATE (OID 1082) as raw 'YYYY-MM-DD' strings to prevent timezone shift
types.setTypeParser(1082, (val: string) => val);

let poolInstance: InstanceType<typeof Pool> | null = null;

function buildPoolConfig(connectionStringOverride?: string): PoolConfig {
  const connectionString = (connectionStringOverride ?? process.env.DATABASE_URL)?.trim();
  if (!connectionString) {
    throw new Error(
      '[DB] متغير البيئة DATABASE_URL مفقود. يرجى ضبطه في .env (مثال: postgresql://shams_app:password@127.0.0.1:5432/shams_saas).'
    );
  }

  const max = Number.parseInt(process.env.PG_POOL_MAX || '20', 10);
  const idleTimeoutMillis = Number.parseInt(process.env.PG_IDLE_TIMEOUT_MS || '30000', 10);
  const connectionTimeoutMillis = Number.parseInt(process.env.PG_CONN_TIMEOUT_MS || '5000', 10);

  return {
    connectionString,
    max: Number.isFinite(max) && max > 0 ? max : 20,
    idleTimeoutMillis: Number.isFinite(idleTimeoutMillis) && idleTimeoutMillis > 0 ? idleTimeoutMillis : 30000,
    connectionTimeoutMillis: Number.isFinite(connectionTimeoutMillis) && connectionTimeoutMillis > 0 ? connectionTimeoutMillis : 5000,
    ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  };
}

/**
 * Creates a standalone PostgreSQL Pool (used by migration/verification tooling or custom callers).
 */
export function createPool(connectionStringOverride?: string): InstanceType<typeof Pool> {
  const pool = new Pool(buildPoolConfig(connectionStringOverride));
  pool.on('error', (err: Error) => {
    console.error('[DB] Unexpected PostgreSQL idle client error:', err.message);
  });
  return pool;
}

/**
 * Returns the singleton PostgreSQL connection pool bound to DATABASE_URL.
 */
export function getPool(): InstanceType<typeof Pool> {
  if (!poolInstance) {
    poolInstance = createPool();
  }
  return poolInstance;
}

/**
 * Executes a parameterized query against the shared PostgreSQL pool.
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params?: ReadonlyArray<unknown>
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(sql, params ? [...params] : undefined);
}

/**
 * Borrows a dedicated client from the pool for transactional operations.
 */
export async function getClient(): Promise<PoolClient> {
  return getPool().connect();
}

/**
 * Gracefully closes the singleton pool and resets internal state.
 */
export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}

/**
 * Returns non-sensitive live connection pool counters for super-admin diagnostics.
 */
export function getPoolStats(): { totalCount: number; idleCount: number; waitingCount: number } {
  if (!poolInstance) {
    return { totalCount: 0, idleCount: 0, waitingCount: 0 };
  }
  return {
    totalCount: poolInstance.totalCount,
    idleCount: poolInstance.idleCount,
    waitingCount: poolInstance.waitingCount,
  };
}
