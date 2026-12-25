import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { PoolClient } from 'pg';
import { createPool } from './pool';
import { loadLocalEnvIfPresent } from './migrate';
import {
  getActiveTxClient,
  runInTenantTransaction,
  txQuery,
  withTenantTransaction,
  type TxPoolLike,
} from './tenantContext';
import { tenantContextMiddleware } from '../middleware/tenantTransaction';
import type { AuthenticatedUserPayload } from '../types/express';

interface CustomerRow {
  tenant_id: string;
  id: string;
  name: string;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Verifies Fail-Closed behavior when transaction helpers are called outside an active transaction,
 * poisoned rollback handling (client.release(err) called once), strict JWT-only tenant extraction,
 * HTTP COMMIT-before-response ordering, ROLLBACK on exceptions, and 16+ concurrent tenant isolation.
 */
export async function verifyTenantTransactions(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());

  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');
  assert.ok(appUrl, 'DATABASE_URL (shams_app connection) must be configured in .env');

  // 1. Fail-Closed check outside active transaction
  await assert.rejects(
    async () => {
      getActiveTxClient();
    },
    /معاملة مستأجر نشطة/
  );
  await assert.rejects(
    async () => {
      await txQuery('SELECT 1');
    },
    /معاملة مستأجر نشطة/
  );

  // 2. Poisoned ROLLBACK test: verify single release(rollbackErr) when ROLLBACK rejects
  let releaseCalls = 0;
  let capturedReleaseArg: unknown;
  const mockPoisonedClient: PoolClient = {
    query: (async (sql: string) => {
      if (sql === 'ROLLBACK') {
        throw new Error('simulated_rollback_failure');
      }
      return { rows: [], rowCount: 0 };
    }) as PoolClient['query'],
    release: ((err?: Error | boolean) => {
      releaseCalls += 1;
      capturedReleaseArg = err;
    }) as PoolClient['release'],
  } as PoolClient;

  const mockPool: TxPoolLike = {
    connect: async () => mockPoisonedClient,
  };

  await assert.rejects(
    async () => {
      await runInTenantTransaction(
        async () => {
          throw new Error('handler_failure');
        },
        {
          pool: mockPool,
          context: {
            tenantId: crypto.randomUUID(),
            isSuperAdmin: false,
            userId: 'u-mock',
            role: 'admin',
          },
        }
      );
    },
    /handler_failure/
  );
  assert.equal(releaseCalls, 1, 'Client must be released exactly once even if ROLLBACK fails');
  assert.ok(capturedReleaseArg instanceof Error, 'Poisoned client must be destroyed via release(rollbackErr)');

  // 3. Live PostgreSQL 17.5 + Express 5 integration & concurrency test
  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const runSuffix = tenantA.slice(0, 8);
  const slugA = `tx-verify-a-${runSuffix}`;
  const slugB = `tx-verify-b-${runSuffix}`;

  const tokenUsers = new Map<string, AuthenticatedUserPayload>([
    ['token-a', { id: 'u-a', username: 'admin_a', role: 'admin', tenantId: tenantA }],
    ['token-b', { id: 'u-b', username: 'admin_b', role: 'admin', tenantId: tenantB }],
    ['token-missing-tenant', { id: 'u-x', username: 'bad_user', role: 'admin', tenantId: null }],
    ['token-spoofed-uuid', { id: 'u-y', username: 'bad_uuid', role: 'admin', tenantId: 'not-a-uuid' }],
  ]);

  // Override process DATABASE_URL pool temporarily via explicit custom Express wrapper bound to appPool
  const app = express();
  app.use(express.json());

  app.use((req: Request, res: Response, next: NextFunction) => {
    const auth = req.headers.authorization || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    const user = tokenUsers.get(token);
    if (!user) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }
    req.user = user;
    next();
  });

  app.use(tenantContextMiddleware);

  const txWithAppPool = (handler: (req: Request, res: Response) => Promise<void>) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      if (!process.env.DATABASE_URL) {
        process.env.DATABASE_URL = appUrl;
      }
      withTenantTransaction(handler)(req, res, next);
    };
  };

  app.post(
    '/test/customers',
    txWithAppPool(async (req, res) => {
      const ctx = req.tenantContext!;
      const body = req.body as { id: string; name: string };
      // Deliberately rely strictly on AsyncLocalStorage txQuery + ctx.tenantId (ignore body/query tenantId)
      await txQuery('INSERT INTO customers (tenant_id, id, name) VALUES ($1, $2, $3)', [
        ctx.tenantId,
        body.id,
        body.name,
      ]);
      if (req.query.fail === '1') {
        throw new Error('simulated_tx_abort');
      }
      res.status(201).json({ success: true, tenantId: ctx.tenantId, id: body.id });
    })
  );

  app.post(
    '/test/concurrent',
    txWithAppPool(async (req, res) => {
      const ctx = req.tenantContext!;
      const body = req.body as { id: string; name: string; delayMs: number };
      await txQuery('INSERT INTO customers (tenant_id, id, name) VALUES ($1, $2, $3)', [
        ctx.tenantId,
        body.id,
        body.name,
      ]);
      await delay(body.delayMs);
      const rowsRes = await txQuery<CustomerRow>(
        'SELECT tenant_id, id, name FROM customers ORDER BY id ASC'
      );
      res.status(200).json({
        success: true,
        contextTenantId: ctx.tenantId,
        rows: rowsRes.rows,
      });
    })
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error: message });
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    await ownerPool.query('INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)', [
      tenantA,
      'شركة التزامن أ',
      slugA,
      tenantB,
      'شركة التزامن ب',
      slugB,
    ]);

    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // (A) Reject missing/malformed tenantId with 403 even when body & query carry valid tenantA
    const missingTenantResp = await fetch(`${baseUrl}/test/customers?tenant_id=${tenantA}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-missing-tenant',
      },
      body: JSON.stringify({ id: 'C-BAD', name: 'Bad', tenantId: tenantA, tenant_id: tenantA }),
    });
    assert.equal(missingTenantResp.status, 403, 'Missing tenantId must return HTTP 403');

    const invalidUuidResp = await fetch(`${baseUrl}/test/customers?tenant_id=${tenantA}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-spoofed-uuid',
      },
      body: JSON.stringify({ id: 'C-BAD2', name: 'Bad2', tenantId: tenantA }),
    });
    assert.equal(invalidUuidResp.status, 403, 'Invalid tenantId UUID must return HTTP 403');

    // (B) Spoofed tenantId in body/query must be completely ignored; req.user.tenantId (tenantA) wins
    const spoofAttemptResp = await fetch(`${baseUrl}/test/customers?tenant_id=${tenantB}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-a',
      },
      body: JSON.stringify({
        id: `C-IGN-${runSuffix}`,
        name: 'SpoofIgnored',
        tenantId: tenantB,
        tenant_id: tenantB,
      }),
    });
    assert.equal(spoofAttemptResp.status, 201);
    const spoofBody = (await spoofAttemptResp.json()) as { tenantId: string };
    assert.equal(spoofBody.tenantId, tenantA);

    // Verify immediately in fresh transaction (proves COMMIT already completed BEFORE HTTP 201 returned!)
    const committedRows = await runInTenantTransaction(
      async () => (await txQuery<CustomerRow>('SELECT tenant_id, id, name FROM customers')).rows,
      { pool: appPool, context: { tenantId: tenantA, isSuperAdmin: false, userId: 'u-a', role: 'admin' } }
    );
    // Every company also has its own cash customer (migration 047).
    assert.deepEqual(committedRows.map((r) => r.id).sort(), [`C-IGN-${runSuffix}`, 'CASH-CUSTOMER'].sort());

    // Verify zero rows in tenantB
    const tenantBRowsBefore = await runInTenantTransaction(
      async () => (await txQuery<CustomerRow>('SELECT tenant_id, id, name FROM customers')).rows,
      { pool: appPool, context: { tenantId: tenantB, isSuperAdmin: false, userId: 'u-b', role: 'admin' } }
    );
    assert.deepEqual(tenantBRowsBefore.map((r) => r.id), ['CASH-CUSTOMER']);

    // (C) Automatic ROLLBACK on exception: inserted row must NOT exist after 500
    const failResp = await fetch(`${baseUrl}/test/customers?fail=1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer token-a',
      },
      body: JSON.stringify({ id: `C-RB-${runSuffix}`, name: 'ShouldRollback' }),
    });
    assert.equal(failResp.status, 500);
    const rowsAfterRollback = await runInTenantTransaction(
      async () => (await txQuery<CustomerRow>('SELECT tenant_id, id, name FROM customers WHERE id = $1', [`C-RB-${runSuffix}`])).rows,
      { pool: appPool, context: { tenantId: tenantA, isSuperAdmin: false, userId: 'u-a', role: 'admin' } }
    );
    assert.equal(rowsAfterRollback.length, 0, 'Row inserted before error must be rolled back');

    // (D) Real concurrency stress test: 24 parallel requests (12 tenantA + 12 tenantB) with random jitter
    const tasks: Array<Promise<void>> = [];
    for (let i = 0; i < 24; i += 1) {
      const isA = i % 2 === 0;
      const expectedTenant = isA ? tenantA : tenantB;
      const token = isA ? 'token-a' : 'token-b';
      const delayMs = 5 + ((i * 7) % 30);

      tasks.push(
        (async () => {
          const resp = await fetch(`${baseUrl}/test/concurrent`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              id: `C-CONC-${isA ? 'A' : 'B'}-${i}-${runSuffix}`,
              name: `Row ${i}`,
              delayMs,
            }),
          });
          assert.equal(resp.status, 200);
          const payload = (await resp.json()) as {
            contextTenantId: string;
            rows: CustomerRow[];
          };
          assert.equal(payload.contextTenantId, expectedTenant);
          assert.ok(payload.rows.length >= 1);
          for (const row of payload.rows) {
            assert.equal(
              row.tenant_id,
              expectedTenant,
              `Cross-tenant leak detected! Expected ${expectedTenant}, found ${row.tenant_id}`
            );
          }
        })()
      );
    }

    await Promise.all(tasks);
    console.log(
      '[TenantTx Verify] PASSED: Fail-Closed outside Tx, Poisoned Rollback release(err), 403 invalid/missing tenant, spoofed body/query ignored, COMMIT-before-response, ROLLBACK on error, and 24 parallel interleaved HTTP requests with 0% leak.'
    );
  } finally {
    server.close();
    await ownerPool.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]);
    await appPool.end();
    await ownerPool.end();
  }
}

export async function verifyTenantTxCLI(): Promise<void> {
  try {
    await verifyTenantTransactions();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[TenantTx Verify] Failed: ${message}`);
    process.exitCode = 1;
  } finally {
    const { closePool } = await import('./pool');
    await closePool();
  }
}
