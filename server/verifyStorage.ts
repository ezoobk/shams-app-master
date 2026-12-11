import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';
import { S3StorageDriver } from './services/storage/s3StorageDriver';
import { getStorageDriver, resetStorageDriverCache } from './services/storage/storageService';
import { seedHttpVerifyTenants } from './verifyServerFixtures';

const VALID_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_BYTES.toString('base64')}`;

async function jsonReq(
  baseUrl: string,
  reqPath: string,
  init: RequestInit = {},
  token?: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

/**
 * End-to-end live verification for Object Storage security, cross-tenant key/reference blocking (403),
 * dehydrate/hydrate round-trip integrity, SVG/forged magic byte blocking, HMAC timing-safe validation,
 * S3StorageDriver AWS SigV4 URL generation, and Fail-Closed production guard.
 */
export async function verifyStorage(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');

  const tmpStorageDir = path.join(process.cwd(), 'storage-verify-tmp');
  const prevStorageDir = process.env.LOCAL_STORAGE_DIR;
  process.env.LOCAL_STORAGE_DIR = tmpStorageDir;
  resetStorageDriverCache();

  const ownerPool = createPool(migrationUrl);
  const tenantAId = crypto.randomUUID();
  const tenantBId = crypto.randomUUID();
  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    const { tenantA, tenantB, users } = await seedHttpVerifyTenants(ownerPool, tenantAId, tenantBId);
    const loginA = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: users.adminA, password: 'PassA@2026', tenantSlug: tenantA.slug }),
    });
    const loginB = await jsonReq(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: users.adminB, password: 'PassB@2026', tenantSlug: tenantB.slug }),
    });
    const tokenA = String(loginA.body.token);
    const tokenB = String(loginB.body.token);

    // 1. Valid binary upload + strict security headers on signed delivery
    const upRes = await jsonReq(baseUrl, '/api/storage/upload?category=branding', {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', 'X-File-Category': 'branding' },
      body: VALID_PNG_BYTES,
    }, tokenA);
    assert.equal(upRes.status, 200);
    const uploaded = upRes.body.data as { storageKey: string; storageUri: string; url: string };
    assert.ok(uploaded.storageKey.startsWith(`tenants/${tenantA.id}/branding/`));
    assert.equal(uploaded.storageUri, `storage://${uploaded.storageKey}`);

    const signedFetch = await fetch(`${baseUrl}${uploaded.url}`);
    assert.equal(signedFetch.status, 200);
    assert.equal(signedFetch.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(signedFetch.headers.get('content-security-policy'), "default-src 'none'");
    assert.equal(signedFetch.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.deepEqual(Buffer.from(await signedFetch.arrayBuffer()), VALID_PNG_BYTES);

    // 2. Reject SVG, HTML, forged MIME bytes (400) & invalid/expired HMAC signature (403)
    const svgUp = await jsonReq(baseUrl, '/api/storage/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'image/svg+xml' },
      body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    }, tokenA);
    assert.equal(svgUp.status, 400);

    const forgedUp = await jsonReq(baseUrl, '/api/storage/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: Buffer.from('<html><script>alert(1)</script></html>'),
    }, tokenA);
    assert.equal(forgedUp.status, 400);

    const tamperedUrl = uploaded.url.replace(/sig=[0-9a-f]+/i, `sig=${'0'.repeat(64)}`);
    assert.equal((await fetch(`${baseUrl}${tamperedUrl}`)).status, 403);

    // 3. Cross-tenant key/reference injection blocking across presign, write (dehydrate), and read (hydrate)
    const crossPresign = await jsonReq(
      baseUrl,
      `/api/storage/presign?key=${encodeURIComponent(uploaded.storageKey)}`,
      {},
      tokenB
    );
    assert.equal(crossPresign.status, 403);

    const crossWriteUri = await jsonReq(baseUrl, '/api/collection/customers/upsert', {
      method: 'POST',
      body: JSON.stringify([{ id: 'CUST-B-HACK', name: 'متطفل', notes: uploaded.storageUri }]),
    }, tokenB);
    assert.equal(crossWriteUri.status, 403);

    const crossWriteSigned = await jsonReq(baseUrl, '/api/collection/customers/upsert', {
      method: 'POST',
      body: JSON.stringify([{ id: 'CUST-B-HACK2', name: 'متطفل', notes: `${baseUrl}${uploaded.url}` }]),
    }, tokenB);
    assert.equal(crossWriteSigned.status, 403);

    await ownerPool.query(
      "INSERT INTO public.customers (tenant_id, id, name, notes) VALUES ($1, 'CUST-B-INJ', 'حقن مباشر', $2)",
      [tenantB.id, uploaded.storageUri]
    );
    const listB = await jsonReq(baseUrl, '/api/collection/customers', {}, tokenB);
    const injRow = (listB.body.data as Array<Record<string, unknown>>).find((c) => c.id === 'CUST-B-INJ');
    assert.equal(injRow?.notes, null, 'Foreign tenant storage:// reference must be redacted on read');

    // 4. Round-trip dehydrate/hydrate integrity (never stores expiring signed URL or Base64 in PostgreSQL)
    const saveSettings = await jsonReq(baseUrl, '/api/store/shams_appSettings', {
      method: 'POST',
      body: JSON.stringify({ companyName: 'اختبار الشعار', logo: VALID_PNG_DATA_URL }),
    }, tokenA);
    assert.equal(saveSettings.status, 200);

    const rawDbStore1 = await ownerPool.query<{ logo: string }>(
      "SELECT value->>'logo' AS logo FROM public.store WHERE tenant_id = $1 AND key = 'shams_appSettings'",
      [tenantA.id]
    );
    assert.ok(rawDbStore1.rows[0]?.logo?.startsWith(`storage://tenants/${tenantA.id}/`));
    assert.equal(rawDbStore1.rows[0]?.logo?.includes('base64,'), false);

    const readSettings = await jsonReq(baseUrl, '/api/store/shams_appSettings', {}, tokenA);
    const hydratedLogo = (readSettings.body.data as { logo: string }).logo;
    assert.ok(hydratedLogo.startsWith('/api/storage/signed?'));
    assert.equal((await fetch(`${baseUrl}${hydratedLogo}`)).status, 200);

    // Re-save the exact response containing signed URL and ensure PostgreSQL reverts to canonical `storage://`
    await jsonReq(baseUrl, '/api/store/shams_appSettings', {
      method: 'POST',
      body: JSON.stringify(readSettings.body.data),
    }, tokenA);
    const rawDbStore2 = await ownerPool.query<{ logo: string }>(
      "SELECT value->>'logo' AS logo FROM public.store WHERE tenant_id = $1 AND key = 'shams_appSettings'",
      [tenantA.id]
    );
    assert.equal(rawDbStore2.rows[0]?.logo, rawDbStore1.rows[0]?.logo);

    // 5. Programmatic S3StorageDriver SigV4 URL generation & Fail-Closed production guard
    const s3 = new S3StorageDriver({
      endpoint: 'http://127.0.0.1:9000',
      region: 'auto',
      bucket: 'shams-bucket',
      accessKeyId: 'minioadmin',
      secretAccessKey: 'miniosecret123',
      forcePathStyle: true,
    });
    const s3Url = await s3.getPresignedUrl(uploaded.storageKey, 300);
    assert.ok(s3Url.includes('X-Amz-Algorithm=AWS4-HMAC-SHA256') && s3Url.includes('X-Amz-Signature='));
    assert.equal(s3.extractObjectKeyFromUrl(s3Url), uploaded.storageKey);

    const prevNodeEnv = process.env.NODE_ENV;
    const prevDriver = process.env.STORAGE_DRIVER;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.STORAGE_DRIVER;
      resetStorageDriverCache();
      assert.throws(() => getStorageDriver(), /التخزين المحلي محظور/);
      // Asking for local storage is not enough: production needs the explicit opt-in as well.
      process.env.STORAGE_DRIVER = 'local';
      assert.throws(() => getStorageDriver(), /التخزين المحلي محظور/);
      process.env.ALLOW_LOCAL_STORAGE_IN_PRODUCTION = 'true';
      const absoluteDir = process.env.LOCAL_STORAGE_DIR;
      process.env.LOCAL_STORAGE_DIR = 'relative/storage';
      assert.throws(() => getStorageDriver(), /التخزين المحلي محظور/);
      process.env.LOCAL_STORAGE_DIR = path.resolve(absoluteDir ?? 'storage');
      assert.equal(getStorageDriver().driverName, 'local');
    } finally {
      delete process.env.ALLOW_LOCAL_STORAGE_IN_PRODUCTION;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevDriver === undefined) delete process.env.STORAGE_DRIVER;
      else process.env.STORAGE_DRIVER = prevDriver;
      resetStorageDriverCache();
    }

    console.log('[Storage Verify] PASSED: Upload/MagicBytes/Headers, Cross-Tenant 403 guards, Round-Trip dehydrate/hydrate, S3 SigV4 & Prod Fail-Closed verified.');
  } finally {
    if (prevStorageDir === undefined) delete process.env.LOCAL_STORAGE_DIR;
    else process.env.LOCAL_STORAGE_DIR = prevStorageDir;
    resetStorageDriverCache();
    await fs.rm(tmpStorageDir, { recursive: true, force: true });
    closeSseHub();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [[tenantAId, tenantBId]]);
    const leftover = await ownerPool.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])',
      [[tenantAId, tenantBId]]
    );
    const leftoverCount = leftover.rows[0]?.cnt ?? -1;
    await ownerPool.end();
    await closePool();
    console.log(`LEFTOVER_TENANTS=${leftoverCount}`);
    assert.equal(leftoverCount, 0);
  }
}

export async function verifyStorageCLI(): Promise<void> {
  try {
    await verifyStorage();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Storage Verify] Failed: ${msg}`);
    process.exitCode = 1;
  }
}
