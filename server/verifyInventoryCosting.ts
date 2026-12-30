import assert from 'node:assert/strict';
import type { InventoryReport, InventoryState } from '../src/config/inventory';
import { localDateISO, shiftLocalDate } from '../src/utils/localDate';
import type { StockCheckTools } from './verifyInventoryStock';

type Row = Record<string, unknown>;

/** Stage 2: transport in the cost, purchase returns, units, open work orders and the profit report, by HTTP. */
export async function verifyCosting({ call, register, save, one, ownerPool }: StockCheckTools): Promise<void> {
  const c = await register('costing');
  const t = c.token;
  const today = localDateISO();
  const ok = (r: { status: number; body: Row }) => {
    assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.body));
    return r.body.data as Row;
  };
  const stock = async (id: string) => {
    const item = ((await call(t, '/inventory/state')).body.data as InventoryState).items.find((i) => i.materialId === id)!;
    const sums = await ownerPool.query(
      `SELECT s.material_id FROM public.stock_items s WHERE s.tenant_id = $1 AND (
         s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.value <> COALESCE((SELECT SUM(value) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_balances b WHERE b.tenant_id = s.tenant_id AND b.material_id = s.material_id), 0))`,
      [c.id]
    );
    assert.deepEqual(sums.rows, [], 'balances equal the ledger');
    return [item.qty, item.avgCost == null ? null : Math.round(item.avgCost * 1000) / 1000];
  };
  const line = (id: string, materialId: string | null, qty: number, price: number, over: Row = {}) => ({
    id, itemName: id, ...(materialId ? { materialId } : {}), qty, unit: 'متر', unitPrice: price, totalPrice: qty * price, ...over,
  });
  const purchase = (id: string, over: Row, ...items: Row[]) => {
    const total = items.reduce((s, i) => s + Number(i.totalPrice), 0);
    return { id, date: today, supplierName: 'مورد التكلفة', status: 'completed', items, total, discount: 0, netTotal: total, extraCosts: [], ...over };
  };

  ok(await save(t, 'master_materials',
    { id: 'A', name: 'أ', unit: 'متر', defaultPrice: 10, altUnits: [{ unit: 'لفة', factor: 25 }, { unit: 'متر', factor: 3 }, { unit: 'سالب', factor: -1 }] },
    { id: 'B', name: 'ب', unit: 'متر', defaultPrice: 10 },
    { id: 'S', name: 'راكدة', unit: 'متر', defaultPrice: 4 }));
  assert.deepEqual((await one(t, 'master_materials', 'A')).altUnits, [{ unit: 'لفة', factor: 25 }], 'only useful units are kept');
  ok(await save(t, 'master_materials', { id: 'A', name: 'أ', unit: 'متر', defaultPrice: 10 }));
  assert.equal(((await one(t, 'master_materials', 'A')).altUnits as unknown[]).length, 1, 'a page opened before units keeps them');
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 0 }, { materialId: 'B', qty: 0 }, { materialId: 'S', qty: 5, unitCost: 4 }] }));

  // ── Transport on the invoice and paid outside it, by value; the supplier is owed the invoice only ──
  const p1 = purchase('P1', { discount: 20, netTotal: 380 }, line('a', 'A', 10, 30), line('b', 'B', 10, 5), line('نقل', null, 1, 40, { toCost: true }), line('قرطاسية', null, 1, 10));
  ok(await save(t, 'purchase_invoices', p1));
  // 95% after the discount: 285, 47.5 and 38 of transport shared 6:1.
  assert.deepEqual([await stock('A'), await stock('B')], [[10, 31.757], [10, 5.293]]);
  ok(await save(t, 'purchase_invoices', { ...p1, extraCosts: [{ id: '1', name: 'جمارك', amount: 35 }, { id: '2', name: 'x', amount: -5 }] }));
  assert.deepEqual([await stock('A'), await stock('B')], [[10, 34.757], [10, 5.793]]);
  const saved = await one(t, 'purchase_invoices', 'P1');
  assert.deepEqual([saved.netTotal, (saved.extraCosts as unknown[]).length], [380, 1], 'customs are not owed to the supplier');
  const { extraCosts: _x, ...oldPage } = p1 as Row;
  ok(await save(t, 'purchase_invoices', oldPage));
  assert.deepEqual(await stock('A'), [10, 34.757], 'a page opened before them keeps the costs');

  // ── A late cost: what is on hand takes its share, the rest is a cost difference ──
  ok(await save(t, 'purchase_invoices', purchase('P2', {}, line('b', 'B', 10, 5.793))));
  ok(await save(t, 'purchase_invoices', purchase('P3', {}, line('s', 'S', 5, 4))));
  ok(await save(t, 'invoices', { id: 'I0', date: today, customerName: 'ز', type: 'نهائية', total: 1, netTotal: 1, discount: 0, items: [{ isMaterial: true, materialId: 'B', desc: 'ب', unit: 'متر', requestedQty: 15, sellPrice: 10 }] }));
  ok(await save(t, 'purchase_invoices', purchase('P2', { extraCosts: [{ id: '1', name: 'نقل', amount: 10 }] }, line('b', 'B', 10, 5.793))));
  assert.deepEqual(await stock('B'), [5, 6.793], 'half of the 10 stays on the 5 that are left');

  // ── Purchase return ──
  const giveBack = (id: string, ...lines: Array<[number, number]>) => call(t, `/purchases/${id}/return`, { lines: lines.map(([index, returned]) => ({ index, returned })), reason: 'تالف' });
  ok(await save(t, 'purchase_invoices', purchase('R1', { discount: 10, netTotal: 90 }, line('a', 'A', 10, 10))));
  assert.equal((await stock('A'))[0], 20);
  const paid = await call(t, '/payments', { partyType: 'supplier', purchaseInvoiceId: 'R1', amount: 90, method: 'cash' });
  ok(paid);
  assert.equal(ok(await giveBack('R1', [0, 4])).amount, 36);
  assert.equal(ok(await giveBack('R1', [0, 4])).amount, 0, 'sent twice, returned once');
  const kept = await one(t, 'purchase_invoices', 'R1');
  assert.deepEqual([kept.total, kept.discount, kept.netTotal, (kept.returns as unknown[]).length], [60, 6, 54, 1]);
  assert.deepEqual([(kept.items as Row[])[0].qty, (kept.items as Row[])[0].returnedQty], [6, 4]);
  assert.equal((await stock('A'))[0], 16);
  const back = ((await call(t, '/inventory/movements?materialId=A')).body.data as { rows: Row[] }).rows[0];
  assert.deepEqual([back.kind, back.qty, back.value], ['purchase_return', -4, -36], 'at what it was bought for');
  assert.equal((await giveBack('R1', [0, 11])).status, 422);
  assert.equal((await giveBack('R1', [0, 2])).status, 422, 'less than already went back');
  assert.equal((await giveBack('R1', [3, 1])).status, 422);
  assert.equal((await giveBack('NONE', [0, 1])).status, 404);
  ok(await save(t, 'purchase_invoices', { ...kept, returns: [], notes: 'تعديل' }));
  assert.equal(((await one(t, 'purchase_invoices', 'R1')).returns as unknown[]).length, 1, 'the log is written by returns only');
  assert.equal((await stock('A'))[0], 16);
  ok(await giveBack('R1', [0, 10]));
  assert.deepEqual([(await one(t, 'purchase_invoices', 'R1')).netTotal, (await stock('A'))[0]], [0, 10], 'all of it');

  // ── Units ──
  ok(await save(t, 'purchase_invoices', purchase('U1', {}, line('a', 'A', 2, 500, { unit: 'لفة' }))));
  assert.equal((await stock('A'))[0], 60, 'two rolls of 25');
  ok(await save(t, 'master_materials', { id: 'A', name: 'أ', unit: 'متر', defaultPrice: 10, altUnits: [{ unit: 'لفة', factor: 30 }] }));
  ok(await save(t, 'purchase_invoices', purchase('U1', { notes: 'x' }, line('a', 'A', 2, 500, { unit: 'لفة' }))));
  assert.equal((await stock('A'))[0], 60, 'an earlier purchase keeps the size it was made with');
  ok(await save(t, 'invoices', { id: 'I1', date: today, customerName: 'ز', type: 'نهائية', total: 900, discount: 90, netTotal: 810, items: [{ isMaterial: true, materialId: 'A', desc: 'أ', unit: 'لفة', requestedQty: 1, sellPrice: 900 }] }));
  assert.equal((await stock('A'))[0], 30);

  // ── Open work order: picked lines go out, written ones do not ──
  ok(await save(t, 'customers', { id: 'C1', name: 'زبون الأمر' }));
  const owo = (...lines: Row[]) => ({ title: 'عمل', customerId: 'C1', markupPercent: 10, lines });
  const picked = (id: string, qty: number, over: Row = {}) => ({ id, date: today, kind: 'materials', desc: 'أ', qty, unit: 'متر', unitCost: 20, materialId: 'A', ...over });
  const order = ok(await call(t, '/open-work-orders', owo(picked('L1', 5), { ...picked('L2', 9), materialId: undefined }, picked('L3', 4, { date: shiftLocalDate(today, -3) }))));
  assert.equal((await stock('A'))[0], 25);
  const put = (...lines: Row[]) => call(t, `/open-work-orders/${String(order.id)}`, owo(...lines), 'PUT');
  assert.equal(((ok(await put(picked('L1', 7), picked('L4', 1)))).lines as Row[])[0].materialId, 'A');
  assert.equal((await stock('A'))[0], 22);
  assert.equal((await put(picked('L1', 7, { unit: 'لوح' }))).status, 422);
  ok(await put(picked('L4', 1)));
  assert.equal((await stock('A'))[0], 29, 'a removed line gives back');
  ok(await put({ ...picked('L4', 1), materialId: 'B' }));
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [30, 4], 'another material on the same line');
  ok(await call(t, `/open-work-orders/${String(order.id)}`, undefined, 'DELETE'));
  assert.equal((await stock('B'))[0], 5);

  // ── Profit report ──
  ok(await save(t, 'work_orders', { id: 'WO1', date: today, items: [{ serialNumber: 'SN1', desc: 'باب', status: 'قيد التصنيع', mfgStatus: 'قيد التصنيع', materials: [
    { id: '1', name: 'ب', masterId: 'B', qty: 2, unit: 'متر', price: 6 },
    { id: '2', name: 'أجرة', qty: 1, unit: 'ساعة', price: 25 },
  ] }] }));
  ok(await call(t, '/inventory/production/SN1/issue', { lines: [{ key: '1', issued: 3 }] }));
  ok(await save(t, 'invoices', { id: 'I2', date: today, customerName: 'ز', type: 'نهائية', total: 110, discount: 0, netTotal: 110, items: [
    { serialNumber: 'SN1', desc: 'باب', requestedQty: 1, sellPrice: 100 }, { isCustom: true, desc: 'توصيل', requestedQty: 1, sellPrice: 10 }] }));
  const report = ok(await call(t, `/inventory/report?from=${today}&to=${today}`)) as unknown as InventoryReport;
  const a = report.materials.find((m) => m.id === 'A')!;
  assert.deepEqual([a.qty, a.revenue], [30, 810], 'net of the discount, in its own unit');
  assert.ok(a.cost > 0 && a.cost < 810);
  assert.deepEqual(report.products, [{ serial: 'SN1', name: 'باب', estimated: 37, actual: 45.379, issued: 20.379, revenue: 100, invoiceId: 'I2' }]);
  assert.equal(report.uncosted, 10);
  assert.deepEqual(report.idle.map((i) => [i.id, i.lastOut]).sort(), [['A', today], ['B', today], ['S', null]]);
  assert.equal((ok(await call(t, '/inventory/report?from=2020-01-01&to=2020-01-31')) as unknown as InventoryReport).materials.length, 0);
}
