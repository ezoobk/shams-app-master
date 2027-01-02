import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { ACTIVITY_FEATURES, FEATURE_KEYS } from '../src/config/featureMap';
import { closePool, createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';

const PNG_1X1_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

async function httpJson(
  baseUrl: string,
  reqPath: string,
  init: RequestInit = {},
  token?: string
): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

/**
 * Live verification suite for T2B.2 (Plans, Quotas, Owner Guard, Read-Only Mode & Least Privilege).
 */
export async function verifyQuotas(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured');
  assert.ok(appUrl, 'DATABASE_URL (shams_app) must be configured');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // 1. Verify least privilege: `shams_app` cannot mutate `plans` or read/write `vouchers` (42501)
    await assert.rejects(
      () =>
        appPool.query(
          "INSERT INTO public.plans (code, name_ar, name_en) VALUES ('starter', 'hack', 'hack')"
        ),
      (err: { code?: string }) => err.code === '42501'
    );
    await assert.rejects(
      () => appPool.query('SELECT * FROM public.vouchers'),
      (err: { code?: string }) => err.code === '42501'
    );

    // 2. Public plans catalog + register a trial tenant (all-features trial, `is_owner = TRUE`, no seat limit)
    const plansRes = await httpJson(baseUrl, '/api/plans');
    assert.equal(plansRes.status, 200);
    const planCodes = (plansRes.body.data as Array<{ code: string }>).map((p) => p.code);
    assert.deepEqual(planCodes, ['starter', 'pro', 'enterprise']);
    // Edited prices must show at once: browsers revalidate the catalog, and an unchanged one costs only a 304.
    const catalogHeaders = (await fetch(`${baseUrl}/api/plans`)).headers;
    assert.equal(catalogHeaders.get('cache-control'), 'no-cache');
    const revalidated = await fetch(`${baseUrl}/api/plans`, { headers: { 'If-None-Match': catalogHeaders.get('etag') ?? '', 'Cache-Control': 'max-age=0' } });
    assert.equal(revalidated.status, 304);
    // Phase 3: semi-annual price and resource quotas are part of the public catalog.
    const catalog = plansRes.body.data as Array<{ code: string; priceSemiannual: number; maxDevices: number | null; maxEmployees: number | null; maxStorageMb: number | null }>;
    assert.ok(catalog.every((p) => p.priceSemiannual > 0), 'every plan has a semi-annual price');
    assert.deepEqual(
      catalog.map((p) => [p.maxDevices, p.maxEmployees, p.maxStorageMb]),
      [[1, 15, 1024], [3, 100, 10240], [null, null, null]]
    );

    const regRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة اختبار الحصص',
        companyNameEn: `QuotaCo ${runSuffix}`,
        adminDisplayName: 'المالك الأساسي',
        adminUsername: `owner_${runSuffix}`,
        adminPassword: 'QuotaPassword#2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = regRes.body.data as { token: string; tenant: { id: string } };
    const tenantId = regData.tenant.id;
    const token = regData.token;
    createdTenantIds.push(tenantId);

    const statusRes = await httpJson(baseUrl, '/api/subscription/status', {}, token);
    assert.equal(statusRes.status, 200);
    const subStatus = statusRes.body.data as {
      planCode: string;
      status: string;
      maxUsers: number;
      activeUsersCount: number;
      remainingSeats: number;
      features: string[];
      isReadOnly: boolean;
    };
    assert.equal(subStatus.planCode, 'enterprise', 'the free trial runs on the plan with every module');
    for (const key of FEATURE_KEYS) {
      // A module for one activity only is covered by the module it opens.
      assert.ok(subStatus.features.includes(ACTIVITY_FEATURES[key]?.opens ?? key), `${key} must be open during the trial`);
    }
    assert.equal(subStatus.status, 'trial');
    assert.equal(subStatus.maxUsers, null);
    assert.equal(subStatus.activeUsersCount, 1);
    assert.equal(subStatus.remainingSeats, null);
    assert.equal(subStatus.isReadOnly, false);

    // The rest of the suite checks Starter limits and the starter -> pro upgrade.
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'starter' WHERE tenant_id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.tenants SET plan = 'starter', max_users = 3 WHERE id = $1", [tenantId]);

    // 3. Protect `is_owner` across API (403 PROTECTED_OWNER_USER) & direct SQL Trigger
    const usersList = await httpJson(baseUrl, '/api/collection/users', {}, token);
    const ownerUser = (usersList.body.data as Array<{ id: string; isOwner?: boolean }>)[0];
    assert.equal(ownerUser.id, 'admin-1');
    assert.equal(ownerUser.isOwner, true);

    const delOwnerApi = await httpJson(
      baseUrl,
      '/api/collection/users/delete',
      { method: 'POST', body: JSON.stringify({ ids: ['admin-1'] }) },
      token
    );
    assert.equal(delOwnerApi.status, 403);
    assert.equal(delOwnerApi.body.code, 'PROTECTED_OWNER_USER');

    const disableOwnerApi = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'admin-1', username: `owner_${runSuffix}`, isActive: false }]) },
      token
    );
    assert.equal(disableOwnerApi.status, 403);
    assert.equal(disableOwnerApi.body.code, 'PROTECTED_OWNER_USER');

    const demoteOwnerApi = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'admin-1', username: `owner_${runSuffix}`, role: 'user' }]) },
      token
    );
    assert.equal(demoteOwnerApi.status, 403);
    assert.equal(demoteOwnerApi.body.code, 'PROTECTED_OWNER_USER');

    // Direct SQL Trigger checks (with parent tenant row still present)
    await assert.rejects(
      () => ownerPool.query("DELETE FROM public.users WHERE tenant_id = $1 AND id = 'admin-1'", [tenantId]),
      /PROTECTED_OWNER_USER/
    );
    await assert.rejects(
      () =>
        ownerPool.query("UPDATE public.users SET is_active = FALSE WHERE tenant_id = $1 AND id = 'admin-1'", [
          tenantId,
        ]),
      /PROTECTED_OWNER_USER/
    );
    await assert.rejects(
      () =>
        ownerPool.query("UPDATE public.users SET role = 'user' WHERE tenant_id = $1 AND id = 'admin-1'", [
          tenantId,
        ]),
      /PROTECTED_OWNER_USER/
    );
    await assert.rejects(
      () =>
        ownerPool.query("UPDATE public.users SET is_owner = FALSE WHERE tenant_id = $1 AND id = 'admin-1'", [
          tenantId,
        ]),
      /PROTECTED_OWNER_USER/
    );

    // 4. Seat Quota: add u2 & u3 (hits 3/3), reject 4th user individually & in batch, allow existing edit at 3/3
    const addPairRes = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([
          { id: 'u-2', username: `u2_${runSuffix}`, displayName: 'مستخدم 2', role: 'user', password: 'PassUser#2', isOwner: true },
          { id: 'u-3', username: `u3_${runSuffix}`, displayName: 'مستخدم 3', role: 'user', password: 'PassUser#3' },
        ]),
      },
      token
    );
    assert.equal(addPairRes.status, 200);

    // Payload `isOwner: true` injection must have been stripped cleanly
    const checkUsersAfter = await httpJson(baseUrl, '/api/collection/users', {}, token);
    const u2Row = (checkUsersAfter.body.data as Array<{ id: string; isOwner?: boolean }>).find((u) => u.id === 'u-2');
    assert.equal(u2Row?.isOwner, false);

    // 4th user rejected (403 USER_SEAT_LIMIT_REACHED)
    const add4thRes = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([{ id: 'u-4', username: `u4_${runSuffix}`, displayName: 'مستخدم 4', role: 'user', password: 'PassUser#4' }]),
      },
      token
    );
    assert.equal(add4thRes.status, 403);
    assert.equal(add4thRes.body.code, 'USER_SEAT_LIMIT_REACHED');

    // Editing an existing active user MUST succeed even at 3/3 limit
    const editAtLimitRes = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([{ id: 'u-2', username: `u2_${runSuffix}`, displayName: 'مستخدم 2 محدث', role: 'user', password: '' }]),
      },
      token
    );
    assert.equal(editAtLimitRes.status, 200);

    // Deactivate u-3 (drops to 2/3) then reject atomic batch [u-4, u-5] which totals 4 > 3
    await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'u-3', username: `u3_${runSuffix}`, isActive: false }]) },
      token
    );
    const batchExceedRes = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([
          { id: 'u-4', username: `u4_${runSuffix}`, displayName: '4', role: 'user', password: 'PassUser#4' },
          { id: 'u-5', username: `u5_${runSuffix}`, displayName: '5', role: 'user', password: 'PassUser#5' },
        ]),
      },
      token
    );
    assert.equal(batchExceedRes.status, 403);
    assert.equal(batchExceedRes.body.code, 'USER_SEAT_LIMIT_REACHED');

    // 5. Feature Gating (`hr`, `zkteco`, `shipping`) blocked on `starter` -> allowed on `pro`
    for (const gated of [
      { path: '/api/collection/hr_employees', method: 'GET' },
      { path: '/api/collection/hr_employees/upsert', method: 'POST', body: JSON.stringify([{ id: 'E1', name: 'علي' }]) },
      { path: '/api/collection/shipping_orders', method: 'GET' },
      { path: '/api/collection/shipping_orders/upsert', method: 'POST', body: JSON.stringify([{ id: 'S1', date: '2026-11-26', destination: 'مصراتة', customerName: 'أحمد' }]) },
      { path: '/api/attendance/analyze-day', method: 'POST', body: JSON.stringify({ date: '2026-11-26' }) },
      { path: '/api/payroll/calculate-period', method: 'POST', body: JSON.stringify({ yearMonth: '2026-11' }) },
      { path: '/api/zkteco/stats', method: 'GET' },
      { path: '/api/collection/drivers', method: 'GET' },
    ]) {
      const r = await httpJson(baseUrl, gated.path, { method: gated.method, body: gated.body }, token);
      assert.equal(r.status, 403, `${gated.method} ${gated.path} must return 403 on starter`);
      assert.equal(r.body.code, 'FEATURE_NOT_IN_PLAN');
    }

    // Detailed cost estimates are Pro+ since migration 022 (composite materials stay on every plan).
    const starterEstimates = await httpJson(baseUrl, '/api/collection/estimates', {}, token);
    assert.equal(starterEstimates.status, 403, 'estimates must be locked on a new starter tenant');
    assert.equal(starterEstimates.body.code, 'FEATURE_NOT_IN_PLAN');
    assert.equal((await httpJson(baseUrl, '/api/collection/master_materials', {}, token)).status, 200, 'materials (incl. kits) stay open on starter');
    // Composite materials (kits) on starter: server rolls up the price, rejects cycles, guards deletes.
    const upsertMats = (rows: unknown[]) =>
      httpJson(baseUrl, '/api/collection/master_materials/upsert', { method: 'POST', body: JSON.stringify(rows) }, token);
    assert.equal(
      (await upsertMats([
        { id: 'MW', name: 'عجلة', defaultPrice: 2.5, unit: 'قطعة' },
        { id: 'ML', name: 'قفل', defaultPrice: 12, unit: 'قطعة' },
        { id: 'MK', name: 'طقم سحاب', unit: 'طقم', kind: 'kit', defaultPrice: 999, yieldQty: 1, components: [{ materialId: 'MW', qty: 4 }, { materialId: 'ML', qty: 1 }] },
      ])).status,
      200
    );
    const kitPrice = async () =>
      Number(((await httpJson(baseUrl, '/api/collection/master_materials', {}, token)).body.data as Array<{ id: string; defaultPrice: number }>).find((m) => m.id === 'MK')?.defaultPrice);
    assert.equal(await kitPrice(), 22, 'kit price is rolled up server-side (client value ignored)');
    // Standard units: free text resolves to a code + canonical label; unknown text stays custom.
    assert.equal((await upsertMats([{ id: 'MU1', name: 'زجاج', defaultPrice: 40, unit: 'متر مربع', priceTiers: [{ name: 'عادي', price: '120' }, { name: 'عادي', price: 1 }, { name: 'ممتاز', price: 160 }] }, { id: 'MU2', name: 'برميل زيت', defaultPrice: 5, unit: 'برميل' }])).status, 200);
    const unitRows = (await httpJson(baseUrl, '/api/collection/master_materials', {}, token)).body.data as Array<{ id: string; unit: string; unitCode: string | null }>;
    assert.deepEqual(
      unitRows.filter((m) => m.id === 'MU1' || m.id === 'MU2' || m.id === 'MW').map((m) => [m.id, m.unit, m.unitCode]).sort(),
      [['MU1', 'م²', 'm2'], ['MU2', 'برميل', null], ['MW', 'قطعة', 'pcs']]
    );
    assert.deepEqual(
      (unitRows.find((m) => m.id === 'MU1') as unknown as { priceTiers: unknown }).priceTiers,
      [{ name: 'عادي', price: 120 }, { name: 'ممتاز', price: 160 }],
      'price tiers are normalized (deduped, numeric)'
    );
    assert.equal((await httpJson(baseUrl, '/api/collection/master_materials/delete', { method: 'POST', body: JSON.stringify({ ids: ['MU1', 'MU2'] }) }, token)).status, 200);
    assert.equal((await upsertMats([{ id: 'MW', name: 'عجلة', defaultPrice: 3, unit: 'قطعة' }])).status, 200);
    assert.equal(await kitPrice(), 24, 'component price change re-rolls the kit');
    const cycle = await upsertMats([{ id: 'MW', name: 'عجلة', unit: 'قطعة', kind: 'kit', components: [{ materialId: 'MK', qty: 1 }] }]);
    assert.equal(cycle.status, 422, 'cyclic kit is rejected');
    assert.equal(cycle.body.code, 'INVALID_COMPOSITE_MATERIAL');
    const delUsed = await httpJson(baseUrl, '/api/collection/master_materials/delete', { method: 'POST', body: JSON.stringify({ ids: ['ML'] }) }, token);
    assert.equal(delUsed.status, 409, 'deleting a kit component is blocked');
    assert.equal(
      (await httpJson(baseUrl, '/api/collection/master_materials/delete', { method: 'POST', body: JSON.stringify({ ids: ['MK', 'MW', 'ML'] }) }, token)).status,
      200,
      'deleting the kit together with its parts is allowed'
    );
    // Existing starter tenants keep estimates through an `add` override (what migration 022 grants them).
    await ownerPool.query(
      `UPDATE public.subscriptions SET feature_overrides = '{"add":["estimates"]}'::jsonb WHERE tenant_id = $1`,
      [tenantId]
    );
    assert.equal((await httpJson(baseUrl, '/api/collection/estimates', {}, token)).status, 200, 'override add:estimates keeps estimates');
    await ownerPool.query("UPDATE public.subscriptions SET feature_overrides = '{}'::jsonb WHERE tenant_id = $1", [tenantId]);

    // Starter keeps its core modules; work orders open for contracting companies only (this one is general)
    const workOrdersStatus = async () => (await httpJson(baseUrl, '/api/collection/work_orders', {}, token)).status;
    assert.equal(await workOrdersStatus(), 403, 'starter has no work orders for a general company');
    await ownerPool.query(`UPDATE public.tenants SET settings = settings || '{"industry":"contracting"}'::jsonb WHERE id = $1`, [tenantId]);
    assert.equal(await workOrdersStatus(), 200, 'starter opens work orders for a contracting company');
    for (const path of ['/api/collection/invoices', '/api/collection/purchase_invoices', '/api/collection/customers']) {
      assert.equal((await httpJson(baseUrl, path, {}, token)).status, 200, `${path} must stay open on starter`);
    }
    assert.notEqual((await httpJson(baseUrl, '/api/invoices/calculate', { method: 'POST', body: '{}' }, token)).status, 403);
    assert.notEqual((await httpJson(baseUrl, '/api/estimates/calculate', { method: 'POST', body: '{}' }, token)).status, 403);

    // Phase 2: per-tenant overrides. `add` grants a module outside the plan; `remove` withholds one.
    await ownerPool.query(
      `UPDATE public.subscriptions SET feature_overrides = '{"add":["hr"],"remove":["invoices","estimates","work_orders"]}'::jsonb WHERE tenant_id = $1`,
      [tenantId]
    );
    assert.equal((await httpJson(baseUrl, '/api/collection/hr_employees', {}, token)).status, 200, 'override add:hr unlocks HR');
    for (const gated of [
      { path: '/api/collection/invoices', method: 'GET' },
      { path: '/api/collection/deleted_invoices', method: 'GET' },
      { path: '/api/collection/estimates', method: 'GET' },
      { path: '/api/collection/work_orders/upsert', method: 'POST', body: JSON.stringify([{ id: 'W1' }]) },
      { path: '/api/invoices/calculate', method: 'POST', body: '{}' },
      { path: '/api/estimates/calculate', method: 'POST', body: '{}' },
    ]) {
      const r = await httpJson(baseUrl, gated.path, { method: gated.method, body: gated.body }, token);
      assert.equal(r.status, 403, `${gated.method} ${gated.path} must return 403 when removed by override`);
      assert.equal(r.body.code, 'FEATURE_NOT_IN_PLAN');
    }
    const overriddenStatus = (await httpJson(baseUrl, '/api/subscription/status', {}, token)).body.data as { features: string[] };
    assert.ok(overriddenStatus.features.includes('hr'));
    assert.ok(!overriddenStatus.features.includes('invoices'));
    // Removing only `estimates` keeps the shared cost calculator reachable through `work_orders`.
    await ownerPool.query(
      `UPDATE public.subscriptions SET feature_overrides = '{"remove":["estimates"]}'::jsonb WHERE tenant_id = $1`,
      [tenantId]
    );
    assert.notEqual((await httpJson(baseUrl, '/api/estimates/calculate', { method: 'POST', body: '{}' }, token)).status, 403);
    await ownerPool.query("UPDATE public.subscriptions SET feature_overrides = '{}'::jsonb WHERE tenant_id = $1", [tenantId]);
    assert.equal((await httpJson(baseUrl, '/api/collection/hr_employees', {}, token)).status, 403, 'clearing overrides re-locks HR');

    // Upgrade to `pro` -> gated features unlock cleanly
    await ownerPool.query(
      "UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1",
      [tenantId]
    );
    assert.equal((await httpJson(baseUrl, '/api/collection/hr_employees', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/shipping_orders', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/zkteco/stats', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/drivers', {}, token)).status, 200);

    // Phase 3a: semi-annual cycle accepted by the schema and reported by status
    await ownerPool.query("UPDATE public.subscriptions SET billing_cycle = 'semiannual' WHERE tenant_id = $1", [tenantId]);
    const semiStatus = (await httpJson(baseUrl, '/api/subscription/status', {}, token)).body.data as {
      billingCycle: string; maxDevices: number; maxEmployees: number; maxStorageMb: number;
      usage: { activeDevicesCount: number; activeEmployeesCount: number; storageBytesUsed: number };
    };
    assert.equal(semiStatus.billingCycle, 'semiannual');
    assert.deepEqual([semiStatus.maxDevices, semiStatus.maxEmployees, semiStatus.maxStorageMb], [3, 100, 10240]);
    assert.ok(semiStatus.usage && typeof semiStatus.usage.storageBytesUsed === 'number');

    // Phase 3b: fingerprint devices quota (pro = 3 active devices)
    for (let i = 1; i <= 3; i += 1) {
      const created = await httpJson(baseUrl, '/api/zkteco/devices', { method: 'POST', body: JSON.stringify({ name: `جهاز ${i}`, ip: `192.168.1.${i}` }) }, token);
      assert.equal(created.status, 201, `device ${i} must be created`);
    }
    const fourthDevice = await httpJson(baseUrl, '/api/zkteco/devices', { method: 'POST', body: JSON.stringify({ name: 'جهاز 4', ip: '192.168.1.4' }) }, token);
    assert.equal(fourthDevice.status, 403);
    assert.equal(fourthDevice.body.code, 'DEVICE_LIMIT_REACHED');

    // Phase 3c: active employees quota (pro = 100); edits are allowed at the limit, additions are not
    await ownerPool.query(
      `INSERT INTO public.hr_employees (tenant_id, id, badge_number, name, shift_id, shift_ids, is_zk_linked, attendance_mode, salary_type, basic_salary, is_active)
       SELECT $1, 'EMP-Q-' || g, g::text, 'موظف ' || g, NULL, '[]'::jsonb, FALSE, 'manual', 'monthly', 1000, TRUE
       FROM generate_series(1, 100) g`,
      [tenantId]
    );
    const extraEmployee = await httpJson(baseUrl, '/api/collection/hr_employees/upsert', { method: 'POST', body: JSON.stringify([{ id: 'EMP-Q-101', name: 'موظف زائد', isActive: true }]) }, token);
    assert.equal(extraEmployee.status, 403);
    assert.equal(extraEmployee.body.code, 'EMPLOYEE_LIMIT_REACHED');
    const inactiveCount = await ownerPool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.hr_employees WHERE tenant_id = $1 AND id = 'EMP-Q-101'", [tenantId]);
    assert.equal(inactiveCount.rows[0]?.cnt, 0, 'rejected employee batch must roll back');
    const editEmployee = await httpJson(baseUrl, '/api/collection/hr_employees/upsert', { method: 'POST', body: JSON.stringify([{ id: 'EMP-Q-1', name: 'موظف معدّل', isActive: true }]) }, token);
    assert.equal(editEmployee.status, 200, 'editing an existing employee at the limit is allowed');

    // Phase 3d: storage quota (pro = 10 GB) counts uploads; receipts stay exempt
    const firstUpload = await httpJson(baseUrl, '/api/storage/upload', { method: 'POST', body: JSON.stringify({ dataUrl: PNG_1X1_DATA_URL, category: 'attachments' }) }, token);
    assert.equal(firstUpload.status, 200);
    const usageRow = await ownerPool.query<{ bytes_used: string; files_count: number }>('SELECT bytes_used::text, files_count FROM public.tenant_storage_usage WHERE tenant_id = $1', [tenantId]);
    assert.ok(Number(usageRow.rows[0]?.bytes_used) > 0 && usageRow.rows[0]?.files_count === 1, 'upload is counted');
    await ownerPool.query('UPDATE public.tenant_storage_usage SET bytes_used = $2 WHERE tenant_id = $1', [tenantId, 10240 * 1024 * 1024]);
    const overQuota = await httpJson(baseUrl, '/api/storage/upload', { method: 'POST', body: JSON.stringify({ dataUrl: PNG_1X1_DATA_URL, category: 'attachments' }) }, token);
    assert.equal(overQuota.status, 413);
    assert.equal(overQuota.body.code, 'STORAGE_QUOTA_EXCEEDED');
    const embeddedOverQuota = await httpJson(baseUrl, '/api/collection/customers/upsert', { method: 'POST', body: JSON.stringify([{ id: 'C-IMG', name: 'عميل بصورة', avatar: PNG_1X1_DATA_URL }]) }, token);
    assert.equal(embeddedOverQuota.status, 413, 'base64 embedded in records also counts toward storage');
    const receiptUpload = await httpJson(baseUrl, '/api/storage/upload', { method: 'POST', body: JSON.stringify({ dataUrl: PNG_1X1_DATA_URL, category: 'receipts' }) }, token);
    assert.equal(receiptUpload.status, 200, 'payment receipts are exempt from the storage quota');

    // 6. Read-Only Mode (`402 SUBSCRIPTION_EXPIRED_READ_ONLY`) when trial/subscription expires
    await ownerPool.query(
      "UPDATE public.subscriptions SET status = 'trial', trial_ends_at = NOW() - INTERVAL '1 hour' WHERE tenant_id = $1",
      [tenantId]
    );
    const expiredWrite = await httpJson(
      baseUrl,
      '/api/collection/customers/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'C-RO', name: 'محاولة كتابة' }]) },
      token
    );
    assert.equal(expiredWrite.status, 402);
    assert.equal(expiredWrite.body.code, 'SUBSCRIPTION_EXPIRED_READ_ONLY');

    // Reads, backup export, subscription status, and SSE ticket MUST still succeed while read-only
    assert.equal((await httpJson(baseUrl, '/api/collection/customers', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/backups/export', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/subscription/status', {}, token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/events/ticket', { method: 'POST' }, token)).status, 200);

    console.log('[Quotas Verify] PASSED: plans read-only & vouchers 42501, is_owner 403 + SQL trigger + ON DELETE CASCADE, 3/3 seat quotas + batch atomicity, starter->pro feature gates (estimates Pro+), composite materials on starter (rollup, cycles 422, delete guard 409), standard unit codes, price tiers, per-tenant feature overrides, semi-annual cycle, device/employee/storage quotas, and 402 read-only mode verified.');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server.close(() => r()));
    if (createdTenantIds.length > 0) {
      // Must succeed cleanly via ON DELETE CASCADE even though `is_owner = TRUE` exists!
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])',
      [createdTenantIds]
    );
    const count = leftover.rows[0]?.cnt ?? -1;
    console.log(`LEFTOVER_TENANTS=${count}`);
    assert.equal(count, 0);
    await appPool.end();
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyQuotasCLI(): Promise<void> {
  try {
    await verifyQuotas();
  } catch (err: unknown) {
    console.error('[Quotas Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
