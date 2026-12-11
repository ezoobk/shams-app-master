import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcrypt';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { ensurePlatformTenant, seedSuperAdmin } from './db/seedSuperAdmin';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { uploadTenantFileBuffer } from './services/storage/storageService';
import { httpJson } from './verifyBillingHelpers';

const PNG_1X1_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const SAMPLE_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n', 'utf8');

async function registerTestTenant(baseUrl: string, label: string, runSuffix: string, pass: string) {
  const res = await httpJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      companyName: `شركة الاختبار ${label} ${runSuffix}`,
      companyNameEn: `SupAdmin${label} ${runSuffix}`,
      adminDisplayName: `مدير ${label}`,
      adminUsername: `sup_${label.toLowerCase()}_${runSuffix}`,
      adminPassword: pass,
    }),
  });
  assert.equal(res.status, 201);
  return res.body.data as { token: string; tenant: { id: string; slug: string } };
}

/**
 * Live Super Admin verification suite (`npm run superadmin:verify`).
 */
export async function verifySuperAdmin(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];
  const createdVoucherIds: string[] = [];
  let createdTempSuperUid: string | null = null;

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // 1) Resolve `shams` platform tenant & verify seedSuperAdmin safety guards
    // (on a fresh database the seeder itself creates the platform tenant)
    const shamsId = (await ensurePlatformTenant(ownerPool)).id;

    await assert.rejects(() => seedSuperAdmin({ username: `sa_${runSuffix}`, password: 'short123' }), /12/);

    const existingSuper = await ownerPool.query<{ uid: string }>("SELECT uid FROM public.users WHERE role = 'super_admin' LIMIT 1");
    const superUsername = `sa_verify_${runSuffix}`;
    const superPass = `SuperPass#${runSuffix}99`;
    let superToken = '';

    if ((existingSuper.rowCount ?? 0) === 0) {
      const created = await seedSuperAdmin({ username: superUsername, password: superPass });
      assert.equal(created.action, 'created');
      const updated = await seedSuperAdmin({ username: superUsername, password: `${superPass}!` });
      assert.equal(updated.action, 'updated');
      createdTempSuperUid = (await ownerPool.query<{ uid: string }>('SELECT uid FROM public.users WHERE id = $1 LIMIT 1', [updated.userId])).rows[0]?.uid ?? null;

      const loginRes = await httpJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: superUsername, password: `${superPass}!` }),
      });
      assert.equal(loginRes.status, 200);
      superToken = (loginRes.body.data as { token: string }).token;
    } else {
      const tempHash = await bcrypt.hash(superPass, 10);
      const ins = await ownerPool.query<{ uid: string }>(
        `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
         VALUES ($1, $2, $3, 'مشرف تحقق', $4, 'super_admin', '{}'::jsonb, '{}'::jsonb, TRUE, FALSE) RETURNING uid`,
        [shamsId, `sa-tmp-${runSuffix}`, superUsername, tempHash]
      );
      createdTempSuperUid = ins.rows[0].uid;
      superToken = signAuthToken({ id: `sa-tmp-${runSuffix}`, uid: createdTempSuperUid, username: superUsername, displayName: 'مشرف تحقق', role: 'super_admin', tenantId: shamsId });
    }

    // Confirm admin-root on shams stays is_owner = TRUE
    const ownerRow = (await ownerPool.query<{ is_owner: boolean; role: string }>("SELECT is_owner, role FROM public.users WHERE tenant_id = $1 AND id = 'admin-root' LIMIT 1", [shamsId])).rows[0];
    if (ownerRow) {
      assert.equal(ownerRow.is_owner, true);
      assert.equal(ownerRow.role, 'admin');
    }

    // 2) Provision Tenant B & Tenant C
    const tenantB = await registerTestTenant(baseUrl, 'B', runSuffix, 'TenantBPass#2026');
    const tenantC = await registerTestTenant(baseUrl, 'C', runSuffix, 'TenantCPass#2026');
    createdTenantIds.push(tenantB.tenant.id, tenantC.tenant.id);

    // The seeder never takes over a username that belongs to a company account
    const takenName = (await ownerPool.query<{ username: string }>('SELECT username FROM public.users WHERE tenant_id = $1 LIMIT 1', [tenantB.tenant.id])).rows[0].username;
    await assert.rejects(() => seedSuperAdmin({ username: takenName, password: 'StrongSuperPass#2026!' }), /محجوز بالفعل/);

    // 3) Strict 403 SUPER_ADMIN_REQUIRED across all `/api/admin/*` endpoints for tenant admin
    for (const ep of ['/api/admin/tenants', '/api/admin/agents', '/api/admin/system-health', '/api/admin/audit-logs', '/api/admin/billing/receipts', '/api/admin/vouchers', '/api/admin/password-resets', '/api/admin/plans']) {
      const r = await httpJson(baseUrl, ep, {}, tenantB.token);
      assert.equal(r.status, 403, `Expected 403 on GET ${ep}`);
      assert.equal(r.body.code, 'SUPER_ADMIN_REQUIRED');
    }
    const guardedPosts: Array<[string, Record<string, unknown>]> = [
      [`/api/admin/tenants/${tenantB.tenant.id}/status`, { status: 'suspended', reason: 'hack' }],
      [`/api/admin/tenants/${tenantB.tenant.id}/plan`, { planCode: 'pro' }],
      [`/api/admin/tenants/${tenantB.tenant.id}/features`, { add: ['hr'] }],
      ['/api/admin/vouchers', { planCode: 'pro', count: 1 }],
      ['/api/admin/plans/pro', { priceMonthly: 1 }],
    ];
    for (const [ep, payload] of guardedPosts) {
      assert.equal((await httpJson(baseUrl, ep, { method: 'POST', body: JSON.stringify(payload) }, tenantB.token)).status, 403);
    }

    // 4) Self-lockout prevention (409) & suspend/reactivate flow
    const selfLockRes = await httpJson(baseUrl, `/api/admin/tenants/${shamsId}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'قفل النفس' }) }, superToken);
    assert.equal(selfLockRes.status, 409);
    assert.equal(selfLockRes.body.code, 'SELF_TENANT_SUSPEND_FORBIDDEN');

    const emptyReasonRes = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: ' ' }) }, superToken);
    assert.equal(emptyReasonRes.status, 400);
    assert.equal(emptyReasonRes.body.code, 'STATUS_REASON_REQUIRED');

    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'تجميد اختباري' }) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ username: `sup_b_${runSuffix}`, password: 'TenantBPass#2026' }) })).status, 403);
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'active' }) }, superToken)).status, 200);

    // 5) Plan downgrade seat conflict (409) + open-ended enterprise plan override
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', durationDays: 45, reason: 'ترقية اختبارية' }) }, superToken)).status, 200);

    const pwHash = await bcrypt.hash('StaffPass#2026', 10);
    for (let i = 1; i <= 3; i++) {
      await ownerPool.query(
        `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
         VALUES ($1, $2, $3, $4, $5, 'user', '{}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
        [tenantB.tenant.id, `u-seat-${i}-${runSuffix}`, `seat_${i}_${runSuffix}`, `موظف ${i}`, pwHash]
      );
    }

    const conflictDowngrade = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'starter', billingCycle: 'monthly' }) }, superToken);
    assert.equal(conflictDowngrade.status, 409);
    assert.equal(conflictDowngrade.body.code, 'PLAN_USER_SEAT_CONFLICT');

    const openEnterprise = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'enterprise', billingCycle: 'yearly', durationDays: null, reason: 'اشتراك مفتوح' }) }, superToken);
    assert.equal(openEnterprise.status, 200);
    assert.equal((openEnterprise.body.data as { currentPeriodEnd: string | null }).currentPeriodEnd, null);

    // Phase 2: per-tenant module overrides (unknown keys rejected, effective features returned, survive plan change)
    const badFeatures = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({ add: ['bogus'] }) }, superToken);
    assert.equal(badFeatures.status, 400);
    const featuresRes = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({ add: [], remove: ['shipping', 'invoices'], reason: 'وحدات مخصّصة' }) }, superToken);
    assert.equal(featuresRes.status, 200);
    const featuresData = featuresRes.body.data as { features: string[]; featureOverrides: { remove: string[] } };
    assert.deepEqual(featuresData.featureOverrides.remove, ['shipping', 'invoices']);
    assert.ok(!featuresData.features.includes('shipping') && !featuresData.features.includes('invoices'));
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices', {}, tenantB.token)).status, 403);
    const tenantBStatus = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as { features: string[] };
    assert.ok(tenantBStatus.features.includes('executive_reports') && !tenantBStatus.features.includes('shipping'));
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({}) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices', {}, tenantB.token)).status, 200);

    // 5b) Plan editor: validated, versioned, applied to subscribers at once, audited; the original plan is put back
    const planBefore = (await ownerPool.query("SELECT * FROM public.plans WHERE code = 'enterprise'")).rows[0];
    const seatsBefore = (await ownerPool.query<{ id: string; max_users: number }>("SELECT id, max_users FROM public.tenants")).rows;
    try {
      const readPlans = async () => (await httpJson(baseUrl, '/api/admin/plans', {}, superToken)).body.data as Array<Record<string, unknown> & { code: string; features: string[]; updatedAt: string; usage: { tenantsCount: number; peakUsers: number } }>;
      const original = (await readPlans()).find((p) => p.code === 'enterprise')!;
      assert.ok(original.usage.tenantsCount >= 1 && original.usage.peakUsers >= 4);
      const savePlan = (patch: Record<string, unknown>) => {
        const { nameAr, nameEn, priceMonthly, priceQuarterly, priceSemiannual, priceYearly, maxUsers, maxEmployees, maxDevices, maxStorageMb, updatedAt } = original;
        const features = original.features.filter((f) => !['core', 'customers', 'suppliers', 'executive_reports'].includes(f));
        const body = { nameAr, nameEn, priceMonthly, priceQuarterly, priceSemiannual, priceYearly, maxUsers, maxEmployees, maxDevices, maxStorageMb, updatedAt, features, ...patch };
        return httpJson(baseUrl, '/api/admin/plans/enterprise', { method: 'POST', body: JSON.stringify(body) }, superToken);
      };
      for (const bad of [{ priceMonthly: 0 }, { priceMonthly: 10.1234 }, { maxUsers: 0 }, { features: ['bogus'] }, { features: ['zkteco'] }]) {
        assert.equal((await savePlan(bad)).status, 400, `must reject ${JSON.stringify(bad)}`);
      }
      const edited = await savePlan({ priceMonthly: 765.125, maxUsers: 4, features: ['invoices', 'hr', 'zkteco'] });
      assert.equal(edited.status, 200, String(edited.body.error));
      const stale = await savePlan({ priceMonthly: 999 });
      assert.equal(stale.status, 409);
      assert.equal(stale.body.code, 'PLAN_CHANGED');

      const published = ((await httpJson(baseUrl, '/api/plans')).body.data as Array<{ code: string; priceMonthly: number }>).find((p) => p.code === 'enterprise');
      assert.equal(published?.priceMonthly, 765.125);
      const subB = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as { features: string[]; maxUsers: number };
      assert.equal(subB.maxUsers, 4);
      assert.ok(subB.features.includes('core') && subB.features.includes('executive_reports') && !subB.features.includes('shipping'));
      const rowB = ((await httpJson(baseUrl, '/api/admin/tenants', {}, superToken)).body.data as Array<{ id: string; maxUsers: number }>).find((t) => t.id === tenantB.tenant.id);
      assert.equal(rowB?.maxUsers, 4);
      const planAudit = (await httpJson(baseUrl, '/api/admin/audit-logs?actionType=PLAN_UPDATED&limit=1', {}, superToken)).body.data as Array<{ details: { changes: Record<string, { from: unknown; to: unknown }> } }>;
      assert.deepEqual(planAudit[0].details.changes.maxUsers, { from: original.maxUsers, to: 4 });

      // Without a super admin transaction the application role cannot change a plan
      const appPool = createPool(appUrl);
      try {
        assert.equal((await appPool.query("UPDATE public.plans SET price_monthly = 1 WHERE code = 'enterprise'")).rowCount, 0);
        await assert.rejects(() => appPool.query("UPDATE public.plans SET is_active = FALSE WHERE code = 'enterprise'"), (err: unknown) => (err as { code?: string })?.code === '42501');
      } finally {
        await appPool.end();
      }
    } finally {
      await ownerPool.query(
        `UPDATE public.plans SET name_ar = $1, name_en = $2, price_monthly = $3, max_users = $4, features = $5::jsonb, updated_at = $6 WHERE code = 'enterprise'`,
        [planBefore.name_ar, planBefore.name_en, planBefore.price_monthly, planBefore.max_users, JSON.stringify(planBefore.features), planBefore.updated_at]
      );
      for (const t of seatsBefore) await ownerPool.query('UPDATE public.tenants SET max_users = $2 WHERE id = $1 AND max_users <> $2', [t.id, t.max_users]);
    }

    // 6) Cross-tenant PNG & PDF receipt inspection + approve/reject + isolation preserved
    const upPng = await uploadTenantFileBuffer(tenantB.tenant.id, 'receipts', PNG_1X1_BYTES, 'image/png');
    const upPdf = await uploadTenantFileBuffer(tenantB.tenant.id, 'receipts', SAMPLE_PDF_BYTES, 'application/pdf');

    const subPng = await httpJson(baseUrl, '/api/subscription/receipts', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'مصرف الجمهورية', bankReference: `REF-PNG-${runSuffix}`, amount: 350, receiptStorageKey: upPng.storageKey }) }, tenantB.token);
    const subPdf = await httpJson(baseUrl, '/api/subscription/receipts', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'التجاري الوطني', bankReference: `REF-PDF-${runSuffix}`, amount: 350, receiptStorageKey: upPdf.storageKey }) }, tenantB.token);
    assert.equal(subPng.status, 201);
    assert.equal(subPdf.status, 201);
    const pngId = (subPng.body.data as { id: string }).id;
    const pdfId = (subPdf.body.data as { id: string }).id;

    assert.equal((await httpJson(baseUrl, `/api/storage/presign?key=${encodeURIComponent(upPng.storageKey)}`, {}, tenantC.token)).status, 403);

    const adminReceipts = await httpJson(baseUrl, '/api/admin/billing/receipts', {}, superToken);
    assert.equal(adminReceipts.status, 200);
    const rows = adminReceipts.body.data as Array<{ id: string; receiptUrl: string | null }>;
    const pngRow = rows.find((r) => r.id === pngId);
    const pdfRow = rows.find((r) => r.id === pdfId);
    assert.ok(pngRow?.receiptUrl && pdfRow?.receiptUrl);

    assert.equal((await fetch(`${baseUrl}${pngRow.receiptUrl}`)).status, 200);
    const fetchPdf = await fetch(`${baseUrl}${pdfRow.receiptUrl}`);
    assert.equal(fetchPdf.status, 200);
    assert.equal(fetchPdf.headers.get('content-type'), 'application/pdf');

    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${pngId}/approve`, { method: 'POST', body: JSON.stringify({}) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${pdfId}/reject`, { method: 'POST', body: JSON.stringify({ rejectionReason: 'رقم الإشعار غير واضح' }) }, superToken)).status, 200);

    // 7) Voucher generation + Audit Log verification (ZERO raw voucher codes stored!)
    const genVoucherRes = await httpJson(baseUrl, '/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', count: 1 }) }, superToken);
    assert.equal(genVoucherRes.status, 201);
    const issuedVoucher = (genVoucherRes.body.data as Array<{ id: string; code: string }>)[0];
    createdVoucherIds.push(issuedVoucher.id);

    const auditLogsRes = await httpJson(baseUrl, '/api/admin/audit-logs?limit=50', {}, superToken);
    assert.equal(auditLogsRes.status, 200);
    const auditLogs = auditLogsRes.body.data as Array<{ actionType: string }>;
    const types = new Set(auditLogs.map((l) => l.actionType));
    for (const expectedAction of ['TENANT_STATUS_CHANGED', 'TENANT_PLAN_CHANGED', 'TENANT_FEATURES_CHANGED', 'RECEIPT_APPROVED', 'RECEIPT_REJECTED', 'VOUCHERS_GENERATED']) {
      assert.ok(types.has(expectedAction), `Missing audit action: ${expectedAction}`);
    }
    assert.ok(!JSON.stringify(auditLogs).includes(issuedVoucher.code), 'Raw voucher code leaked in audit logs!');

    // 7b) Password recovery: generic answer, super-admin-issued single-use link, no token leaks
    const resetUser = `sup_c_${runSuffix}`;
    const resetPost = (path: string, body: unknown, token?: string) =>
      httpJson(baseUrl, path, { method: 'POST', body: JSON.stringify(body) }, token);
    const knownReq = await resetPost('/api/auth/password-reset/request', { username: ` ${resetUser.toUpperCase()} `, contact: '0912345678' });
    const unknownReq = await resetPost('/api/auth/password-reset/request', { username: `ghost_${runSuffix}`, contact: '0912345678' });
    const superReq = await resetPost('/api/auth/password-reset/request', { username: superUsername, contact: '0912345678' });
    for (const r of [knownReq, unknownReq, superReq]) {
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { success: true }, 'the answer must not reveal whether the account exists');
    }
    const listResets = async () =>
      ((await httpJson(baseUrl, '/api/admin/password-resets', {}, superToken)).body.data as Array<{ id: string; username: string; status: string; contact: string }>)
        .filter((r) => r.username.endsWith(runSuffix));
    const openResets = await listResets();
    assert.deepEqual(openResets.map((r) => [r.username, r.status, r.contact]), [[resetUser, 'pending', '0912345678']]);
    const resetId = openResets[0].id;
    assert.equal((await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, tenantB.token)).status, 403);

    const issueLink = async () => {
      const r = await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, superToken);
      assert.equal(r.status, 200);
      return (r.body.data as { token: string }).token;
    };
    const staleToken = await issueLink();
    const linkToken = await issueLink();
    const tryReset = (token: string, password: string) => resetPost('/api/auth/password-reset/complete', { token, password });
    assert.equal((await tryReset(staleToken, 'NewTenantC#2026')).status, 400, 're-issuing must invalidate the previous link');
    await ownerPool.query("UPDATE public.password_reset_requests SET token_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [resetId]);
    assert.equal((await tryReset(linkToken, 'NewTenantC#2026')).status, 400, 'expired links must be rejected');
    await ownerPool.query("UPDATE public.password_reset_requests SET token_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $1", [resetId]);
    const race = await Promise.all([tryReset(linkToken, 'NewTenantC#2026'), tryReset(linkToken, 'NewTenantC#2026')]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 400], 'a link works exactly once');
    const loginC = (password: string) => resetPost('/api/auth/login', { username: resetUser, password });
    assert.equal((await loginC('TenantCPass#2026')).status, 401);
    assert.equal((await loginC('NewTenantC#2026')).status, 200);
    assert.equal((await listResets())[0].status, 'completed');
    assert.equal((await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, superToken)).status, 409);
    const resetAudit = JSON.stringify((await httpJson(baseUrl, '/api/admin/audit-logs?limit=50', {}, superToken)).body.data);
    assert.ok(resetAudit.includes('ACCOUNT_RECOVERY_ISSUED') && !resetAudit.includes(linkToken), 'recovery is audited without the token');

    // 8) System health & agents endpoint without secrets or hashes
    assert.equal((await httpJson(baseUrl, '/api/zkteco/agents', { method: 'POST', body: JSON.stringify({ name: 'جهاز مصنع ب', deviceIp: '192.168.10.50' }) }, tenantB.token)).status, 201);

    const [healthRes, agentsRes] = await Promise.all([
      httpJson(baseUrl, '/api/admin/system-health', {}, superToken),
      httpJson(baseUrl, '/api/admin/agents', {}, superToken),
    ]);
    assert.equal(healthRes.status, 200);
    assert.equal(agentsRes.status, 200);
    const healthJson = JSON.stringify(healthRes.body.data);
    assert.ok(!healthJson.includes('postgresql://') && !healthJson.includes(migrationUrl));
    const agentsJson = JSON.stringify(agentsRes.body.data);
    assert.ok(!agentsJson.includes('api_key_hash') && !agentsJson.includes('apiKeyHash'));

    // 9) Prove ownerPool ALSO blocked by Append-Only trigger on UPDATE/DELETE
    await assert.rejects(() => ownerPool.query("UPDATE public.super_admin_audit_logs SET reason = 'owner_tamper'"), (err: unknown) => (err as { code?: string })?.code === '42501');
    await assert.rejects(() => ownerPool.query('DELETE FROM public.super_admin_audit_logs'), (err: unknown) => (err as { code?: string })?.code === '42501');

    console.log('[superadmin:verify] PASS: 403 RBAC, append-only 42501, CLI seeder, 409 self-lockout/seats, cross-tenant PNG/PDF preview, plan editor, password recovery links, secret-free health/agents & audit verified.');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    if (createdVoucherIds.length > 0) await ownerPool.query('DELETE FROM public.vouchers WHERE id = ANY($1::uuid[])', [createdVoucherIds]);
    if (createdTenantIds.length > 0) await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    if (createdTempSuperUid) await ownerPool.query('DELETE FROM public.users WHERE uid = $1', [createdTempSuperUid]);
    const leftovers = await ownerPool.query("SELECT COUNT(*) AS cnt FROM public.tenants WHERE name LIKE 'شركة الاختبار %'");
    assert.equal(Number(leftovers.rows[0].cnt), 0);
    console.log(`LEFTOVER_TENANTS=${Number(leftovers.rows[0].cnt)}`);
    await ownerPool.end();
    await closePool();
    closeSseHub();
  }
}

export async function verifySuperAdminCLI(): Promise<void> {
  try {
    await verifySuperAdmin();
    process.exit(0);
  } catch (err) {
    console.error('[superadmin:verify] FAILED:', err);
    process.exit(1);
  }
}
