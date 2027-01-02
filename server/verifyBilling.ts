import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { httpJson, uploadReceiptPng } from './verifyBillingHelpers';

/**
 * Live end-to-end verification suite for T2B.3 (Libyan Local Billing, Bank Receipts,
 * Single-Use Vouchers, Super-Admin Approvals, Rate Limiter, Role & RLS Isolation).
 */
export async function verifyBilling(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];
  const createdVoucherIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // 0. Assert `vouchers` table denied (`42501`) and GUC-less redemption rejected
    await assert.rejects(() => appPool.query('SELECT * FROM public.vouchers'), (e: { code?: string }) => e.code === '42501');
    await assert.rejects(
      () => appPool.query("SELECT * FROM public.redeem_subscription_voucher('admin-root', $1)", ['a'.repeat(64)]),
      (e: { code?: string }) => e.code === '42501'
    );

    // 1. Register Tenant A (free trial), add regular staff user, expire trial -> 402
    const regARes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة الدفع التجريبية أ',
        companyNameEn: `BillA ${runSuffix}`,
        adminDisplayName: 'مدير أ',
        adminUsername: `billa_${runSuffix}`,
        adminPassword: 'BillingPass#2026',
      }),
    });
    assert.equal(regARes.status, 201);
    const dataA = regARes.body.data as { token: string; tenant: { id: string } };
    const tenantAId = dataA.tenant.id;
    const tokenA = dataA.token;
    createdTenantIds.push(tenantAId);

    const addStaffRes = await httpJson(
      baseUrl,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([
          { id: `staff-${runSuffix}`, username: `staff_${runSuffix}`, displayName: 'موظف عادي', password: 'StaffPass#2026', role: 'user' },
        ]),
      },
      tokenA
    );
    assert.equal(addStaffRes.status, 200);

    const staffToken = signAuthToken({
      id: `staff-${runSuffix}`,
      username: `staff_${runSuffix}`,
      displayName: 'موظف عادي',
      role: 'user',
      tenantId: tenantAId,
    });

    await ownerPool.query(
      "UPDATE public.subscriptions SET trial_ends_at = NOW() - INTERVAL '2 days', current_period_end = NOW() - INTERVAL '2 days' WHERE tenant_id = $1",
      [tenantAId]
    );
    await ownerPool.query("UPDATE public.tenants SET trial_ends_at = NOW() - INTERVAL '2 days' WHERE id = $1", [tenantAId]);

    assert.equal(
      (await httpJson(baseUrl, '/api/collection/customers/upsert', { method: 'POST', body: JSON.stringify([{ id: 'c1', name: 'محظور' }]) }, tokenA)).status,
      402
    );
    assert.equal((await uploadReceiptPng(baseUrl, '/api/storage/upload?category=receipts', tokenA)).status, 402);

    const gwRes = await httpJson(baseUrl, '/api/subscription/providers/sadad/initiate', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly' }) }, tokenA);
    assert.equal(gwRes.status, 501);
    assert.equal((gwRes.body.data as { status: string }).status, 'coming_soon');

    // (a) Regular employee denied payment endpoints (403 ADMIN_ROLE_REQUIRED)
    const staffUpload = await uploadReceiptPng(baseUrl, '/api/subscription/receipts/upload', staffToken);
    assert.equal(staffUpload.status, 403);
    assert.equal(staffUpload.body.code, 'ADMIN_ROLE_REQUIRED');
    const staffRedeem = await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: 'SHMS-TEST-1234-5678' }) }, staffToken);
    assert.equal(staffRedeem.status, 403);
    assert.equal(staffRedeem.body.code, 'ADMIN_ROLE_REQUIRED');

    // Exempt 402 receipt upload + pending_review submission
    const uploadRes = await uploadReceiptPng(baseUrl, '/api/subscription/receipts/upload', tokenA);
    assert.equal(uploadRes.status, 200);
    const uploaded = uploadRes.body.data as { storageKey: string };
    assert.ok(uploaded.storageKey.startsWith(`tenants/${tenantAId}/receipts/`));

    const refCode = `TRX-${runSuffix}`;
    const submitRes = await httpJson(
      baseUrl,
      '/api/subscription/receipts',
      {
        method: 'POST',
        body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'مصرف الجمهورية', bankReference: refCode, amount: 350, receiptStorageKey: uploaded.storageKey }),
      },
      tokenA
    );
    assert.equal(submitRes.status, 201);
    const createdReceipt = submitRes.body.data as { id: string; status: string; receiptUrl: string | null };
    assert.equal(createdReceipt.status, 'pending_review');
    assert.ok(createdReceipt.receiptUrl?.includes('/api/storage/signed'));

    const b64 = await ownerPool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.payment_receipts WHERE receipt_storage_key LIKE 'data:%' OR notes LIKE '%data:image%'");
    assert.equal(b64.rows[0]?.cnt ?? 0, 0, 'REMAINING_BASE64 must be 0');

    // (b) Duplicate normalized bank_reference rejected (409)
    const dupRef = await httpJson(
      baseUrl,
      '/api/subscription/receipts',
      {
        method: 'POST',
        body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'مصرف الجمهورية', bankReference: `  ${refCode.toLowerCase()}  `, amount: 350, receiptStorageKey: uploaded.storageKey }),
      },
      tokenA
    );
    assert.equal(dupRef.status, 409);
    assert.equal(dupRef.body.code, 'DUPLICATE_BANK_REFERENCE');

    // (c) Regular tenant admin denied /api/admin/* (403 SUPER_ADMIN_REQUIRED)
    assert.equal((await httpJson(baseUrl, '/api/admin/billing/receipts', {}, tokenA)).status, 403);
    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${createdReceipt.id}/approve`, { method: 'POST' }, tokenA)).status, 403);
    assert.equal((await httpJson(baseUrl, '/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ planCode: 'pro', count: 1 }) }, tokenA)).status, 403);

    // (d) Super-admin approval + 409 double-approval guard + reject workflow
    const superToken = signAuthToken({ id: `sa-${runSuffix}`, username: `super_${runSuffix}`, displayName: 'مدير المنصة', role: 'super_admin', tenantId: null });
    const pendingRes = await httpJson(baseUrl, '/api/admin/billing/receipts?status=pending_review', {}, superToken);
    assert.equal(pendingRes.status, 200);
    assert.ok((pendingRes.body.data as Array<{ id: string }>).some((r) => r.id === createdReceipt.id));

    const approveRes = await httpJson(baseUrl, `/api/admin/billing/receipts/${createdReceipt.id}/approve`, { method: 'POST' }, superToken);
    assert.equal(approveRes.status, 200);
    assert.equal((approveRes.body.data as { status: string }).status, 'approved');

    const doubleApprove = await httpJson(baseUrl, `/api/admin/billing/receipts/${createdReceipt.id}/approve`, { method: 'POST' }, superToken);
    assert.equal(doubleApprove.status, 409);
    assert.equal(doubleApprove.body.code, 'RECEIPT_ALREADY_REVIEWED');

    const subA = (await httpJson(baseUrl, '/api/subscription/status', {}, tokenA)).body.data as { planCode: string; status: string; isReadOnly: boolean; features: string[] };
    assert.equal(subA.planCode, 'pro');
    assert.equal(subA.status, 'active');
    assert.equal(subA.isReadOnly, false);
    assert.ok(subA.features.includes('hr'));

    const rejSubmit = await httpJson(
      baseUrl,
      '/api/subscription/receipts',
      { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'مصرف النوران', bankReference: `REJ-${runSuffix}`, amount: 350, receiptStorageKey: uploaded.storageKey }) },
      tokenA
    );
    assert.equal(rejSubmit.status, 201);
    const rejRes = await httpJson(
      baseUrl,
      `/api/admin/billing/receipts/${(rejSubmit.body.data as { id: string }).id}/reject`,
      { method: 'POST', body: JSON.stringify({ rejectionReason: 'رقم الإشعار غير واضح' }) },
      superToken
    );
    assert.equal(rejRes.status, 200);
    assert.equal((rejRes.body.data as { status: string }).status, 'rejected');

    // Phase 3: semi-annual receipt is invoiced at plans.price_semiannual and extends the period ~180 days
    // Prices are editable from the admin panel, so compare with the current one.
    const semiPrice = Number((await ownerPool.query<{ price: string }>("SELECT price_semiannual AS price FROM public.plans WHERE code = 'pro'")).rows[0].price);
    const semiSubmit = await httpJson(
      baseUrl,
      '/api/subscription/receipts',
      { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'semiannual', bankName: 'مصرف الجمهورية', bankReference: `SEMI-${runSuffix}`, amount: semiPrice, receiptStorageKey: uploaded.storageKey }) },
      tokenA
    );
    assert.equal(semiSubmit.status, 201);
    const beforeSemiEnd = new Date(((await httpJson(baseUrl, '/api/subscription/status', {}, tokenA)).body.data as { currentPeriodEnd: string }).currentPeriodEnd).getTime();
    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${(semiSubmit.body.data as { id: string }).id}/approve`, { method: 'POST' }, superToken)).status, 200);
    const semiStatusA = (await httpJson(baseUrl, '/api/subscription/status', {}, tokenA)).body.data as { billingCycle: string; currentPeriodEnd: string };
    assert.equal(semiStatusA.billingCycle, 'semiannual');
    assert.ok(new Date(semiStatusA.currentPeriodEnd).getTime() >= beforeSemiEnd + 179 * 86400 * 1000);
    const semiInvoices = (await httpJson(baseUrl, '/api/subscription/invoices', {}, tokenA)).body.data as Array<{ billingCycle: string; subtotal: number }>;
    const semiInvoice = semiInvoices.find((inv) => inv.billingCycle === 'semiannual');
    assert.ok(semiInvoice, 'approved semi-annual receipt issues an invoice');
    assert.equal(Number(semiInvoice.subtotal), semiPrice);

    // (e) Super-admin generates vouchers, Tenant B redeems + cumulative extension + replay blocked
    const genVoucherRes = await httpJson(
      baseUrl,
      '/api/admin/vouchers',
      { method: 'POST', body: JSON.stringify({ planCode: 'enterprise', billingCycle: 'monthly', durationDays: 30, count: 1 }) },
      superToken
    );
    assert.equal(genVoucherRes.status, 201);
    const voucherObj = (genVoucherRes.body.data as Array<{ id: string; code: string }>)[0];
    createdVoucherIds.push(voucherObj.id);

    const regBRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone: '0912345678', companyName: 'شركة الدفع التجريبية ب', companyNameEn: `BillB ${runSuffix}`, adminDisplayName: 'مدير ب', adminUsername: `billb_${runSuffix}`, adminPassword: 'BillingPass#2026' }),
    });
    assert.equal(regBRes.status, 201);
    const dataB = regBRes.body.data as { token: string; tenant: { id: string } };
    const tenantBId = dataB.tenant.id;
    const tokenB = dataB.token;
    createdTenantIds.push(tenantBId);

    const beforeEndMs = new Date(((await httpJson(baseUrl, '/api/subscription/status', {}, tokenB)).body.data as { currentPeriodEnd: string }).currentPeriodEnd).getTime();

    const redeemRes = await httpJson(
      baseUrl,
      '/api/subscription/vouchers/redeem',
      { method: 'POST', body: JSON.stringify({ code: `  ${voucherObj.code.toLowerCase().replace(/-/g, ' ')} ` }) },
      tokenB
    );
    assert.equal(redeemRes.status, 200);
    const redeemData = redeemRes.body.data as { planCode: string; status: string; currentPeriodEnd: string };
    assert.equal(redeemData.planCode, 'enterprise');
    assert.equal(redeemData.status, 'active');
    assert.ok(new Date(redeemData.currentPeriodEnd).getTime() >= beforeEndMs + 29 * 86400 * 1000);

    const replayRes = await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: voucherObj.code }) }, tokenA);
    assert.equal(replayRes.status, 409);
    assert.equal(replayRes.body.code, 'VOUCHER_ALREADY_REDEEMED');

    // Phase 3: semi-annual vouchers default to 180 days (redemption itself shares the per-IP limiter below)
    const semiVoucherRes = await httpJson(baseUrl, '/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ planCode: 'enterprise', billingCycle: 'semiannual', count: 1 }) }, superToken);
    assert.equal(semiVoucherRes.status, 201);
    const semiVoucher = (semiVoucherRes.body.data as Array<{ id: string; code: string; durationDays: number }>)[0];
    createdVoucherIds.push(semiVoucher.id);
    assert.equal(semiVoucher.durationDays, 180);

    // (f) RLS isolation + downgrade seat conflict (409) + 429 rate limiter
    const listA = (await httpJson(baseUrl, '/api/subscription/receipts', {}, tokenA)).body.data as Array<{ tenantId: string }>;
    const listB = (await httpJson(baseUrl, '/api/subscription/receipts', {}, tokenB)).body.data as Array<{ tenantId: string }>;
    assert.ok(listA.length >= 2 && listA.every((r) => r.tenantId === tenantAId));
    assert.ok(listB.length === 1 && listB[0].tenantId === tenantBId);

    const svRes = await httpJson(baseUrl, '/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ planCode: 'starter', billingCycle: 'monthly', count: 1 }) }, superToken);
    const starterVoucher = (svRes.body.data as Array<{ id: string; code: string }>)[0];
    createdVoucherIds.push(starterVoucher.id);

    assert.equal(
      (
        await httpJson(
          baseUrl,
          '/api/collection/users/upsert',
          {
            method: 'POST',
            body: JSON.stringify([
              { id: `u2-${runSuffix}`, username: `u2_${runSuffix}`, displayName: 'م2', password: 'Pass#2026', role: 'user' },
              { id: `u3-${runSuffix}`, username: `u3_${runSuffix}`, displayName: 'م3', password: 'Pass#2026', role: 'user' },
              { id: `u4-${runSuffix}`, username: `u4_${runSuffix}`, displayName: 'م4', password: 'Pass#2026', role: 'user' },
            ]),
          },
          tokenB
        )
      ).status,
      200
    );

    const conflictRes = await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: starterVoucher.code }) }, tokenB);
    assert.equal(conflictRes.status, 409);
    assert.equal(conflictRes.body.code, 'PLAN_USER_SEAT_CONFLICT');

    // Rate limit (attempts 4 & 5 return 400 VOUCHER_INVALID, attempt 6 triggers 429)
    assert.equal((await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: 'SHMS-NOPE-1111-2222' }) }, tokenB)).status, 400);
    assert.equal((await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: 'SHMS-NOPE-3333-4444' }) }, tokenB)).status, 400);
    const limitedRes = await httpJson(baseUrl, '/api/subscription/vouchers/redeem', { method: 'POST', body: JSON.stringify({ code: 'SHMS-NOPE-5555-6666' }) }, tokenB);
    assert.equal(limitedRes.status, 429);
    assert.equal(limitedRes.body.code, 'VOUCHER_RATE_LIMITED');

    console.log(
      'REMAINING_BASE64=0\n[Billing Verify] PASSED: 402 exempt receipt upload + pending_review, 409 dup ref, 403 RBAC/super_admin, 409 double approve, voucher normalize/redeem + cumulative period, semi-annual receipt invoice + 180-day voucher, 409 downgrade seat conflict, 429 rate limit & RLS verified.'
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    for (const tid of createdTenantIds) {
      fs.rmSync(path.join(process.cwd(), 'storage', 'tenants', tid), { recursive: true, force: true });
    }
    if (createdVoucherIds.length > 0) {
      await ownerPool.query('DELETE FROM public.vouchers WHERE id = ANY($1::uuid[])', [createdVoucherIds]);
    }
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE slug LIKE 'billa-%' OR slug LIKE 'billb-%'");
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    assert.equal(leftover.rows[0]?.cnt ?? -1, 0);
    await ownerPool.end();
    await appPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifyBillingCLI(): Promise<void> {
  try {
    await verifyBilling();
    process.exit(0);
  } catch (err) {
    console.error('[Billing Verify] FAILED:', err);
    process.exit(1);
  }
}
