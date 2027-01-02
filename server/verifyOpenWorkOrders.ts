import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';

interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

interface OrderData {
  id: string;
  status: 'open' | 'closed';
  invoiceId: string | null;
  customerId: string;
  budget: number | null;
  lines: Array<{ unit: string }>;
  totals: { spent: number; markup: number; due: number; paid: number; remaining: number };
  payments: Array<{ id: string; amount: number }>;
}

async function httpJson(baseUrl: string, reqPath: string, init: RequestInit = {}, token?: string): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/**
 * Live verification of open work orders (migration 041): totals with the contractor's percentage, deposits
 * kept on the order (not spread over older invoices), closing into a one-line final invoice,
 * the lock after closing, the overpaid guard, the customer statement and tenant isolation.
 */
export async function verifyOpenWorkOrders(): Promise<void> {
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
      const res = await httpJson(baseUrl, '/api/auth/register', send('POST', {
        phone: '0912345678',
        companyName: `شركة المقاولات ${label}`,
        companyNameEn: `OwoCo ${label} ${runSuffix}`,
        adminDisplayName: 'المدير',
        adminUsername: `owo${label}_${runSuffix}`,
        adminPassword: 'OpenOrderPass#2026',
      }));
      assert.equal(res.status, 201, JSON.stringify(res.body));
      const data = res.body.data as { token: string; tenant: { id: string } };
      createdTenantIds.push(data.tenant.id);
      return { token: data.token };
    };
    const { token } = await register('a');
    const other = await register('b');
    const api = (path: string, init: RequestInit = {}, t = token) => httpJson(baseUrl, `/api/open-work-orders${path}`, init, t);
    const order = (r: HttpJsonResult) => r.body.data as OrderData;

    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', send('POST', [
      { id: 'C1', name: 'عميل المقاولات' },
      { id: 'C2', name: 'عميل آخر' },
    ]), token)).status, 200);
    // An older unpaid invoice: a deposit on the order must not settle it.
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', send('POST', [{
      id: `OLD-${runSuffix}`, date: '2026-01-05', customerId: 'C1', customerName: 'عميل المقاولات', type: 'نهائية',
      items: [{ desc: 'قديم', qty: 1, unitPrice: 100, total: 100 }], total: 100, netTotal: 100,
    }]), token)).status, 200);

    // 1. Create: customer must exist; totals = spent + 20%
    assert.equal((await api('', send('POST', { title: 'ترميم', customerId: 'NOPE' }))).body.code, 'CUSTOMER_NOT_FOUND');
    const lines = [
      { id: 'a', date: '2026-12-01', kind: 'materials', desc: 'إسمنت', qty: 10, unit: ' كيس ', unitCost: 100 },
      { id: 'b', date: '2026-12-03', kind: 'labour', desc: 'عمال', qty: 1, unitCost: 500 },
    ];
    const created = await api('', send('POST', {
      title: 'ترميم فيلا', customerId: 'C1', site: 'طرابلس', startDate: '2026-12-01', deliveryDate: '2027-01-15', budget: 5000.5, lines,
    }));
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const o1 = order(created);
    assert.match(o1.id, /^OWO-\d{4}-\d{4}$/);
    assert.deepEqual([o1.totals.spent, o1.totals.markup, o1.totals.due], [1500, 300, 1800]);

    // The unit is kept per line («بند» when none is sent); the budget is kept and does not change the value
    assert.deepEqual([o1.budget, o1.lines.map((l) => l.unit)], [5000.5, ['كيس', 'بند']]);
    // Delivery may not come before the start, on a new order or a saved one
    const badDates = { title: 'x', customerId: 'C1', startDate: '2026-12-10', deliveryDate: '2026-12-09', lines };
    for (const r of [await api('', send('POST', badDates)), await api(`/${o1.id}`, send('PUT', badDates))]) {
      assert.equal(r.status, 400);
      assert.match(String(r.body.error), /تاريخ التسليم/);
    }
    assert.equal((await api('', send('POST', { title: 'x', customerId: 'C1', budget: -1 }))).status, 400);

    // 2. Deposit: on the order, not on the older invoice
    const dep = await api(`/${o1.id}/payments`, send('POST', { amount: 600, method: 'cash' }));
    assert.equal(dep.status, 201, JSON.stringify(dep.body));
    const afterDep = (dep.body.data as { order: OrderData }).order;
    assert.deepEqual([afterDep.totals.paid, afterDep.totals.remaining], [600, 1200]);
    const invoicesNow = (await httpJson(baseUrl, '/api/collection/invoices', {}, token)).body.data as Array<{ id: string; paidAmount: number }>;
    assert.equal(invoicesNow.find((i) => i.id === `OLD-${runSuffix}`)?.paidAmount, 0, 'deposit must not settle older invoices');

    // 3. Edits: percentage per order; the customer is fixed once money is taken
    const edited = await api(`/${o1.id}`, send('PUT', { title: 'ترميم فيلا', customerId: 'C1', markupPercent: 20, lines: [...lines, { id: 'c', date: '2026-12-04', kind: 'transport', desc: 'نقل', qty: 1, unitCost: 100 }] }));
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.equal(order(edited).totals.due, 1920);
    assert.equal(order(edited).budget, null);
    assert.equal((await api(`/${o1.id}`, send('PUT', { title: 'x', customerId: 'C2', lines }))).body.code, 'CUSTOMER_LOCKED');

    // 4. Close into a final invoice: one line with the job's name and final value; it carries the deposit
    const closed = await api(`/${o1.id}/close`, { method: 'POST' });
    assert.equal(closed.status, 200, JSON.stringify(closed.body));
    const { invoiceId } = closed.body.data as { invoiceId: string };
    const inv = ((await httpJson(baseUrl, '/api/collection/invoices', {}, token)).body.data as Array<{
      id: string; netTotal: number; paidAmount: number; type: string; source: string; items: Array<{ desc: string; total: number; requestedQty: number; sellPrice: number }>;
    }>).find((i) => i.id === invoiceId);
    assert.ok(inv, 'final invoice exists');
    assert.deepEqual([inv.type, inv.source, inv.netTotal, inv.paidAmount], ['نهائية', 'open_work_order', 1920, 600]);
    assert.deepEqual(
      inv.items.map((i) => [i.desc, i.requestedQty, i.sellPrice, i.total]),
      [['ترميم فيلا', 1, 1920, 1920]]
    );

    // 5. Locked after closing
    assert.equal((await api(`/${o1.id}`, send('PUT', { title: 'x', customerId: 'C1', lines }))).body.code, 'OPEN_ORDER_CLOSED');
    assert.equal((await api(`/${o1.id}/payments`, send('POST', { amount: 1 }))).body.code, 'OPEN_ORDER_CLOSED');
    assert.equal((await api(`/${o1.id}/close`, { method: 'POST' })).body.code, 'OPEN_ORDER_CLOSED');

    // 6. Statement: 100 (old) + 1920 − 600
    const st = (await httpJson(baseUrl, '/api/statements/customer/C1', {}, token)).body.data as { closingBalance: number };
    assert.equal(st.closingBalance, 1420);

    // 7. Overpaid guard; an order with receipts is not deleted
    const o2 = order(await api('', send('POST', { title: 'صيانة', customerId: 'C2', lines: [{ id: 'a', kind: 'other', qty: 1, unitCost: 100 }] })));
    const over = await api(`/${o2.id}/payments`, send('POST', { amount: 200 }));
    assert.equal(over.status, 201);
    assert.equal((await api(`/${o2.id}/close`, { method: 'POST' })).body.code, 'OPEN_ORDER_OVERPAID');
    assert.equal((await api(`/${o2.id}`, { method: 'DELETE' })).body.code, 'OPEN_ORDER_HAS_PAYMENTS');
    const payId = (over.body.data as { payment: { id: string } }).payment.id;
    assert.equal((await httpJson(baseUrl, `/api/payments/${payId}`, { method: 'DELETE' }, token)).status, 200);
    assert.equal((await api(`/${o2.id}`, { method: 'DELETE' })).status, 200);

    // 8. Fractions: the one line equals the amount due exactly
    const o3 = order(await api('', send('POST', {
      title: 'ديكور', customerId: 'C2', markupPercent: 15,
      lines: [
        { id: 'a', kind: 'materials', desc: 'خشب', qty: 3, unitCost: 111.11 },
        { id: 'b', kind: 'labour', desc: 'نجار', qty: 1, unitCost: 77.77 },
      ],
    })));
    assert.equal(o3.totals.due, 472.765);
    const c3 = await api(`/${o3.id}/close`, { method: 'POST' });
    assert.equal(c3.status, 200, JSON.stringify(c3.body));
    const inv3 = ((await httpJson(baseUrl, '/api/collection/invoices', {}, token)).body.data as Array<{
      id: string; netTotal: number; items: Array<{ desc: string; total: number; requestedQty: number; sellPrice: number }>;
    }>).find((i) => i.id === (c3.body.data as { invoiceId: string }).invoiceId);
    assert.ok(inv3);
    assert.equal(inv3.netTotal, 472.765);
    // What the invoice screen works out from its own fields must give the same total.
    assert.deepEqual(inv3.items.map((i) => [i.desc, i.requestedQty * i.sellPrice, i.total]), [['ديكور', 472.765, 472.765]]);

    // 8b. A technician's production invoice: linked to the order, outside its value, statement and customer invoice
    const o4 = order(await api('', send('POST', { title: 'سباكة', customerId: 'C2', lines: [{ id: 'a', kind: 'labour', desc: 'سباك', qty: 1, unitCost: 100 }] })));
    const tech = {
      id: `TECH-${runSuffix}`, type: 'إنتاجية', date: '2026-12-24', customerName: 'فني السباكة', openWorkOrderId: o4.id,
      items: [{ desc: 'سباك', isCustom: true, requestedQty: 1, sellPrice: 80 }], total: 80, netTotal: 80,
    };
    const saveTech = async (row: Record<string, unknown>) =>
      assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', send('POST', [row]), token)).status, 200);
    await saveTech(tech);
    const storedTech = ((await httpJson(baseUrl, '/api/collection/invoices', {}, token)).body.data as Array<{ id: string; openWorkOrderId?: string }>).find((i) => i.id === tech.id);
    assert.equal(storedTech?.openWorkOrderId, o4.id);
    assert.equal(order(await api(`/${o4.id}`)).totals.due, o4.totals.due);
    assert.equal((await api(`/${o4.id}`, { method: 'DELETE' })).body.code, 'OPEN_ORDER_HAS_PRODUCTION_INVOICES');
    await saveTech({ ...tech, openWorkOrderId: null });
    assert.equal((await api(`/${o4.id}`, { method: 'DELETE' })).status, 200);

    // 9. Another company sees nothing
    assert.equal(((await api('', {}, other.token)).body.data as unknown[]).length, 0);
    assert.equal((await api(`/${o1.id}`, {}, other.token)).status, 404);

    console.log('[Open Work Orders Verify] PASSED: totals with the percentage, line units, budget, delivery not before start, deposits kept on the order, customer locked after a receipt, closing into a one-line final invoice, lock after closing, overpaid guard, delete guards, production invoices kept outside the order, statement and tenant isolation verified.');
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

export async function verifyOpenWorkOrdersCLI(): Promise<void> {
  try {
    await verifyOpenWorkOrders();
  } catch (err) {
    console.error('[Open Work Orders Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
