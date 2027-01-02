import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';

interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

interface SaleData {
  duplicate: boolean;
  invoice: {
    id: string;
    date: string;
    customerName: string;
    customerId: string | null;
    netTotal: number;
    paidAmount: number;
    notes: string | null;
    source: string;
    items: Array<Record<string, unknown>>;
  };
  payments: Array<{ method: string; amount: number; date: string; invoiceId: string | null }>;
}

async function httpJson(baseUrl: string, reqPath: string, init: RequestInit = {}, token?: string): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

/**
 * Live verification of quick sale (docs/design/quick-sale-pos.md): one transaction per sale, repeat
 * safety, cashier limits, who may change layouts, the day summary and tenant isolation.
 */
export async function verifyPos(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured');
  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const register = async (label: string) => {
      const res = await httpJson(baseUrl, '/api/auth/register', post({
        phone: '0912345678',
        companyName: `شركة البيع ${label}`,
        companyNameEn: `PosCo ${label} ${runSuffix}`,
        adminDisplayName: 'المدير',
        adminUsername: `pos${label}_${runSuffix}`,
        adminPassword: 'QuickSalePass#2026',
      }));
      assert.equal(res.status, 201);
      const data = res.body.data as { token: string; tenant: { id: string } };
      createdTenantIds.push(data.tenant.id);
      return { token: data.token, tenantId: data.tenant.id };
    };
    const { token, tenantId } = await register('a');
    const other = await register('b');

    const upsert = async (table: string, rows: unknown[], t = token) =>
      (await httpJson(baseUrl, `/api/collection/${table}/upsert`, post(rows), t)).status;
    const list = async (table: string, t = token) =>
      (await httpJson(baseUrl, `/api/collection/${table}`, {}, t)).body.data as Array<Record<string, unknown>>;
    let n = 0;
    const sell = (sale: Record<string, unknown>, t = token) =>
      httpJson(baseUrl, '/api/pos/sales', post({ clientSaleId: `verify-${runSuffix}-${++n}`, ...sale }), t);
    const cashier = (id: string, actions: string[]) =>
      signAuthToken({
        id,
        username: id,
        displayName: `كاشير ${id}`,
        role: 'user',
        tenantId,
        allowedPages: ['pos'],
        permissions: { pos: actions },
      } as Parameters<typeof signAuthToken>[0]);

    // Fixtures
    assert.equal(await upsert('customers', [{ id: 'C1', name: 'عميل البيع' }]), 200);
    assert.equal(
      await upsert('master_materials', [
        { id: 'M1', name: 'برغي', defaultPrice: 10, unit: 'قطعة' },
        { id: 'M2', name: 'ستيكر', defaultPrice: 40, unit: 'م²', priceTiers: [{ name: 'عادي', price: 45 }, { name: 'لامع', price: 55 }] },
      ]),
      200
    );
    assert.equal(
      await upsert('work_orders', [
        {
          id: 'WO-1',
          customerName: 'معرض',
          items: [
            { serialNumber: 'SN-1', desc: 'باب', mfgStatus: 'جاهز', sellPrice: 300 },
            { serialNumber: 'SN-2', desc: 'شباك', mfgStatus: 'قيد التصنيع', sellPrice: 200 },
          ],
        },
      ]),
      200
    );
    const bolt = { kind: 'material', materialId: 'M1', desc: 'برغي', qty: 2, unitPrice: 10 };
    const cash = (amount: number) => [{ method: 'cash', amount }];

    // 1. Cash sale: final invoice, voucher and sold serial together; typed name on the notes only
    const first = await sell({
      clientSaleId: `verify-${runSuffix}-first`,
      customer: { name: 'سالم', phone: '0910000000' },
      lines: [bolt, { kind: 'product', serialNumber: 'SN-1', desc: 'باب', qty: 1, unitPrice: 300 }],
      payments: [{ method: 'cash', amount: 120 }, { method: 'card', amount: 200 }],
    });
    assert.equal(first.status, 201, JSON.stringify(first.body));
    const sale = first.body.data as SaleData;
    assert.equal(sale.invoice.customerName, 'عميل نقدي');
    assert.equal(sale.invoice.customerId, null);
    assert.equal(sale.invoice.source, 'pos');
    assert.equal(sale.invoice.netTotal, 320);
    assert.equal(sale.invoice.paidAmount, 320);
    assert.match(String(sale.invoice.notes), /سالم/);
    assert.equal(sale.payments.length, 2);
    assert.ok(sale.payments.every((p) => p.date === sale.invoice.date), 'vouchers and invoice must share the day');
    const order = (await list('work_orders'))[0] as { items: Array<{ serialNumber: string; status?: string }> };
    assert.equal(order.items.find((i) => i.serialNumber === 'SN-1')?.status, 'مباع');
    assert.notEqual(order.items.find((i) => i.serialNumber === 'SN-2')?.status, 'مباع');

    // 2. The same sale id returns the first invoice and makes nothing new
    const again = await sell({ clientSaleId: `verify-${runSuffix}-first`, lines: [bolt], payments: cash(20) });
    assert.equal(again.status, 200);
    assert.equal((again.body.data as SaleData).duplicate, true);
    assert.equal((again.body.data as SaleData).invoice.id, sale.invoice.id);
    const twinId = `verify-${runSuffix}-twin`;
    const twins = await Promise.all([1, 2].map(() => sell({ clientSaleId: twinId, lines: [bolt], payments: cash(20) })));
    assert.equal(new Set(twins.map((t) => (t.body.data as SaleData).invoice.id)).size, 1);
    assert.equal((await list('invoices')).length, 2);

    // 3. Refused sales leave nothing behind (and their id stays usable)
    const product = (sn: string) => ({ kind: 'product', serialNumber: sn, desc: 'منتج', qty: 1, unitPrice: 200 });
    assert.equal((await sell({ lines: [{ ...product('SN-1'), unitPrice: 300 }], payments: cash(300) })).status, 409);
    assert.equal((await sell({ lines: [product('SN-2')], payments: cash(200) })).status, 409);
    assert.equal((await sell({ lines: [bolt], payments: cash(5) })).body.code, 'CASH_MUST_PAY_IN_FULL');
    assert.equal((await sell({ lines: [bolt], payments: cash(25) })).body.code, 'OVERPAID');
    assert.equal((await sell({ lines: [], payments: [] })).status, 400);
    assert.equal((await list('invoices')).length, 2);

    // 4. On account for a registered customer
    const credit = await sell({ customer: { id: 'C1' }, lines: [bolt], payments: cash(5) });
    assert.equal(credit.status, 201);
    assert.equal((credit.body.data as SaleData).invoice.paidAmount, 5);

    // 4b. A registered customer's excess: the invoice takes its total, the rest is a voucher on their account
    // that settles the 15 left above and keeps 15 as credit
    const over = await sell({ customer: { id: 'C1' }, lines: [bolt], payments: cash(50) });
    assert.equal(over.status, 201, JSON.stringify(over.body));
    const overData = over.body.data as SaleData;
    assert.equal(overData.invoice.paidAmount, 20);
    assert.deepEqual(overData.payments.map((p) => [p.amount, p.invoiceId]), [[20, overData.invoice.id], [30, null]]);
    const settled = (await list('invoices')).find((i) => (i as { id: string }).id === (credit.body.data as SaleData).invoice.id) as {
      paidAmount: number;
    };
    assert.equal(settled.paidAmount, 20);

    // A discount above the subtotal and a phone with letters are refused, for the manager too
    assert.equal((await sell({ lines: [bolt], discountType: 'fixed', discountValue: 30, payments: [] })).body.code, 'DISCOUNT_TOO_LARGE');
    assert.equal((await sell({ customer: { name: 'سالم', phone: 'abc12' }, lines: [bolt], payments: cash(20) })).body.code, 'INVALID_PHONE');

    // 5. A cashier's limits: catalogue prices, layout discount, credit, payment methods
    const seller = cashier('u-cashier', ['view', 'sell']);
    assert.equal((await sell({ lines: [bolt], payments: cash(20) }, cashier('u-view', ['view']))).status, 403);
    assert.equal((await sell({ lines: [{ ...bolt, unitPrice: 9 }], payments: cash(18) }, seller)).body.code, 'PRICE_EDIT_DENIED');
    const tier = { kind: 'material', materialId: 'M2', priceTier: 'لامع', desc: 'ستيكر', qty: 1, unitPrice: 55 };
    assert.equal((await sell({ lines: [tier], payments: cash(55) }, seller)).status, 201);
    assert.equal((await sell({ lines: [{ ...tier, unitPrice: 45 }], payments: cash(45) }, seller)).body.code, 'PRICE_EDIT_DENIED');
    const discounted = { lines: [bolt], discountType: 'percent', discountValue: 10, payments: cash(18) };
    assert.equal((await sell(discounted, seller)).body.code, 'DISCOUNT_DENIED');
    assert.equal((await sell({ customer: { id: 'C1' }, lines: [bolt], payments: [] }, seller)).body.code, 'CREDIT_DENIED');

    // 6. Only someone with `configure` may change the layouts that hold those limits
    const layout = {
      id: 'L1',
      name: 'لوحة',
      pages: [{ id: 'p', name: 'الأولى', buttons: [] }],
      settings: { maxDiscountPercent: 10, paymentMethods: ['cash'] },
      isDefault: true,
    };
    assert.equal(await upsert('pos_layouts', [layout], seller), 403);
    assert.equal(await upsert('pos_layouts', [layout], cashier('u-boss', ['view', 'configure'])), 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/pos_layouts/delete', post({ ids: ['L1'] }), seller)).status, 403);
    assert.equal((await sell(discounted, seller)).status, 201);
    assert.equal((await sell({ ...discounted, discountValue: 11, payments: cash(17.8) }, seller)).body.code, 'DISCOUNT_DENIED');
    assert.equal((await sell({ lines: [bolt], payments: [{ method: 'card', amount: 20 }] }, seller)).body.code, 'METHOD_NOT_ALLOWED');
    // A layout assigned to this cashier wins over the default.
    assert.equal(await upsert('pos_layouts', [{ ...layout, id: 'L2', isDefault: false, settings: {}, assignedUserIds: ['u-cashier'] }]), 200);
    assert.equal((await sell(discounted, seller)).body.code, 'DISCOUNT_DENIED');

    // 7. Today's summary: 320 + 20 + 20 + 20 + 55 + 18; the excess of 30 is in the till and paid the 15 on account
    assert.equal((await httpJson(baseUrl, '/api/pos/summary', {}, seller)).status, 403);
    const summary = (await httpJson(baseUrl, '/api/pos/summary', {}, token)).body.data as {
      count: number;
      netTotal: number;
      paid: number;
      onAccount: number;
      byMethod: Array<{ method: string; amount: number }>;
      byCashier: Array<{ name: string; count: number; netTotal: number }>;
    };
    assert.deepEqual(
      [summary.count, summary.netTotal, summary.paid, summary.onAccount],
      [6, 453, 468, 0],
      JSON.stringify(summary)
    );
    assert.deepEqual(Object.fromEntries(summary.byMethod.map((m) => [m.method, m.amount])), { cash: 268, card: 200 });
    assert.deepEqual(
      summary.byCashier.map((c) => [c.name, c.count, c.netTotal]),
      [['المدير', 4, 380], ['كاشير u-cashier', 2, 73]]
    );

    // 7b. Returns (استرجاع): the invoice moves to the archive, its product is sellable again, and the money
    // is paid back the way it came (cash customer) or kept as the registered customer's credit.
    const giveBack = (id: string, mode: string | null, t = token) =>
      httpJson(baseUrl, `/api/invoices/${encodeURIComponent(id)}/return`, post({ mode }), t);
    assert.equal((await giveBack(sale.invoice.id, 'refund', seller)).status, 403, 'pos.sell alone may not return');
    assert.equal((await giveBack(sale.invoice.id, 'credit')).body.code, 'CASH_CUSTOMER_REFUND_ONLY');
    assert.equal((await giveBack(sale.invoice.id, null)).body.code, 'CASH_CUSTOMER_REFUND_ONLY');
    const back = await giveBack(sale.invoice.id, 'refund', cashier('u-returns', ['view', 'return']));
    assert.equal(back.status, 200, JSON.stringify(back.body));
    const backData = back.body.data as {
      paid: number;
      mode: string;
      refunds: Array<{ id: string; amount: number; method: string; direction: string; partyType: string }>;
      restoredSerials: string[];
    };
    assert.equal(backData.paid, 320);
    assert.deepEqual(backData.refunds.map((r) => [r.method, r.amount, r.direction, r.partyType]), [
      ['card', 200, 'out', 'customer'],
      ['cash', 120, 'out', 'customer'],
    ]);
    assert.deepEqual(backData.restoredSerials, ['SN-1']);
    assert.equal((await giveBack(sale.invoice.id, 'refund')).status, 404, 'an invoice is returned once');
    assert.ok(!(await list('invoices')).some((i) => i.id === sale.invoice.id));
    const archived = (await list('deleted_invoices')).find((i) => i.id === sale.invoice.id) as Record<string, unknown>;
    assert.deepEqual(
      [archived?.archiveReason, archived?.returnMode, archived?.returnedPaid, archived?.source],
      ['returned', 'refund', 320, 'pos']
    );
    const restored = (await list('work_orders'))[0] as { items: Array<{ serialNumber: string; status?: string }> };
    assert.equal(restored.items.find((i) => i.serialNumber === 'SN-1')?.status, 'جاهز');
    const refundDelete = await httpJson(baseUrl, `/api/payments/${backData.refunds[0].id}`, { method: 'DELETE' }, token);
    assert.equal(refundDelete.status, 409, 'a refund stays with its return');
    // The product can be sold again.
    assert.equal((await sell({ lines: [{ kind: 'product', serialNumber: 'SN-1', desc: 'باب', qty: 1, unitPrice: 300 }], payments: cash(300) })).status, 201);
    // Registered customer, kept as credit: C1's first invoice (20: 5 paid at the till + 15 of the excess) is
    // returned; its 20 becomes credit (35 in all) and pays the next sale on account.
    const creditInvoiceId = (credit.body.data as SaleData).invoice.id;
    assert.equal((await giveBack(creditInvoiceId, null)).body.code, 'RETURN_MODE_REQUIRED');
    const kept = await giveBack(creditInvoiceId, 'credit');
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    assert.deepEqual(
      [(kept.body.data as { paid: number }).paid, (kept.body.data as { refunds: unknown[] }).refunds.length],
      [20, 0]
    );
    const statementOf = async () =>
      (await httpJson(baseUrl, '/api/statements/customer/C1', {}, token)).body.data as { closingBalance: number };
    assert.equal((await statementOf()).closingBalance, -35, 'the returned invoice leaves 35 of credit');
    const nextSale = await sell({ customer: { id: 'C1' }, lines: [bolt], payments: [] });
    assert.equal(nextSale.status, 201, JSON.stringify(nextSale.body));
    assert.equal((nextSale.body.data as SaleData).invoice.paidAmount, 20, 'the credit pays the next sale');
    assert.equal((await statementOf()).closingBalance, -15);
    // An unpaid quick sale (a customer with no credit) returns with no money movement.
    assert.equal(await upsert('customers', [{ id: 'C2', name: 'عميل آجل' }]), 200);
    const unpaid = await sell({ customer: { id: 'C2' }, lines: [{ kind: 'custom', desc: 'خدمة', qty: 1, unitPrice: 500 }], payments: [] });
    assert.equal(unpaid.status, 201, JSON.stringify(unpaid.body));
    const unpaidBack = await giveBack((unpaid.body.data as SaleData).invoice.id, null);
    assert.equal(unpaidBack.status, 200, JSON.stringify(unpaidBack.body));
    const unpaidData = unpaidBack.body.data as { paid: number; mode: unknown; refunds: unknown[] };
    assert.deepEqual([unpaidData.paid, unpaidData.mode, unpaidData.refunds.length], [0, null, 0]);
    assert.equal(
      ((await httpJson(baseUrl, '/api/statements/customer/C2', {}, token)).body.data as { closingBalance: number }).closingBalance,
      0
    );
    // The till: receipts of the returned cash sale still came in today and its refunds went out, so cash is
    // 268 − 120 + 300 (the product sold again) and card 200 − 200; the credit return moves no money.
    const afterReturns = (await httpJson(baseUrl, '/api/pos/summary', {}, token)).body.data as {
      count: number;
      netTotal: number;
      paid: number;
      byMethod: Array<{ method: string; amount: number }>;
      returns: { count: number; netTotal: number; refunded: number };
      sales: Array<{ id: string }>;
    };
    assert.deepEqual(Object.fromEntries(afterReturns.byMethod.map((m) => [m.method, m.amount])), { cash: 448 });
    assert.equal(afterReturns.paid, 448);
    assert.deepEqual(afterReturns.returns, { count: 3, netTotal: 840, refunded: 320 });
    assert.deepEqual([afterReturns.count, afterReturns.netTotal], [6, 433]);
    assert.ok(!afterReturns.sales.some((x) => x.id === sale.invoice.id));

    // 7c. The cash customer: made with the company, fixed, and its account comes back to zero
    const customersNow = (await list('customers')) as Array<{ id: string; name: string; isCash?: boolean }>;
    const cashParty = customersNow.filter((c) => c.isCash);
    assert.deepEqual(cashParty.map((c) => c.name), ['عميل نقدي']);
    const cashId = cashParty[0].id;
    const remove = (id: string) => httpJson(baseUrl, '/api/collection/customers/delete', post({ ids: [id] }), token);
    assert.equal(await upsert('customers', [{ ...cashParty[0], name: 'زبون' }]), 409);
    assert.equal(await upsert('customers', [{ ...cashParty[0], openingBalance: 50 }]), 409);
    assert.equal(await upsert('customers', [{ id: 'C-TWIN', name: ' عميل نقدي ' }]), 409);
    assert.equal(await upsert('customers', [cashParty[0]]), 200, 'an unchanged row in a batch is fine');
    assert.equal(await upsert('customers', [{ id: 'C2', name: 'عميل آجل', isCash: true }]), 200);
    assert.equal((await remove(cashId)).status, 409);
    assert.equal((await remove(`${cashId}.0`)).status, 409);
    assert.equal((await list('customers')).filter((c) => c.isCash).length, 1, 'clients cannot set the mark');
    type CashStatement = { isCash: boolean; closingBalance: number; lines: Array<{ ref: string }> };
    const cashStatement = async () =>
      (await httpJson(baseUrl, `/api/statements/customer/${cashId}`, {}, token)).body.data as CashStatement;
    const before = await cashStatement();
    assert.deepEqual([before.isCash, before.closingBalance], [true, 0]);
    assert.ok(before.lines.length > 0, 'walk-in sales are on its statement');
    assert.equal((await sell({ customer: { id: cashId }, lines: [bolt], payments: [] })).body.code, 'CASH_MUST_PAY_IN_FULL');
    const viaId = await sell({ customer: { id: cashId, name: 'سالم' }, lines: [bolt], payments: cash(20) });
    assert.equal(viaId.status, 201, JSON.stringify(viaId.body));
    assert.equal((await giveBack((viaId.body.data as SaleData).invoice.id, 'credit')).body.code, 'CASH_CUSTOMER_REFUND_ONLY');
    assert.equal((await giveBack((viaId.body.data as SaleData).invoice.id, 'refund')).status, 200);
    assert.equal((await cashStatement()).closingBalance, 0);
    const deposit = await httpJson(
      baseUrl,
      '/api/payments',
      post({ partyType: 'customer', partyId: cashId, amount: 10, method: 'cash' }),
      token
    );
    assert.equal(deposit.body.code, 'CASH_CUSTOMER_NO_CREDIT', JSON.stringify(deposit.body));
    const cashBalance = ((await httpJson(baseUrl, '/api/balances/customer', {}, token)).body.data as Array<{ partyId: string; isCash: boolean; balance: number }>).filter((b) => b.isCash);
    assert.deepEqual(cashBalance.map((b) => [b.partyId, b.balance]), [[cashId, 0]]);

    // 7d. The summary of an earlier day
    const dayOf = (date: string) => httpJson(baseUrl, `/api/pos/summary?date=${date}`, {}, token);
    await ownerPool.query("UPDATE public.invoices SET date = '2026-01-05' WHERE tenant_id = $1 AND id = $2", [tenantId, overData.invoice.id]);
    const past = (await dayOf('2026-01-05')).body.data as { date: string; count: number; netTotal: number };
    assert.deepEqual([past.date, past.count, past.netTotal], ['2026-01-05', 1, 20]);
    assert.equal(((await dayOf('2026-01-04')).body.data as { count: number }).count, 0);
    for (const bad of ['2099-01-01', '2026-13-40', '2026-02-30', 'x']) assert.equal((await dayOf(bad)).status, 400, bad);

    // 8. Another company sees none of it and cannot sell its stock
    assert.equal((await list('pos_layouts', other.token)).length, 0);
    assert.equal(((await httpJson(baseUrl, '/api/pos/summary', {}, other.token)).body.data as { count: number }).count, 0);
    assert.equal((await sell({ lines: [bolt], payments: cash(20) }, other.token)).body.code, 'MATERIAL_NOT_FOUND');
    const sameId = await sell(
      { clientSaleId: `verify-${runSuffix}-first`, lines: [{ kind: 'custom', desc: 'بند', qty: 1, unitPrice: 7 }], payments: cash(7) },
      other.token
    );
    assert.equal(sameId.status, 201, 'a sale id used by another company must not collide');

    console.log('[POS Verify] PASSED: atomic sale (invoice, split vouchers, sold serial, shared day), repeat-safe sale ids (sequential and concurrent), refused sales leave nothing, on-account sales, cashier limits (price, tier, discount, credit, methods), layouts writable only with pos.configure, assigned layout first, day summary, returns (refund by method, kept credit, unpaid, product sellable again, refund locked, till), the fixed cash customer, the summary of an earlier day and tenant isolation verified.');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server.close(() => r()));
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyPosCLI(): Promise<void> {
  try {
    await verifyPos();
  } catch (err: unknown) {
    console.error('[POS Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
