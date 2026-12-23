import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { getPool } from './pool';

export interface TenantContextData {
  tenantId: string | null;
  isSuperAdmin: boolean;
  userId: string;
  role: string;
  client?: PoolClient;
}

export interface TxPoolLike {
  connect: () => Promise<PoolClient>;
}

export interface RunInTenantTxOptions {
  context?: TenantContextData;
  req?: Request;
  pool?: TxPoolLike;
}

export class TenantContextError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = 'TenantContextError';
    this.statusCode = statusCode;
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

const tenantAls = new AsyncLocalStorage<TenantContextData>();

/**
 * Binds an authenticated tenant context into AsyncLocalStorage without reserving a DB connection.
 */
export function runWithTenantContext<T>(ctx: TenantContextData, fn: () => T): T {
  return tenantAls.run(ctx, fn);
}

/**
 * Returns the active tenant context if called inside middleware or a transaction scope.
 */
export function getTenantContext(): TenantContextData | undefined {
  return tenantAls.getStore();
}

/**
 * Returns the active tenant context or fails closed with 403.
 */
export function requireTenantContext(): TenantContextData {
  const ctx = tenantAls.getStore();
  if (!ctx) {
    throw new TenantContextError(
      '[TenantContext] سياق المستأجر غير متاح في هذا المسار (Fail-Closed).',
      403
    );
  }
  return ctx;
}

/**
 * Returns the active PostgreSQL transaction client or fails closed if outside `runInTenantTransaction`.
 */
export function getActiveTxClient(): PoolClient {
  const ctx = tenantAls.getStore();
  if (!ctx || !ctx.client) {
    throw new TenantContextError(
      '[DB Tx] لا توجد معاملة مستأجر نشطة في السياق الحالي (Fail-Closed: يُمنع الاستعلام خارج المعاملة).',
      500
    );
  }
  return ctx.client;
}

/**
 * Executes a parameterized query using the active RLS-scoped transaction client.
 * Fails closed if invoked outside an active tenant transaction.
 */
export async function txQuery<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params?: ReadonlyArray<unknown>
): Promise<QueryResult<T>> {
  const client = getActiveTxClient();
  return client.query<T>(sql, params ? [...params] : undefined);
}

/**
 * Runs `fn` with the platform context switched on for the active transaction, for a platform admin saving
 * their own `users` row (RLS refuses it otherwise). No effect for anyone else.
 */
export async function withOwnPlatformAccountInTx<T>(fn: () => Promise<T>): Promise<T> {
  const ctx = requireTenantContext();
  if (ctx.role !== 'super_admin' || ctx.isSuperAdmin) return fn();
  await txQuery("SELECT set_config('app.is_super_admin', 'true', true)");
  // On failure the transaction rolls back, and the transaction-local setting goes with it.
  const result = await fn();
  await txQuery("SELECT set_config('app.is_super_admin', 'false', true)");
  return result;
}

function validateTenantContext(ctx: TenantContextData | undefined): TenantContextData {
  if (!ctx) {
    throw new TenantContextError(
      '[TenantTx] معرّف المستأجر الموثّق مفقود من السياق (403).',
      403
    );
  }
  if (ctx.isSuperAdmin) {
    if (ctx.tenantId !== null && !isValidUuid(ctx.tenantId)) {
      throw new TenantContextError('[TenantTx] صيغة tenantId غير صالحة لحساب المدير العام.', 403);
    }
    return ctx;
  }
  // A platform admin without a company: RLS matches no row, so company pages are empty instead of an error.
  if (ctx.role === 'super_admin' && ctx.tenantId === null) {
    return ctx;
  }
  if (!isValidUuid(ctx.tenantId)) {
    throw new TenantContextError(
      '[TenantTx] معرّف المستأجر (tenantId) مفقود أو غير صالح (403).',
      403
    );
  }
  return ctx;
}

/**
 * Opens an isolated PostgreSQL transaction on the `shams_app` pool, binds session RLS GUCs
 * (`app.current_tenant` & `app.is_super_admin`), runs `fn`, and guarantees COMMIT before resolution
 * or ROLLBACK (destroying the client if ROLLBACK itself fails).
 */
export async function runInTenantTransaction<T>(
  fn: (client: PoolClient, ctx: TenantContextData) => Promise<T>,
  options?: RunInTenantTxOptions
): Promise<T> {
  const resolvedCtx = validateTenantContext(
    options?.context ?? options?.req?.tenantContext ?? tenantAls.getStore()
  );
  const req = options?.req;
  const pool = options?.pool ?? getPool();

  const client = await pool.connect();
  let released = false;

  const safeRelease = (releaseErr?: Error): void => {
    if (released) return;
    released = true;
    client.release(releaseErr);
  };

  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_tenant', $1, true)", [
      resolvedCtx.tenantId ?? '',
    ]);
    await client.query("SELECT set_config('app.is_super_admin', $1, true)", [
      resolvedCtx.isSuperAdmin ? 'true' : 'false',
    ]);

    const txCtx: TenantContextData = {
      ...resolvedCtx,
      client,
    };

    if (req) {
      req.tenantContext = txCtx;
      req.dbTx = client;
    }

    const result = await tenantAls.run(txCtx, () => fn(client, txCtx));
    await client.query('COMMIT');
    return result;
  } catch (err: unknown) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr: unknown) {
      const destroyErr =
        rollbackErr instanceof Error ? rollbackErr : new Error(String(rollbackErr));
      safeRelease(destroyErr);
      throw err;
    }
    throw err;
  } finally {
    if (req) {
      req.dbTx = undefined;
      req.tenantContext = resolvedCtx;
    }
    safeRelease();
  }
}

export type TenantRouteHandler = (req: Request, res: Response) => Promise<void> | void;

interface DeferredResponsePayload {
  kind: 'json' | 'send';
  body: unknown;
}

/**
 * Wraps an Express route handler so PostgreSQL `COMMIT` completes strictly BEFORE
 * buffered HTTP body emission (`res.json` / `res.send`), avoiding post-response commit races.
 */
export function withTenantTransaction(handler: TenantRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    let deferred: DeferredResponsePayload | null = null;
    const origJson: Response['json'] = res.json.bind(res);
    const origSend: Response['send'] = res.send.bind(res);

    const restoreResponseMethods = (): void => {
      res.json = origJson;
      res.send = origSend;
    };

    res.json = (body?: unknown): Response => {
      deferred = { kind: 'json', body };
      return res;
    };

    res.send = (body?: unknown): Response => {
      if (deferred) {
        return origSend(body);
      }
      deferred = { kind: 'send', body };
      return res;
    };

    void runInTenantTransaction(
      async () => {
        await handler(req, res);
      },
      { req }
    )
      .then(() => {
        restoreResponseMethods();
        if (deferred && !res.headersSent) {
          if (deferred.kind === 'json') {
            origJson(deferred.body);
          } else {
            origSend(deferred.body);
          }
        }
      })
      .catch((err: unknown) => {
        restoreResponseMethods();
        if (err instanceof TenantContextError && !res.headersSent) {
          origJson.call(res.status(err.statusCode), {
            success: false,
            error: err.message,
          });
          return;
        }
        next(err);
      });
  };
}
