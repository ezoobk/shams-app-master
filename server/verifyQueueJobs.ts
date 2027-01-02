import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { buildAppLogger } from './middleware/requestLogger';
import { closeSseHub } from './routes/eventsRoutes';
import {
  BullMqQueueDriver,
  REPORT_BULLMQ_DEFAULT_JOB_OPTIONS,
} from './services/queue/bullmqDriver';
import type { EnqueueReportJobInput, JobQueueDriver } from './services/queue/jobQueueTypes';
import { sanitizeJobErrorMessage } from './services/queue/reportJobProcessor';
import {
  closeReportQueue,
  flushReportQueueForTest,
  getActiveQueueDriverName,
  setReportQueueDriverForTest,
} from './services/queue/reportQueue';
import { httpJson } from './verifyBillingHelpers';

interface JobPayload {
  id: string;
  tenantId: string;
  status: string;
  progress: number;
  resultStorageKey: string | null;
  resultFilename: string | null;
  downloadUrl?: string;
}

class PausedTestDriver implements JobQueueDriver {
  readonly driverName = 'in_process' as const;
  readonly enqueued: EnqueueReportJobInput[] = [];

  async enqueueReportJob(input: EnqueueReportJobInput): Promise<void> {
    this.enqueued.push(input);
  }

  async enqueueNotificationJob(): Promise<void> {
    // No-op in paused report concurrency test driver.
  }

  async flush(): Promise<void> {
    // Intentionally held queued in PostgreSQL to assert atomic concurrency cap cleanly.
  }

  async close(): Promise<void> {
    this.enqueued.length = 0;
  }
}

async function registerTestTenant(
  baseUrl: string,
  name: string,
  nameEn: string,
  username: string
): Promise<{ token: string; tenant: { id: string; slug: string } }> {
  const res = await httpJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      phone: '0912345678',
      companyName: name,
      companyNameEn: nameEn,
      adminDisplayName: username,
      adminUsername: username,
      adminPassword: 'QueuePass#2026',
    }),
  });
  assert.equal(res.status, 201);
  return res.body.data as { token: string; tenant: { id: string; slug: string } };
}

async function waitForSseEvent(
  baseUrl: string,
  token: string,
  trigger: () => Promise<void>
): Promise<string> {
  const ticketRes = await httpJson(baseUrl, '/api/events/ticket', { method: 'POST' }, token);
  assert.equal(ticketRes.status, 200);
  const ticket = (ticketRes.body.data as { ticket?: string })?.ticket ?? '';
  assert.ok(ticket.length >= 32, 'SSE ticket must be issued cleanly');

  const controller = new AbortController();
  const res = await fetch(`${baseUrl}/api/events?ticket=${encodeURIComponent(ticket)}`, {
    signal: controller.signal,
  });
  assert.equal(res.status, 200);
  const reader = res.body?.getReader();
  assert.ok(reader, 'SSE readable stream must exist');

  let collected = '';
  const readLoop = (async () => {
    const decoder = new TextDecoder();
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      collected += decoder.decode(chunk.value, { stream: true });
      if (collected.includes('job:updated') && collected.includes('"status":"completed"')) {
        controller.abort();
        break;
      }
    }
  })().catch(() => undefined);

  await trigger();

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (collected.includes('job:updated') && collected.includes('"status":"completed"')) {
      break;
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  controller.abort();
  await readLoop;
  return collected;
}

export async function verifyQueueJobs(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];

  const prevRedisUrl = process.env.REDIS_URL;
  delete process.env.REDIS_URL;

  const app = createServerApp({ serveStatic: false, logLevel: 'silent' });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    assert.equal(getActiveQueueDriverName(), 'in_process');

    // Register Tenant A (`starter`) and Tenant B (`pro`)
    const tenantA = await registerTestTenant(
      baseUrl,
      `شركة الطوابير أ ${runSuffix}`,
      `QueueA ${runSuffix}`,
      `qa_${runSuffix}`
    );
    createdTenantIds.push(tenantA.tenant.id);

    const tenantB = await registerTestTenant(
      baseUrl,
      `شركة الطوابير ب ${runSuffix}`,
      `QueueB ${runSuffix}`,
      `qb_${runSuffix}`
    );
    createdTenantIds.push(tenantB.tenant.id);

    await ownerPool.query(
      "UPDATE public.subscriptions SET plan_code = 'starter', status = 'active' WHERE tenant_id = $1",
      [tenantA.tenant.id]
    );
    await ownerPool.query(
      "UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1",
      [tenantB.tenant.id]
    );

    // Seed isolated invoice & HR data in PostgreSQL
    await ownerPool.query(
      `INSERT INTO public.invoices (tenant_id, id, date, customer_name, type, total, discount, net_total)
       VALUES ($1, $2, '2026-11-10', 'عميل طابور أ', 'final', 1250.500, 50.500, 1200.000)`,
      [tenantA.tenant.id, `INV-QA-${runSuffix}`]
    );
    await ownerPool.query(
      `INSERT INTO public.invoices (tenant_id, id, date, customer_name, type, total, discount, net_total)
       VALUES ($1, $2, '2026-11-10', 'عميل طابور ب السري', 'final', 9900.000, 0, 9900.000)`,
      [tenantB.tenant.id, `INV-QB-${runSuffix}`]
    );
    await ownerPool.query(
      `INSERT INTO public.hr_payroll_records (tenant_id, id, month, generated_at, total_base, total_net, is_approved)
       VALUES ($1, $2, '2026-11', NOW(), 5000.000, 4800.000, TRUE)`,
      [tenantB.tenant.id, `PAY-QB-${runSuffix}`]
    );

    // (a) SSE real-time `job:updated` + Financial CSV Export + UTF-8 BOM + Content-Disposition: attachment
    let jobAId = '';
    const sseData = await waitForSseEvent(baseUrl, tenantA.token, async () => {
      const enqRes = await httpJson(
        baseUrl,
        '/api/jobs/reports',
        {
          method: 'POST',
          body: JSON.stringify({ category: 'financial_summary', format: 'csv' }),
        },
        tenantA.token
      );
      assert.equal(enqRes.status, 202);
      const job = enqRes.body.data as JobPayload;
      assert.ok(job.id);
      assert.equal(job.status, 'queued');
      jobAId = job.id;
      await flushReportQueueForTest();
    });
    assert.ok(sseData.includes('"type":"job:updated"'), 'SSE stream must emit job:updated');
    assert.ok(sseData.includes('"status":"completed"'), 'SSE stream must emit completed status');

    const jobDetailRes = await httpJson(baseUrl, `/api/jobs/${jobAId}`, {}, tenantA.token);
    assert.equal(jobDetailRes.status, 200);
    const jobDetail = jobDetailRes.body.data as JobPayload;
    assert.equal(jobDetail.status, 'completed');
    assert.equal(jobDetail.progress, 100);
    assert.ok(jobDetail.resultStorageKey?.startsWith(`tenants/${tenantA.tenant.id}/exports/${jobAId}.csv`));
    assert.ok(jobDetail.downloadUrl, 'Completed job must include presigned downloadUrl');

    const downloadRes = await fetch(`${baseUrl}${jobDetail.downloadUrl}`);
    assert.equal(downloadRes.status, 200);
    const disposition = downloadRes.headers.get('content-disposition') ?? '';
    assert.match(disposition, /^attachment;/i);
    assert.match(downloadRes.headers.get('content-type') ?? '', /^text\/csv/i);
    const csvBuf = Buffer.from(await downloadRes.arrayBuffer());
    assert.equal(csvBuf[0], 0xef);
    assert.equal(csvBuf[1], 0xbb);
    assert.equal(csvBuf[2], 0xbf);
    const csvText = csvBuf.slice(3).toString('utf8');
    assert.ok(csvText.includes('الشهر'));
    assert.ok(csvText.includes('1200.000'));
    assert.ok(!csvText.includes('9900.000'), 'Tenant A export must not leak Tenant B totals');

    const dbPayloadCheck = await ownerPool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM public.background_jobs
       WHERE tenant_id = $1 AND (params::text LIKE '%data:%base64%' OR result_storage_key LIKE 'data:%')`,
      [tenantA.tenant.id]
    );
    const remainingBase64 = dbPayloadCheck.rows[0]?.cnt ?? 0;
    console.log(`REMAINING_BASE64=${remainingBase64}`);
    assert.equal(remainingBase64, 0);

    // (b) `starter` plan blocked on `hr_payroll_monthly` (`403 FEATURE_NOT_IN_PLAN`); `pro` succeeds
    const postJob = (token: string, category: string, format: 'csv' | 'json') =>
      httpJson(baseUrl, '/api/jobs/reports', { method: 'POST', body: JSON.stringify({ category, format }) }, token);

    const hrBlockedRes = await postJob(tenantA.token, 'hr_payroll_monthly', 'csv');
    assert.equal(hrBlockedRes.status, 403);
    assert.equal(hrBlockedRes.body.code, 'FEATURE_NOT_IN_PLAN');

    const hrProRes = await postJob(tenantB.token, 'hr_payroll_monthly', 'csv');
    assert.equal(hrProRes.status, 202);
    const jobBId = (hrProRes.body.data as JobPayload).id;
    await flushReportQueueForTest();
    const jobBDetail = (await httpJson(baseUrl, `/api/jobs/${jobBId}`, {}, tenantB.token)).body.data as JobPayload;
    assert.equal(jobBDetail.status, 'completed');

    // (c) Cross-tenant isolation (`404` on `/api/jobs/:id`, `403` on `/api/storage/presign`)
    assert.equal((await httpJson(baseUrl, `/api/jobs/${jobAId}`, {}, tenantB.token)).status, 404);
    assert.equal(
      (await httpJson(baseUrl, `/api/storage/presign?key=${encodeURIComponent(jobDetail.resultStorageKey!)}`, {}, tenantB.token)).status,
      403
    );

    // (d) Atomic concurrency cap (`<= 2` active jobs per tenant -> `429 JOB_CONCURRENCY_LIMIT`)
    setReportQueueDriverForTest(new PausedTestDriver());
    const q1 = await postJob(tenantA.token, 'sales_invoices', 'json');
    const q2 = await postJob(tenantA.token, 'purchase_invoices', 'csv');
    const q3 = await postJob(tenantA.token, 'financial_summary', 'csv');
    assert.equal(q1.status, 202);
    assert.equal(q2.status, 202);
    assert.equal(q3.status, 429);
    assert.equal(q3.body.code, 'JOB_CONCURRENCY_LIMIT');

    // Tenant B still has independent concurrency capacity
    const qB = await postJob(tenantB.token, 'sales_invoices', 'json');
    assert.equal(qB.status, 202);
    setReportQueueDriverForTest(null);

    // (e) User `/api/storage/upload` remains closed for CSV + error sanitizer strips paths + BullMQ options verified without secret leaks
    const csvUploadRes = await fetch(`${baseUrl}/api/storage/upload?category=exports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tenantA.token}`, 'Content-Type': 'text/csv' },
      body: 'col1,col2\n1,2\n',
    });
    assert.ok(csvUploadRes.status === 400 || csvUploadRes.status === 415);

    const sanitizedErr = sanitizeJobErrorMessage(
      new Error('Query boom\n    at Object.<anonymous> (D:\\shams-app\\server\\routes\\jobsRoutes.ts:44:9)')
    );
    assert.ok(!sanitizedErr.includes('D:\\') && !sanitizedErr.includes('at Object'));

    const capturedLogs: string[] = [];
    const logStream = new PassThrough();
    logStream.on('data', (chunk: Buffer) => capturedLogs.push(chunk.toString('utf8')));
    const bullSecret = 'SuperSecretRedisPass99!';
    const bull = new BullMqQueueDriver({
      redisUrl: `redis://:${bullSecret}@127.0.0.1:6399/0`,
      startWorker: false,
      lazyConnect: true,
      onTransientError: (m) => buildAppLogger({ level: 'info', destination: logStream }).warn({ scope: m }, 'bull_test'),
    });
    assert.equal(bull.driverName, 'bullmq');
    assert.equal(bull.defaultJobOptions.attempts, 3);
    assert.deepEqual(bull.defaultJobOptions.backoff, { type: 'exponential', delay: 2000 });
    assert.deepEqual(REPORT_BULLMQ_DEFAULT_JOB_OPTIONS, bull.defaultJobOptions);
    await bull.close();
    assert.ok(!capturedLogs.join('').includes(bullSecret), 'Redis secret must never appear in logs');

    console.log(
      `[QueueJobs Verify] PASSED: SSE job:updated + UTF-8 BOM attachment (${jobAId}), starter 403 hr guard, cross-tenant 404/403, atomic 429 concurrency limit, strict upload mime guard, and BullMQ exponential retry config verified.`
    );
  } finally {
    setReportQueueDriverForTest(null);
    await closeReportQueue().catch(() => undefined);
    if (prevRedisUrl !== undefined) {
      process.env.REDIS_URL = prevRedisUrl;
    } else {
      delete process.env.REDIS_URL;
    }
    await new Promise<void>((r) => server.close(() => r()));
    for (const tid of createdTenantIds) {
      fs.rmSync(path.join(process.cwd(), 'storage', 'tenants', tid), { recursive: true, force: true });
    }
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>(
      "SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE slug LIKE 'queuea-%' OR slug LIKE 'queueb-%' OR name LIKE 'شركة الطوابير%'"
    );
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    assert.equal(leftover.rows[0]?.cnt ?? -1, 0);
    await ownerPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifyQueueJobsCLI(): Promise<void> {
  try {
    await verifyQueueJobs();
    process.exit(0);
  } catch (err) {
    console.error('[QueueJobs Verify] FAILED:', err);
    process.exit(1);
  }
}
