import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { computeAging } from './services/paymentService';

interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

async function httpJson(baseUrl: string, reqPath: string, init: RequestInit = {}, token?: string): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

interface StatementBody {
  openingBalance: number;
  broughtForward: number;
  closingBalance: number;
  totalDebit: number;
  totalCredit: number;
  lines: Array<{ kind: string; ref: string; debit: number; credit: number; balance: number }>;
}

/**
 * Live verification for Phase 4: payments ledger, invoice paid amounts, statements, balances/aging,
 * permissions and tenant isolation.
 */
export async function verifyPayments(): Promise<void> {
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
        companyName: `شركة الدفعات ${label}`,
        companyNameEn: `PayCo ${label} ${runSuffix}`,
        adminDisplayName: 'المدير',
        adminUsername: `pay${label}_${runSuffix}`,
        adminPassword: 'PaymentsPass#2026',
      }));
      assert.equal(res.status, 201);
      const data = res.body.data as { token: string; tenant: { id: string } };
      createdTenantIds.push(data.tenant.id);
      return data;
    };
    const { token, tenant } = await register('a');
    const tenantId = tenant.id;

    // Fixtures: customer with opening balance, supplier, final + proforma invoices, purchase invoice
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C1', name: 'عميل الدفعات', openingBalance: 100 }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/suppliers/upsert', post([{ id: 'S1', name: 'مورد الدفعات' }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-F1', type: 'نهائية', date: '2026-01-10', customerId: 'C1', customerName: 'عميل الدفعات', items: [], total: 1000, discount: 0, netTotal: 1000 },
      { id: 'INV-F2', type: 'نهائية', date: '2026-03-01', customerId: 'C1', customerName: 'عميل الدفعات', items: [], total: 500, discount: 0, netTotal: 500 },
      { id: 'INV-P1', type: 'مبدئية', date: '2026-03-02', customerId: 'C1', customerName: 'عميل الدفعات', items: [], total: 900, discount: 0, netTotal: 900 },
    ]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/purchase_invoices/upsert', post([
      { id: 'PI-1', date: '2026-02-01', supplierId: 'S1', supplierName: 'مورد الدفعات', invoiceNumber: 'S-77', items: [{ name: 'x' }], total: 800, discount: 0, netTotal: 800, status: 'completed' },
      { id: 'PI-DRAFT', date: '2026-02-02', supplierId: 'S1', supplierName: 'مورد الدفعات', items: [], total: 90, discount: 0, netTotal: 90, status: 'draft' },
    ]), token)).status, 200);

    // 1. Partial payment on a final invoice -> paid_amount maintained by trigger
    const pay1 = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'INV-F1', amount: 400, method: 'cash', date: '2026-01-15' }), token);
    assert.equal(pay1.status, 201);
    const pay1Data = pay1.body.data as { id: string; partyId: string; partyName: string };
    assert.match(pay1Data.id, /^RCV-2026-\d{5}$/);
    assert.equal(pay1Data.partyId, 'C1');
    const invoices = (await httpJson(baseUrl, '/api/collection/invoices', {}, token)).body.data as Array<{ id: string; paidAmount: number }>;
    assert.equal(invoices.find((i) => i.id === 'INV-F1')?.paidAmount, 400);

    // 2. Client upserts can never overwrite paid_amount
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-F1', type: 'نهائية', date: '2026-01-10', customerId: 'C1', customerName: 'عميل الدفعات', items: [], total: 1000, discount: 0, netTotal: 1000, paidAmount: 1000 },
    ]), token)).status, 200);
    const afterUpsert = await ownerPool.query<{ paid_amount: string }>("SELECT paid_amount::text FROM public.invoices WHERE tenant_id = $1 AND id = 'INV-F1'", [tenantId]);
    assert.equal(Number(afterUpsert.rows[0]?.paid_amount), 400, 'paid_amount must stay server-maintained');

    // 3. Guards: overpayment 409, proforma 400, missing party 400
    const over = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'INV-F1', amount: 600.5 }), token);
    assert.equal(over.status, 409);
    assert.equal(over.body.code, 'PAYMENT_EXCEEDS_BALANCE');
    const proforma = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'INV-P1', amount: 10 }), token);
    assert.equal(proforma.status, 400);
    assert.equal(proforma.body.code, 'INVOICE_NOT_PAYABLE');
    const draftPay = await httpJson(baseUrl, '/api/payments', post({ partyType: 'supplier', purchaseInvoiceId: 'PI-DRAFT', amount: 10 }), token);
    assert.equal(draftPay.status, 400);
    assert.equal(draftPay.body.code, 'INVOICE_NOT_PAYABLE');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', amount: 10 }), token)).status, 400);

    // 4. On-account receipt + supplier payment against a purchase invoice
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C1', amount: 50, method: 'bank_transfer', reference: 'TRX-1', date: '2026-03-05' }), token)).status, 201);
    const supPay = await httpJson(baseUrl, '/api/payments', post({ partyType: 'supplier', purchaseInvoiceId: 'PI-1', amount: 300, method: 'cheque', date: '2026-02-10' }), token);
    assert.equal(supPay.status, 201);
    assert.match((supPay.body.data as { id: string }).id, /^PAY-2026-\d{5}$/);
    const purchase = await ownerPool.query<{ paid_amount: string }>("SELECT paid_amount::text FROM public.purchase_invoices WHERE tenant_id = $1 AND id = 'PI-1'", [tenantId]);
    assert.equal(Number(purchase.rows[0]?.paid_amount), 300);

    // 5. Customer statement: opening 100 + 1000 + 500 (proforma excluded) - 400 - 50 = 1150
    const stmt = await httpJson(baseUrl, '/api/statements/customer/C1', {}, token);
    assert.equal(stmt.status, 200);
    const s = stmt.body.data as StatementBody;
    assert.equal(s.openingBalance, 100);
    assert.equal(s.closingBalance, 1150);
    assert.deepEqual(s.lines.map((l) => [l.kind, l.debit, l.credit, l.balance]), [
      ['invoice', 1000, 0, 1100],
      ['payment', 0, 400, 700],
      ['invoice', 500, 0, 1200],
      ['payment', 0, 50, 1150],
    ]);
    assert.ok(!s.lines.some((l) => l.ref === 'INV-P1'), 'proforma invoices never hit the statement');
    const ranged = (await httpJson(baseUrl, '/api/statements/customer/C1?from=2026-02-01&to=2026-03-31', {}, token)).body.data as StatementBody;
    assert.equal(ranged.broughtForward, 700);
    assert.equal(ranged.lines.length, 2);
    assert.equal(ranged.closingBalance, 1150);

    // 6. Supplier statement & balances
    const supStmt = (await httpJson(baseUrl, '/api/statements/supplier/S1', {}, token)).body.data as StatementBody;
    assert.equal(supStmt.closingBalance, 500);
    const balances = (await httpJson(baseUrl, '/api/balances/customer?asOf=2026-03-20', {}, token)).body.data as Array<{ partyId: string; balance: number; aging: Record<string, number> }>;
    const c1 = balances.find((b) => b.partyId === 'C1');
    assert.equal(c1?.balance, 1150);
    // FIFO: 450 of credits clears the 100 opening + 350 of INV-F1 → 650 (Jan, 61–90 days) + 500 (Mar, current)
    assert.deepEqual(c1?.aging, { current: 500, days31to60: 0, days61to90: 650, over90: 0 });

    // 6b. Receipt data: invoice total, paid before, remaining after, and account balance at that date
    const receipt = await httpJson(baseUrl, `/api/payments/${encodeURIComponent(pay1Data.id)}/receipt`, {}, token);
    assert.equal(receipt.status, 200);
    const r = receipt.body.data as { document: { netTotal: number; paidBefore: number; remainingAfter: number }; accountBalance: number };
    assert.deepEqual([r.document.netTotal, r.document.paidBefore, r.document.remainingAfter], [1000, 0, 600]);
    assert.equal(r.accountBalance, 700); // 100 opening + 1000 - 400 as of 2026-01-15

    // 6c. General vouchers: expenses/other income need a name and a category, never touch invoices or statements
    const expense = await httpJson(baseUrl, '/api/payments', post({ partyType: 'other', direction: 'out', partyName: 'مالك المبنى', category: 'إيجار', amount: 250, date: '2026-03-10' }), token);
    assert.equal(expense.status, 201);
    const expenseData = expense.body.data as { id: string; direction: string; category: string; partyId: string | null };
    assert.match(expenseData.id, /^PAY-2026-\d{5}$/);
    assert.deepEqual([expenseData.direction, expenseData.category, expenseData.partyId], ['out', 'إيجار', null]);
    const income = await httpJson(baseUrl, '/api/payments', post({ partyType: 'other', direction: 'in', partyName: 'تاجر خردة', category: 'بيع خردة', amount: 40 }), token);
    assert.match((income.body.data as { id: string }).id, /^RCV-\d{4}-\d{5}$/);
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'other', direction: 'out', partyName: 'x', amount: 5 }), token)).body.code, 'CATEGORY_REQUIRED');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'other', partyName: 'x', category: 'y', amount: 5 }), token)).body.code, 'DIRECTION_REQUIRED');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'other', direction: 'in', partyName: 'x', category: 'y', invoiceId: 'INV-F2', amount: 5 }), token)).status, 400);
    const forcedIn = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C1', direction: 'out', amount: 1, date: '2026-03-20' }), token);
    assert.equal((forcedIn.body.data as { direction: string }).direction, 'in', 'customer vouchers are always receipts');
    await httpJson(baseUrl, `/api/payments/${encodeURIComponent((forcedIn.body.data as { id: string }).id)}`, { method: 'DELETE' }, token);
    const stillSame = (await httpJson(baseUrl, '/api/statements/customer/C1', {}, token)).body.data as StatementBody;
    assert.equal(stillSame.closingBalance, 1150, 'general vouchers never reach statements');
    const outs = (await httpJson(baseUrl, '/api/payments?direction=out&from=2026-01-01&to=2026-12-31', {}, token)).body.data as Array<{ partyType: string }>;
    assert.deepEqual(outs.map((p) => p.partyType).sort(), ['other', 'supplier']);

    // 6d. The same business cannot be registered twice ("شركة X" vs "X"); unchanged rows still save
    const dupCustomer = await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C9', name: 'شركة عميل الدفعات' }]), token);
    assert.equal(dupCustomer.status, 409);
    assert.equal(dupCustomer.body.code, 'DUPLICATE_PARTY_NAME');
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C1', name: 'عميل الدفعات', phone: '0910000000', openingBalance: 100 }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/suppliers/upsert', post([{ id: 'S9', name: 'مؤسسة مورد الدفعات' }]), token)).status, 409);

    // 6e. Invoices that carry only the customer's name: the receipt is linked to the customer and reaches the statement
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C2', name: 'عميل بالاسم فقط' }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-N1', type: 'نهائية', date: '2026-04-01', customerName: 'عميل بالاسم فقط', items: [], total: 300, discount: 0, netTotal: 300 },
    ]), token)).status, 200);
    const namePay = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'INV-N1', amount: 120, date: '2026-04-02' }), token);
    assert.equal(namePay.status, 201);
    const namePayData = namePay.body.data as { id: string; partyId: string | null };
    assert.equal(namePayData.partyId, 'C2', 'payment on a name-only invoice is linked to the matching customer');
    const nameStmt = (await httpJson(baseUrl, '/api/statements/customer/C2', {}, token)).body.data as StatementBody;
    assert.deepEqual(nameStmt.lines.map((l) => [l.kind, l.debit, l.credit]), [['invoice', 300, 0], ['payment', 0, 120]]);
    assert.equal(nameStmt.closingBalance, 180);
    // Older receipts saved without party_id are still matched by name (statement, balances and receipt)
    await ownerPool.query('UPDATE public.payments SET party_id = NULL WHERE tenant_id = $1 AND id = $2', [tenantId, namePayData.id]);
    assert.equal(((await httpJson(baseUrl, '/api/statements/customer/C2', {}, token)).body.data as StatementBody).closingBalance, 180);
    const nameBalances = (await httpJson(baseUrl, '/api/balances/customer', {}, token)).body.data as Array<{ partyId: string; balance: number }>;
    assert.equal(nameBalances.find((b) => b.partyId === 'C2')?.balance, 180);
    const nameReceipt = (await httpJson(baseUrl, `/api/payments/${encodeURIComponent(namePayData.id)}/receipt`, {}, token)).body.data as { accountBalance: number | null };
    assert.equal(nameReceipt.accountBalance, 180);

    // 6f. General accounts: vouchers in both directions build a balance and a statement; names are unique;
    //     an account with vouchers cannot be deleted
    const acc = await httpJson(baseUrl, '/api/general-accounts', post({ name: 'سلفة موظف', kind: 'advance', openingBalance: 20 }), token);
    assert.equal(acc.status, 201);
    const accId = (acc.body.data as { id: string }).id;
    assert.match(accId, /^ACC-\d{4}$/);
    assert.equal((await httpJson(baseUrl, '/api/general-accounts', post({ name: 'سلفه موظف', kind: 'advance' }), token)).status, 409);
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'account', partyId: accId, amount: 10 }), token)).body.code, 'DIRECTION_REQUIRED');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'account', direction: 'out', amount: 10 }), token)).body.code, 'PARTY_REQUIRED');
    const accOut = await httpJson(baseUrl, '/api/payments', post({ partyType: 'account', partyId: accId, direction: 'out', amount: 300, date: '2026-04-05', category: 'سلفة' }), token);
    assert.equal(accOut.status, 201);
    assert.equal((accOut.body.data as { partyName: string }).partyName, 'سلفة موظف');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'account', partyId: accId, direction: 'in', amount: 120, date: '2026-04-20' }), token)).status, 201);
    const accStmt = (await httpJson(baseUrl, `/api/statements/account/${accId}`, {}, token)).body.data as StatementBody;
    assert.deepEqual(accStmt.lines.map((l) => [l.debit, l.credit, l.balance]), [[300, 0, 320], [0, 120, 200]]);
    const accList = (await httpJson(baseUrl, '/api/general-accounts', {}, token)).body.data as Array<{ id: string; balance: number; totalOut: number; totalIn: number }>;
    const accRow = accList.find((a) => a.id === accId);
    assert.deepEqual([accRow?.totalOut, accRow?.totalIn, accRow?.balance], [300, 120, 200]);
    const accDelete = await httpJson(baseUrl, `/api/general-accounts/${accId}`, { method: 'DELETE' }, token);
    assert.equal(accDelete.status, 409);
    assert.equal(accDelete.body.code, 'ACCOUNT_HAS_VOUCHERS');
    const renamed = await httpJson(baseUrl, `/api/general-accounts/${accId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'سلفة الموظف أحمد', kind: 'advance', openingBalance: 20 }) }, token);
    assert.equal(renamed.status, 200);
    const renamedVouchers = (await httpJson(baseUrl, `/api/payments?partyType=account`, {}, token)).body.data as Array<{ partyName: string }>;
    assert.ok(renamedVouchers.every((p) => p.partyName === 'سلفة الموظف أحمد'), 'vouchers follow the account name');
    const emptyAcc = (await httpJson(baseUrl, '/api/general-accounts', post({ name: 'حساب فارغ', kind: 'other' }), token)).body.data as { id: string };
    assert.equal((await httpJson(baseUrl, `/api/general-accounts/${emptyAcc.id}`, { method: 'DELETE' }, token)).status, 200);

    // 6g. A receipt from the statement is spread over open invoices oldest first; the excess stays as credit
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C3', name: 'عميل التوزيع' }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-D3', type: 'نهائية', date: '2026-03-01', customerId: 'C3', customerName: 'عميل التوزيع', items: [], total: 300, discount: 0, netTotal: 300 },
      { id: 'INV-D1', type: 'نهائية', date: '2026-01-01', customerName: 'عميل التوزيع', items: [], total: 100, discount: 0, netTotal: 100 },
      { id: 'INV-D2', type: 'نهائية', date: '2026-02-01', customerId: 'C3', customerName: 'عميل التوزيع', items: [], total: 200, discount: 0, netTotal: 200 },
      { id: 'INV-DP', type: 'مبدئية', date: '2025-12-01', customerId: 'C3', customerName: 'عميل التوزيع', items: [], total: 999, discount: 0, netTotal: 999 },
    ]), token)).status, 200);
    const paidOf = async (ids: string[]) => {
      const r = await ownerPool.query<{ id: string; paid_amount: string }>(
        'SELECT id, paid_amount::text FROM public.invoices WHERE tenant_id = $1 AND id = ANY($2::text[]) ORDER BY id',
        [tenantId, ids]
      );
      return Object.fromEntries(r.rows.map((x) => [x.id, Number(x.paid_amount)]));
    };
    const spread1 = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C3', amount: 250, autoAllocate: true, date: '2026-04-01' }), token);
    assert.equal(spread1.status, 201);
    const spread1Data = spread1.body.data as { id: string; allocations: Array<{ invoiceId: string; amount: number }> };
    assert.deepEqual(spread1Data.allocations.map((a) => [a.invoiceId, a.amount]), [['INV-D1', 100], ['INV-D2', 150]]);
    assert.deepEqual(await paidOf(['INV-D1', 'INV-D2', 'INV-D3', 'INV-DP']), { 'INV-D1': 100, 'INV-D2': 150, 'INV-D3': 0, 'INV-DP': 0 });
    const spread2 = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C3', amount: 500, autoAllocate: true, date: '2026-04-02' }), token);
    const spread2Data = spread2.body.data as { id: string; allocations: Array<{ invoiceId: string; amount: number }> };
    assert.deepEqual(spread2Data.allocations.map((a) => [a.invoiceId, a.amount]), [['INV-D2', 50], ['INV-D3', 300]]);
    const spreadStmt = (await httpJson(baseUrl, '/api/statements/customer/C3', {}, token)).body.data as StatementBody;
    assert.equal(spreadStmt.closingBalance, -150, 'the excess 150 is a credit on the account');
    assert.ok(spreadStmt.lines.some((l) => String((l as { description?: string }).description).includes('150.000 على الحساب')));
    const spreadReceipt = (await httpJson(baseUrl, `/api/payments/${encodeURIComponent(spread2Data.id)}/receipt`, {}, token)).body.data as {
      allocations: Array<{ id: string; netTotal: number; paidBefore: number; amount: number; remainingAfter: number }>;
      unallocated: number;
      accountBalance: number;
    };
    assert.deepEqual(spreadReceipt.allocations.map((a) => [a.id, a.netTotal, a.paidBefore, a.amount, a.remainingAfter]), [
      ['INV-D2', 200, 150, 50, 0],
      ['INV-D3', 300, 0, 300, 0],
    ]);
    assert.equal(spreadReceipt.unallocated, 150);
    assert.equal(spreadReceipt.accountBalance, -150);
    const listed = (await httpJson(baseUrl, '/api/payments?partyId=C3', {}, token)).body.data as Array<{ id: string; allocations: unknown[] }>;
    assert.equal(listed.find((p) => p.id === spread1Data.id)?.allocations.length, 2);
    // Deleting a spread voucher re-opens the invoices it settled; the other voucher's stored 150 credit then
    // covers them oldest first (INV-D1 100, INV-D2 +50)
    assert.equal((await httpJson(baseUrl, `/api/payments/${encodeURIComponent(spread1Data.id)}`, { method: 'DELETE' }, token)).status, 200);
    assert.deepEqual(await paidOf(['INV-D1', 'INV-D2', 'INV-D3']), { 'INV-D1': 100, 'INV-D2': 100, 'INV-D3': 300 });

    // 6h. Stored credit settles invoices saved later, including a plain on-account payment (no autoAllocate):
    // the invoices archive must agree with the account statement
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C4', name: 'عميل الرصيد المقدم' }]), token)).status, 200);
    const advance = (await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C4', amount: 300, autoAllocate: true, date: '2026-05-01' }), token)).body.data as { allocations: unknown[] };
    assert.equal(advance.allocations.length, 0, 'nothing open yet: the whole amount is stored as credit');
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C4', amount: 80, date: '2026-05-01' }), token)).status, 201);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-L1', type: 'نهائية', date: '2026-05-05', customerId: 'C4', customerName: 'عميل الرصيد المقدم', items: [], total: 200, discount: 0, netTotal: 200 },
    ]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-L2', type: 'نهائية', date: '2026-05-06', customerName: 'عميل الرصيد المقدم', items: [], total: 150, discount: 0, netTotal: 150 },
    ]), token)).status, 200);
    assert.deepEqual(await paidOf(['INV-L1', 'INV-L2']), { 'INV-L1': 200, 'INV-L2': 150 });
    // Re-saving an invoice does not allocate twice
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-L2', type: 'نهائية', date: '2026-05-06', customerName: 'عميل الرصيد المقدم', items: [], total: 150, discount: 0, netTotal: 150, notes: 'edit' },
    ]), token)).status, 200);
    assert.deepEqual(await paidOf(['INV-L1', 'INV-L2']), { 'INV-L1': 200, 'INV-L2': 150 });
    // Balance: 350 invoiced - 300 - 80 = -30 (30 is left as credit on the account)
    assert.equal(((await httpJson(baseUrl, '/api/statements/customer/C4', {}, token)).body.data as StatementBody).closingBalance, -30);
    // Lowering an invoice's total gives the excess share back as credit, which settles the next open invoice
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-L1', type: 'نهائية', date: '2026-05-05', customerId: 'C4', customerName: 'عميل الرصيد المقدم', items: [], total: 120, discount: 0, netTotal: 120 },
    ]), token)).status, 200);
    assert.deepEqual(await paidOf(['INV-L1', 'INV-L2']), { 'INV-L1': 120, 'INV-L2': 150 });
    // Deleting an invoice releases its shares (nothing else is open, so they stay as credit)
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/delete', post({ ids: ['INV-L2'] }), token)).status, 200);
    const leftAlloc = await ownerPool.query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM public.payment_allocations WHERE tenant_id = $1 AND invoice_id = 'INV-L2'",
      [tenantId]
    );
    assert.equal(Number(leftAlloc.rows[0]?.total), 0, 'no allocation survives on a deleted invoice');
    assert.equal(((await httpJson(baseUrl, '/api/statements/customer/C4', {}, token)).body.data as StatementBody).closingBalance, -260);
    // Moving an invoice to another customer drops the first customer's shares on it
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
      { id: 'INV-L1', type: 'نهائية', date: '2026-05-05', customerId: 'C3', customerName: 'عميل التوزيع', items: [], total: 120, discount: 0, netTotal: 120 },
    ]), token)).status, 200);
    assert.deepEqual(await paidOf(['INV-L1']), { 'INV-L1': 0 });
    assert.equal(((await httpJson(baseUrl, '/api/statements/customer/C4', {}, token)).body.data as StatementBody).closingBalance, -380);
    // Supplier side: PI-1 has 500 left; paying 600 settles it and keeps 100 as an advance
    const supSpread = (await httpJson(baseUrl, '/api/payments', post({ partyType: 'supplier', partyId: 'S1', amount: 600, autoAllocate: true, date: '2026-04-03' }), token)).body.data as {
      allocations: Array<{ purchaseInvoiceId: string; amount: number }>;
    };
    assert.deepEqual(supSpread.allocations.map((a) => [a.purchaseInvoiceId, a.amount]), [['PI-1', 500]]);
    const pi1 = await ownerPool.query<{ paid_amount: string }>("SELECT paid_amount::text FROM public.purchase_invoices WHERE tenant_id = $1 AND id = 'PI-1'", [tenantId]);
    assert.equal(Number(pi1.rows[0]?.paid_amount), 800);
    assert.equal(((await httpJson(baseUrl, '/api/statements/supplier/S1', {}, token)).body.data as StatementBody).closingBalance, -100);
    // A later purchase invoice from S1 is paid from that advance
    assert.equal((await httpJson(baseUrl, '/api/collection/purchase_invoices/upsert', post([
      { id: 'PI-2', date: '2026-04-10', supplierId: 'S1', supplierName: 'مورد الدفعات', items: [{ name: 'y' }], total: 70, discount: 0, netTotal: 70, status: 'completed' },
    ]), token)).status, 200);
    const pi2 = await ownerPool.query<{ paid_amount: string }>("SELECT paid_amount::text FROM public.purchase_invoices WHERE tenant_id = $1 AND id = 'PI-2'", [tenantId]);
    assert.equal(Number(pi2.rows[0]?.paid_amount), 70);

    // 7. Deleting a payment re-opens the invoice; only C1's 50 on-account receipt stays on it
    assert.equal((await httpJson(baseUrl, `/api/payments/${encodeURIComponent(pay1Data.id)}`, { method: 'DELETE' }, token)).status, 200);
    const reopened = await ownerPool.query<{ paid_amount: string }>("SELECT paid_amount::text FROM public.invoices WHERE tenant_id = $1 AND id = 'INV-F1'", [tenantId]);
    assert.equal(Number(reopened.rows[0]?.paid_amount), 50);

    // 8. Permissions: staff without `payments` permission get 403; with view they can read only
    const staffNoPerm = signAuthToken({ id: `staff-${runSuffix}`, username: `staff_${runSuffix}`, role: 'user', tenantId, permissions: { invoices: ['view'] } });
    assert.equal((await httpJson(baseUrl, '/api/payments', {}, staffNoPerm)).status, 403);
    const staffView = signAuthToken({ id: `staff2-${runSuffix}`, username: `staff2_${runSuffix}`, role: 'user', tenantId, permissions: { payments: ['view'] } });
    assert.equal((await httpJson(baseUrl, '/api/statements/customer/C1', {}, staffView)).status, 200);
    const staffCreate = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', partyId: 'C1', amount: 1 }), staffView);
    assert.equal(staffCreate.status, 403);
    assert.equal(staffCreate.body.code, 'PERMISSION_DENIED');

    // 8b. Movements of one day appear as they were entered, not by kind or number; saving again keeps the place
    const day = '2026-04-01';
    assert.equal((await httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id: 'C9', name: 'عميل الترتيب' }]), token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/suppliers/upsert', post([{ id: 'S9', name: 'مورد الترتيب' }]), token)).status, 200);
    const sale = async (id: string, netTotal: number, date = day) =>
      assert.equal((await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
        { id, type: 'نهائية', date, customerId: 'C9', customerName: 'عميل الترتيب', items: [], total: netTotal, discount: 0, netTotal },
      ]), token)).status, 200);
    const purchaseOf = async (id: string, netTotal: number) =>
      assert.equal((await httpJson(baseUrl, '/api/collection/purchase_invoices/upsert', post([
        { id, date: day, supplierId: 'S9', supplierName: 'مورد الترتيب', items: [], total: netTotal, discount: 0, netTotal, status: 'completed' },
      ]), token)).status, 200);
    const voucher = async (body: Record<string, unknown>) => {
      const res = await httpJson(baseUrl, '/api/payments', post({ date: day, ...body }), token);
      assert.equal(res.status, 201, JSON.stringify(res.body));
      return (res.body.data as { id: string }).id;
    };
    const orderOf = async (party: string) =>
      ((await httpJson(baseUrl, `/api/statements/${party}`, {}, token)).body.data as StatementBody).lines.map((l) => [l.ref, l.balance]);
    await sale('INV-Z', 1000);
    const rcv = await voucher({ partyType: 'customer', invoiceId: 'INV-Z', amount: 400 });
    await sale('INV-A', 200);
    await sale('INV-EARLIER', 50, '2026-03-31');
    await sale('INV-Z', 1000);
    assert.deepEqual(await orderOf('customer/C9'), [['INV-EARLIER', 50], ['INV-Z', 1050], [rcv, 650], ['INV-A', 850]]);
    await purchaseOf('PI-Z', 300);
    const paidOut = await voucher({ partyType: 'supplier', purchaseInvoiceId: 'PI-Z', amount: 100 });
    await purchaseOf('PI-A', 70);
    assert.deepEqual(await orderOf('supplier/S9'), [['PI-Z', 300], [paidOut, 200], ['PI-A', 270]]);

    // 8b. Invoices belong to a customer, not to the spelling of a name
    type Link = { documentId: string; partyId: string; partyName: string; created: boolean };
    const saveInvoice = async (id: string, customerName: string, extra: Record<string, unknown> = {}): Promise<Link | undefined> => {
      const res = await httpJson(baseUrl, '/api/collection/invoices/upsert', post([
        { id, type: 'نهائية', date: '2026-05-01', customerName, items: [], total: 100, discount: 0, netTotal: 100, ...extra },
      ]), token);
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return (res.body.data as { partyLinks: Link[] } | undefined)?.partyLinks.find((l) => l.documentId === id);
    };
    const saveCustomer = (id: string, name: string) => httpJson(baseUrl, '/api/collection/customers/upsert', post([{ id, name }]), token);
    const closing = async (id: string) =>
      ((await httpJson(baseUrl, `/api/statements/customer/${id}`, {}, token)).body.data as StatementBody).closingBalance;
    const customerIdOf = async (table: string, id: string) =>
      (await ownerPool.query<{ v: string | null }>(
        `SELECT ${table === 'payments' ? 'party_id' : 'customer_id'} AS v FROM public.${table} WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id]
      )).rows[0]?.v;
    // A name nobody registered: a proforma registers no one, a final invoice does, and the next one reuses them
    assert.equal(await saveInvoice('L-P', 'واحة الندى', { type: 'مبدئية' }), undefined);
    const newcomer = await saveInvoice('L-1', ' واحة الندى ');
    assert.ok(newcomer?.created && newcomer.partyId);
    const oasis = newcomer.partyId;
    assert.equal(await closing(oasis), 100, 'a hand-typed customer owes their invoice');
    assert.deepEqual(await saveInvoice('L-2', 'واحة الندى'), { documentId: 'L-2', partyId: oasis, partyName: 'واحة الندى', created: false });
    assert.equal((await saveInvoice('L-3', 'شركة واحة الندى'))?.partyId, oasis, 'the same business under another spelling');
    // Two at once register one customer
    const pair = await Promise.all([saveInvoice('L-R1', 'سباق التسجيل'), saveInvoice('L-R2', 'سباق التسجيل')]);
    assert.equal(pair[0]?.partyId, pair[1]?.partyId);
    assert.equal(pair.filter((l) => l?.created).length, 1);
    // Renaming keeps the debt, older documents without an id included
    await ownerPool.query("UPDATE public.invoices SET customer_id = NULL WHERE tenant_id = $1 AND id = 'L-1'", [tenantId]);
    const oldReceipt = await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'L-1', amount: 30, date: '2026-05-02' }), token);
    const oldReceiptId = (oldReceipt.body.data as { id: string }).id;
    await ownerPool.query('UPDATE public.payments SET party_id = NULL WHERE tenant_id = $1 AND id = $2', [tenantId, oldReceiptId]);
    assert.equal(await closing(oasis), 270);
    assert.equal((await saveCustomer(oasis, 'واحة الندى الحديثة')).status, 200);
    assert.equal(await closing(oasis), 270, 'renaming a customer keeps their account');
    assert.deepEqual([await customerIdOf('invoices', 'L-1'), await customerIdOf('payments', oldReceiptId)], [oasis, oasis]);
    assert.deepEqual(await paidOf(['L-1']), { 'L-1': 30 });
    // Saving an old invoice again keeps its customer and the name it was printed with; choosing another moves it
    assert.equal((await saveInvoice('L-2', 'واحة الندى'))?.partyId, oasis);
    assert.equal((await saveInvoice('L-2', 'سباق التسجيل', { customerId: oasis }))?.partyId, pair[0]?.partyId);
    assert.equal(await closing(oasis), 170);
    // Registering a customer collects the invoices already in their name (saved before this rule)
    await saveInvoice('L-4', 'دار الخيال');
    const dreamId = (await customerIdOf('invoices', 'L-4')) as string;
    await ownerPool.query("UPDATE public.invoices SET customer_id = NULL WHERE tenant_id = $1 AND id = 'L-4'", [tenantId]);
    await ownerPool.query('DELETE FROM public.customers WHERE tenant_id = $1 AND id = $2', [tenantId, dreamId]);
    assert.equal((await saveCustomer('L-C4', 'دار الخيال')).status, 200);
    assert.equal(await closing('L-C4'), 100);
    // Walk-in sales stay without an id, and a technician is not a customer
    assert.equal(await saveInvoice('L-CASH', 'عميل نقدي'), undefined);
    assert.equal(await saveInvoice('L-T', 'فني الدهان', { type: 'إنتاجية' }), undefined);
    assert.deepEqual([await customerIdOf('invoices', 'L-CASH'), await customerIdOf('invoices', 'L-T')], [null, null]);
    const people = (await httpJson(baseUrl, '/api/collection/customers', {}, token)).body.data as Array<{ name: string }>;
    assert.ok(!people.some((c) => c.name === 'فني الدهان'));

    // 8c. The same for suppliers: a hand-typed one is registered with their first finished purchase
    const savePurchase = async (id: string, supplierName: string, extra: Record<string, unknown> = {}): Promise<Link | undefined> => {
      const res = await httpJson(baseUrl, '/api/collection/purchase_invoices/upsert', post([
        { id, date: '2026-05-01', supplierName, status: 'completed', items: [{ id: 'i', itemName: 'خشب', qty: 1, unitPrice: 80, totalPrice: 80 }], total: 80, discount: 0, netTotal: 80, ...extra },
      ]), token);
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return (res.body.data as { partyLinks: Link[] } | undefined)?.partyLinks.find((l) => l.documentId === id);
    };
    const saveSupplier = (id: string, name: string, extra: Record<string, unknown> = {}) =>
      httpJson(baseUrl, '/api/collection/suppliers/upsert', post([{ id, name, ...extra }]), token);
    const owed = async (id: string) =>
      ((await httpJson(baseUrl, `/api/statements/supplier/${id}`, {}, token)).body.data as StatementBody).closingBalance;
    const supplierIdOf = async (id: string) =>
      (await ownerPool.query<{ v: string | null }>('SELECT supplier_id AS v FROM public.purchase_invoices WHERE tenant_id = $1 AND id = $2', [tenantId, id])).rows[0]?.v;
    assert.equal(await savePurchase('LP-D', 'مخازن الساحل', { status: 'draft' }), undefined, 'a draft registers nobody');
    const store = await savePurchase('LP-1', 'مخازن الساحل');
    assert.ok(store?.created);
    assert.equal(await owed(store.partyId), 80, 'a hand-typed supplier is owed their invoice');
    assert.equal((await savePurchase('LP-2', 'شركة مخازن الساحل'))?.partyId, store.partyId);
    const twins = await Promise.all([savePurchase('LP-R1', 'مورد السباق'), savePurchase('LP-R2', 'مورد السباق')]);
    assert.equal(twins[0]?.partyId, twins[1]?.partyId);
    assert.equal(twins.filter((l) => l?.created).length, 1);
    await ownerPool.query("UPDATE public.purchase_invoices SET supplier_id = NULL WHERE tenant_id = $1 AND id = 'LP-1'", [tenantId]);
    assert.equal((await saveSupplier(store.partyId, 'مخازن الساحل الكبرى')).status, 200);
    assert.equal(await owed(store.partyId), 160, 'renaming a supplier keeps their account');
    assert.deepEqual([await supplierIdOf('LP-1'), await supplierIdOf('LP-D')], [store.partyId, store.partyId]);

    // 8d. A customer or supplier with movements cannot be deleted, which would hide their balance
    const remove = async (table: string, ...ids: string[]) => {
      const res = await httpJson(baseUrl, `/api/collection/${table}/delete`, post({ ids }), token);
      return [res.status, (res.body as { code?: string }).code];
    };
    const REFUSED = [409, 'PARTY_HAS_MOVEMENTS'];
    assert.deepEqual(await remove('customers', oasis), REFUSED);
    assert.deepEqual(await remove('customers', `${oasis}.0`), REFUSED);
    assert.equal(await closing(oasis), 170);
    assert.deepEqual(await remove('suppliers', store.partyId), REFUSED);
    assert.equal(await owed(store.partyId), 160);
    // An invoice in their name without an id, a voucher, an opening balance and an open work order all count
    await ownerPool.query("UPDATE public.invoices SET customer_id = NULL WHERE tenant_id = $1 AND id = 'L-4'", [tenantId]);
    assert.deepEqual(await remove('customers', 'L-C4'), REFUSED);
    assert.equal((await saveCustomer('L-V', 'صاحب سند')).status, 200);
    await voucher({ partyType: 'customer', partyId: 'L-V', amount: 5 });
    assert.deepEqual(await remove('customers', 'L-V'), REFUSED);
    assert.equal((await saveSupplier('LS-O', 'رصيد قديم', { openingBalance: 40 })).status, 200);
    assert.deepEqual(await remove('suppliers', 'LS-O'), REFUSED);
    assert.equal((await saveSupplier('LS-O', 'رصيد قديم', { openingBalance: 0 })).status, 200);
    assert.deepEqual(await remove('suppliers', 'LS-O'), [200, undefined]);
    assert.equal((await saveCustomer('L-W', 'صاحب ورشة')).status, 200);
    await ownerPool.query("INSERT INTO public.open_work_orders (tenant_id, id, customer_id) VALUES ($1, 'L-OWO', 'L-W')", [tenantId]);
    assert.deepEqual(await remove('customers', 'L-W'), REFUSED);
    // Nothing is deleted when one of several is refused; one with only a proforma can go
    assert.equal((await saveCustomer('L-Q', 'صاحب عرض')).status, 200);
    await saveInvoice('L-QP', 'صاحب عرض', { type: 'مبدئية' });
    assert.equal(await customerIdOf('invoices', 'L-QP'), 'L-Q');
    assert.deepEqual(await remove('customers', 'L-Q', oasis), REFUSED);
    assert.equal(await customerIdOf('invoices', 'L-QP'), 'L-Q');
    assert.deepEqual(await remove('customers', 'L-Q'), [200, undefined]);
    assert.equal(await customerIdOf('invoices', 'L-QP'), null, 'their proforma goes back to being matched by name');

    // 9. Tenant isolation: another tenant sees nothing and cannot pay on tenant A's invoice
    const other = await register('b');
    const otherList = (await httpJson(baseUrl, '/api/payments', {}, other.token)).body.data as unknown[];
    assert.equal(otherList.length, 0);
    assert.equal((await httpJson(baseUrl, '/api/payments', post({ partyType: 'customer', invoiceId: 'INV-F2', amount: 10 }), other.token)).status, 404);
    assert.equal((await httpJson(baseUrl, '/api/statements/customer/C1', {}, other.token)).status, 404);

    // Values that cannot be right are refused, on new rows and on edits; rows saved before the rule still open and save
    const save = async (table: string, row: Record<string, unknown>) => {
      const r = await httpJson(baseUrl, `/api/collection/${table}/upsert`, post([row]), token);
      return r.body.code ?? r.status;
    };
    const guarded = { id: 'G-C', name: 'عميل الهاتف' };
    assert.equal(await save('customers', { ...guarded, phone: 'abc12' }), 'INVALID_INPUT');
    assert.equal(await save('customers', { ...guarded, phone: '091-234 5678' }), 200);
    const phoneOf = async () => (await ownerPool.query<{ phone: string }>("SELECT phone FROM public.customers WHERE tenant_id = $1 AND id = 'G-C'", [tenantId])).rows[0].phone;
    assert.equal(await phoneOf(), '0912345678');
    await ownerPool.query("UPDATE public.customers SET phone = '0911111111 / 0922222222' WHERE tenant_id = $1 AND id = 'G-C'", [tenantId]);
    assert.equal(await save('customers', { ...guarded, address: 'طرابلس', phone: '0911111111 / 0922222222' }), 200);
    assert.equal(await save('customers', { ...guarded, phone: '0911111111 / x' }), 'INVALID_INPUT');
    assert.equal(await save('master_materials', { id: 'G-M', name: 'مادة', defaultPrice: -1, unit: 'قطعة' }), 'INVALID_INPUT');
    assert.equal(await save('master_materials', { id: 'G-M', name: 'مادة', defaultPrice: 0, unit: 'قطعة' }), 200);
    const gInv = { id: 'G-I', type: 'نهائية', date: '2026-05-01', customerName: 'عميل الهاتف', items: [], total: 195, discount: 195, netTotal: 0 };
    assert.equal(await save('invoices', { ...gInv, discount: 300 }), 'INVALID_INPUT');
    assert.equal(await save('invoices', gInv), 200);
    await ownerPool.query("UPDATE public.invoices SET discount = 300 WHERE tenant_id = $1 AND id = 'G-I'", [tenantId]);
    assert.equal(await save('invoices', { ...gInv, discount: 300, notes: 'قديمة' }), 200);

    // 10. Pure aging maths: negative opening balance is a credit
    assert.deepEqual(computeAging(-100, [{ date: '2026-03-01', amount: 300 }], 0, '2026-03-10'), { current: 200, days31to60: 0, days61to90: 0, over90: 0 });

    console.log('[Payments Verify] PASSED: trigger-maintained paid amounts (read-only to clients), overpayment/proforma guards, on-account & supplier payments, statements with brought-forward and one-day movements in order of entry, FIFO aging, receipt balances, general expense/income vouchers, duplicate party names 409, name-only invoice receipts on statements, general accounts (balances, statements, unique names, delete guard), oldest-first spread receipts with stored credit applied to later invoices (released on invoice edit/delete), delete re-opens invoice, invoices tied to their customer or supplier (hand-typed names registered once, renames keep the account), parties with movements cannot be deleted, payments permissions and tenant isolation verified.');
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

export async function verifyPaymentsCLI(): Promise<void> {
  try {
    await verifyPayments();
  } catch (err: unknown) {
    console.error('[Payments Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
