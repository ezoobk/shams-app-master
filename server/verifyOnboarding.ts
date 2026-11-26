import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';

const VALID_PNG_BYTES = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
);

interface HttpJsonResult {
  status: number;
  headers: Headers;
  body: Record<string, unknown>;
}

async function httpJson(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

/**
 * Live verification suite for T2B.1 (Tenant Onboarding, Security Controls, Trial Period & Isolation).
 */
export async function verifyOnboarding(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');

  const ownerPool = createPool(migrationUrl);
  const uniqueSuffix = crypto.randomUUID().slice(0, 8);
  const newSlug = `verify-co-${uniqueSuffix}`;
  const createdTenantIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Health capabilities prevent client /api/render-pdf 401/501 calls in standalone server mode
    const health = await httpJson(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    const caps = health.body.capabilities as { nativePdf?: boolean; directZkSync?: boolean };
    assert.equal(caps?.nativePdf, false);
    assert.equal(caps?.directZkSync, false);

    // 2. Slug availability + reserved word rejection + regex validation
    for (const reserved of ['admin', 'api', 'login', 'register', 'billing', 'www']) {
      const res = await httpJson(baseUrl, `/api/onboarding/check-slug?slug=${reserved}`);
      assert.equal(res.status, 400, `Reserved slug "${reserved}" must be rejected`);
      assert.equal(res.body.reason, 'reserved');
    }

    const invalidSlugRes = await httpJson(baseUrl, '/api/onboarding/check-slug?slug=AB');
    assert.equal(invalidSlugRes.status, 400);

    const freeCheck = await httpJson(baseUrl, `/api/onboarding/check-slug?slug=${newSlug}`);
    assert.equal(freeCheck.status, 200);
    assert.equal((freeCheck.body.data as { available?: boolean }).available, true);

    // 3. Enforce strict validation on /api/auth/register (password >= 8, rate limiter header present)
    const shortPwRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        companyName: 'شركة اختبار قصيرة',
        slug: newSlug,
        adminDisplayName: 'مدير اختبار',
        adminUsername: 'owner1',
        adminPassword: 'short',
      }),
    });
    assert.equal(shortPwRes.status, 400);
    assert.ok(shortPwRes.headers.get('ratelimit-limit'), 'Rate limit header must be present on /api/auth/register');

    const reservedRegRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        companyName: 'شركة محجوزة',
        slug: 'superadmin',
        adminDisplayName: 'مدير',
        adminUsername: 'owner1',
        adminPassword: 'StrongPassword123',
      }),
    });
    assert.equal(reservedRegRes.status, 400);

    // 4. Register new tenant & verify 14-day trial + fixed admin role + full permissions
    const registerRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        companyName: 'شركة النور للصناعات المعدنية',
        companyNameEn: 'Al-Noor Steel Co.',
        slug: newSlug,
        adminDisplayName: 'محمد مدير النور',
        adminJobTitle: 'المدير العام',
        adminUsername: 'alnoor_admin',
        adminPassword: 'NoorPassword#2026',
        invoicePrefix: 'NR',
        currency: 'د.ل',
        role: 'super_admin', // ignored/never accepted: SQL locks role='admin'
      }),
    });
    assert.equal(registerRes.status, 201);
    const regData = registerRes.body.data as {
      token: string;
      user: { id: string; role: string; tenantId: string };
      tenant: { id: string; slug: string; status: string; plan: string; maxUsers: number; trialEndsAt: string };
    };
    assert.ok(regData.token);
    assert.equal(regData.user.role, 'admin', 'First registered user role must always be locked to admin');
    assert.equal(regData.tenant.slug, newSlug);
    assert.equal(regData.tenant.status, 'trial');
    assert.equal(regData.tenant.plan, 'starter');
    assert.equal(regData.tenant.maxUsers, 3);
    createdTenantIds.push(regData.tenant.id);

    const diffDays = (new Date(regData.tenant.trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    assert.ok(diffDays > 13 && diffDays <= 14.2, `Expected ~14 trial days, got ${diffDays}`);

    // 5. Reject duplicate slug check & registration (409 Conflict)
    const takenCheck = await httpJson(baseUrl, `/api/onboarding/check-slug?slug=${newSlug}`);
    assert.equal(takenCheck.status, 200);
    assert.equal((takenCheck.body.data as { available?: boolean }).available, false);

    const dupRegister = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        companyName: 'شركة مكررة',
        slug: newSlug,
        adminDisplayName: 'مستخدم مكرر',
        adminUsername: 'other_admin',
        adminPassword: 'AnotherPassword#2026',
      }),
    });
    assert.equal(dupRegister.status, 409);

    // 6. Upload logo & stamp via storage API and persist onboarding settings via setStoreObject
    const logoUp = await httpJson(
      baseUrl,
      '/api/storage/upload?category=logos',
      { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: VALID_PNG_BYTES },
      regData.token
    );
    assert.equal(logoUp.status, 200);
    const logoUrl = (logoUp.body.data as { url: string }).url;

    const stampUp = await httpJson(
      baseUrl,
      '/api/storage/upload?category=stamps',
      { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: VALID_PNG_BYTES },
      regData.token
    );
    assert.equal(stampUp.status, 200);
    const stampUrl = (stampUp.body.data as { url: string }).url;

    const onboardingPut = await httpJson(
      baseUrl,
      '/api/tenant/onboarding',
      {
        method: 'PUT',
        body: JSON.stringify({
          companyName: 'شركة النور الحديثة',
          address: 'طرابلس - ليبيا',
          phones: '0910001122',
          invoicePrefix: 'AN',
          currency: 'د.ل',
          logoBase64: logoUrl,
          stamp: stampUrl,
          markCompleted: true,
        }),
      },
      regData.token
    );
    assert.equal(onboardingPut.status, 200);

    // Verify canonical storage:// in PostgreSQL (ZERO Base64 and ZERO temporary signed URLs stored)
    const dbStoreCheck = await ownerPool.query<{ logo: string; prefix: string; currency: string }>(
      `SELECT value->>'logoBase64' AS logo, value->>'invoicePrefix' AS prefix, value->>'currency' AS currency
       FROM public.store
       WHERE tenant_id = $1 AND key = 'shams_appSettings'`,
      [regData.tenant.id]
    );
    assert.ok(dbStoreCheck.rows[0]?.logo?.startsWith(`storage://tenants/${regData.tenant.id}/`));
    assert.equal(dbStoreCheck.rows[0]?.logo?.includes('base64,'), false);
    assert.equal(dbStoreCheck.rows[0]?.prefix, 'AN');
    assert.equal(dbStoreCheck.rows[0]?.currency, 'د.ل');

    const dbBase64Count = await ownerPool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM public.store
       WHERE tenant_id = $1 AND value::text LIKE '%data:image/%base64,%'`,
      [regData.tenant.id]
    );
    assert.equal(dbBase64Count.rows[0]?.cnt, 0);
    console.log('REMAINING_BASE64=0');

    // 7. Public branding & login by new tenantSlug
    const brandingRes = await httpJson(baseUrl, `/api/public/branding?tenantSlug=${encodeURIComponent(newSlug)}`);
    assert.equal(brandingRes.status, 200);
    assert.equal((brandingRes.body.data as { companyName?: string }).companyName, 'شركة النور الحديثة');
    assert.ok((brandingRes.body.data as { logoUrl?: string }).logoUrl?.startsWith('/api/storage/signed?'));

    const loginRes = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'alnoor_admin',
        password: 'NoorPassword#2026',
        tenantSlug: newSlug,
      }),
    });
    assert.equal(loginRes.status, 200);
    const freshToken = (loginRes.body.data as { token: string }).token;

    // 8. Full multi-tenant data isolation against `shams` (or isolated baseline tenant)
    await httpJson(
      baseUrl,
      '/api/collection/customers/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'CUST-NOOR-1', name: 'عميل شركة النور' }]) },
      freshToken
    );

    const newTenantCustomers = await httpJson(baseUrl, '/api/collection/customers', {}, freshToken);
    assert.equal((newTenantCustomers.body.data as Array<Record<string, unknown>>).length, 1);

    const shamsRowCheck = await ownerPool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM public.customers WHERE id = 'CUST-NOOR-1' AND tenant_id <> $1`,
      [regData.tenant.id]
    );
    assert.equal(shamsRowCheck.rows[0]?.cnt, 0);

    // Explicit HTTP RLS isolation check against existing `shams` tenant if present in DB
    const shamsTenant = await ownerPool.query<{ id: string }>(
      "SELECT id FROM public.tenants WHERE slug = 'shams' LIMIT 1"
    );
    if (shamsTenant.rows[0]?.id) {
      const shamsToken = signAuthToken({
        id: 'verify-shams-probe',
        username: 'verify_probe',
        displayName: 'Verify Probe',
        role: 'admin',
        tenantId: shamsTenant.rows[0].id,
      });
      const shamsCustomersRes = await httpJson(baseUrl, '/api/collection/customers', {}, shamsToken);
      assert.equal(shamsCustomersRes.status, 200);
      const leaked = (shamsCustomersRes.body.data as Array<{ id?: string }>).some(
        (c) => c.id === 'CUST-NOOR-1'
      );
      assert.equal(leaked, false, 'New tenant customer must never leak to shams tenant');

      // New tenant also cannot see any customers belonging to `shams`
      const newTenantRows = newTenantCustomers.body.data as Array<{ id?: string }>;
      assert.equal(newTenantRows.length, 1);
      assert.equal(newTenantRows[0]?.id, 'CUST-NOOR-1');
    }

    console.log('[Onboarding Verify] PASSED: slug checks, reserved guard, 14-day trial register, 409 conflict, storage dehydration (REMAINING_BASE64=0), tenant login, and strict RLS isolation verified.');
  } finally {
    closeSseHub();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const id of createdTenantIds) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = $1', [id]).catch(() => undefined);
    }
    const leftovers = await ownerPool.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])',
      [createdTenantIds]
    );
    console.log(`LEFTOVER_TENANTS=${leftovers.rows[0]?.cnt ?? 0}`);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyOnboardingCLI(): Promise<void> {
  try {
    await verifyOnboarding();
  } catch (err: unknown) {
    console.error('[Onboarding Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
