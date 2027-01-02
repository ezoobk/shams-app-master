import assert from 'node:assert/strict';
import type { InventoryReport, InventoryState } from '../src/config/inventory';
import { localDateISO } from '../src/utils/localDate';
import type { StockCheckTools } from './verifyInventoryStock';

type Row = Record<string, unknown>;

/** Batches (docs/design/production-batches.md): issuing, selling and shipping by quantity, and stock by ready pieces. */
export async function verifyBatches({ call, register, save, one, list, run }: StockCheckTools): Promise<void> {
  // A new company starts with the numbering of its activity
  const numbering = async (tag: string, industry: string) =>
    ((await call((await register(tag, { industry })).token, '/store/shams_appSettings')).body.data as Row).workOrderNumbering ?? 'unit';
  assert.deepEqual([await numbering('wood', 'carpentry'), await numbering('homes', 'trailers')], ['batch', 'unit']);

  const c = await register('batch');
  const t = c.token;
  const today = localDateISO();
  const ok = (r: { status: number; body: Row }) => assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.body));
  const qtyOf = async (id: string) => ((await call(t, '/inventory/state')).body.data as InventoryState).items.find((i) => i.materialId === id)!.qty;
  const issue = (lines: Row[], over: Row = {}) => call(t, '/work-orders/issue', { lines, ...over });
  const chair = { id: 'E1', desc: 'كرسي', sellPrice: 50, totalCost: 20, materials: [{ id: 'm1', name: 'خشب', masterId: 'W', qty: 2, unit: 'متر', price: 10 }] };
  const table = { id: 'E2', desc: 'طاولة', sellPrice: 90, materials: [] };

  await save(t, 'master_materials', { id: 'W', name: 'خشب', unit: 'متر', defaultPrice: 10 });
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'W', qty: 500, unitCost: 10 }] }));
  ok(await save(t, 'customers', { id: 'C1', name: 'زبون أول' }, { id: 'C2', name: 'زبون ثان' }));

  // ── Issuing: numbers from the server, one batch order, one order per unit; nothing of the cart is kept ──
  const made = await issue([
    { item: { ...chair, requestedQty: 7, serialNumber: 'SN-X', status: 'مباع', batchQty: 3 }, qty: 100, mode: 'batch' },
    { item: table, qty: 5, mode: 'batch' },
    { item: table, qty: 3, mode: 'unit' },
  ], { customerName: 'زبون أول' });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const issued = made.body.data as { orderIds: string[]; batchOrderId: string; unitOrders: number };
  assert.deepEqual([issued.orderIds.length, issued.unitOrders], [4, 3]);
  let order = await one(t, 'work_orders', issued.batchOrderId);
  const [line] = order.items as Row[];
  const SN = `${issued.batchOrderId}-01`;
  assert.deepEqual([line.serialNumber, line.batchQty, line.readyQty, line.status, line.requestedQty], [SN, 100, 0, 'قيد التصنيع', undefined]);
  const all = await list(t, 'work_orders');
  const serials = all.flatMap((o) => (o.items as Row[]).map((i) => i.serialNumber));
  assert.deepEqual([all.length, new Set(serials).size], [4, 5], 'every product has a number of its own');

  // Two users issuing at the same moment never share a number
  const both = await Promise.all([1, 2, 3, 4].map(() => issue([{ item: table, qty: 5, mode: 'unit' }])));
  both.forEach(ok);
  const after = await list(t, 'work_orders');
  assert.deepEqual([after.length, new Set(after.flatMap((o) => (o.items as Row[]).map((i) => i.serialNumber))).size], [24, 25]);

  // Refused whole
  assert.equal((await issue([{ item: table, qty: 1001, mode: 'unit' }])).status, 422);
  assert.equal((await issue([{ item: table, qty: 1.5, mode: 'batch' }])).status, 400);
  assert.equal((await list(t, 'work_orders')).length, 24);

  // ── Stock follows the ready pieces ──
  const ready = async (n: number) => {
    order = await one(t, 'work_orders', issued.batchOrderId);
    const status = n >= 100 ? 'جاهز' : 'قيد التصنيع';
    ok(await save(t, 'work_orders', { ...order, items: (order.items as Row[]).map((i) => (i.serialNumber === SN ? { ...i, readyQty: n, status, mfgStatus: status } : i)) }));
  };
  const preview = async (n: number) => ((await call(t, `/inventory/production/${SN}?ready=${n}`)).body.data as { lines: Array<{ planned: number; onReady: number }> }).lines[0];
  const before = await preview(30);
  assert.deepEqual([before.planned, before.onReady], [200, 60], 'the whole batch is planned, 30 pieces are due');
  await ready(30);
  assert.equal(await qtyOf('W'), 440);
  await ready(30);
  assert.equal(await qtyOf('W'), 440, 'saving again takes nothing');
  assert.equal((await preview(50)).onReady, 40);
  await ready(50);
  assert.equal(await qtyOf('W'), 400);
  await ready(40);
  assert.equal(await qtyOf('W'), 420, 'pieces taken back return their material');

  // ── Selling by quantity ──
  const invoice = (id: string, customer: string, qty: number, over: Row = {}) => ({
    id, type: 'نهائية', date: today, customerName: customer, total: qty * 50, discount: 0, netTotal: qty * 50,
    items: [{ desc: 'كرسي', serialNumber: SN, batchQty: 100, requestedQty: qty, sellPrice: 50 }], ...over,
  });
  ok(await save(t, 'invoices', invoice(`F1-${run}`, 'زبون أول', 20)));
  ok(await save(t, 'invoices', invoice(`F2-${run}`, 'زبون ثان', 70)));
  const over = await save(t, 'invoices', invoice(`F3-${run}`, 'زبون ثان', 11));
  assert.deepEqual([over.status, over.body.code], [409, 'BATCH_LIMIT'], JSON.stringify(over.body));
  assert.equal((await list(t, 'invoices')).length, 2, 'a refused invoice is not stored');
  assert.equal((await save(t, 'invoices', invoice(`F3-${run}`, 'زبون ثان', 1.5))).status, 409);
  ok(await save(t, 'invoices', { ...invoice(`P1-${run}`, 'زبون ثان', 500), type: 'مبدئية' }));
  ok(await save(t, 'invoices', invoice(`F2-${run}`, 'زبون ثان', 75)));
  // Five are left: of two invoices at the same moment wanting them, one is refused
  const race = await Promise.all([1, 2, 3].map((n) => save(t, 'invoices', invoice(`R${n}-${run}`, 'زبون ثان', 5))));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409, 409]);
  const winner = `R${race.findIndex((r) => r.status === 200) + 1}-${run}`;
  ok(await call(t, '/collection/invoices/delete', { ids: [winner, `F2-${run}`] }));

  // ── Quick sale: ready and unsold pieces only (40 ready, 20 sold) ──
  const sell = (id: string, qty: number) =>
    call(t, '/pos/sales', { clientSaleId: `${id}-${run}-batch`, lines: [{ kind: 'product', serialNumber: SN, desc: 'كرسي', qty, unitPrice: 50 }], payments: [{ method: 'cash', amount: qty * 50 }] });
  assert.equal((await sell('a', 21)).status, 409);
  const sale = await sell('b', 15);
  assert.equal(sale.status, 201, JSON.stringify(sale.body));
  const saleId = ((sale.body.data as Row).invoice as Row).id as string;
  const two = await Promise.all([sell('c', 5), sell('d', 5)]);
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409], 'two cashiers cannot sell the same pieces');
  const item = ((await one(t, 'work_orders', issued.batchOrderId)).items as Row[])[0];
  assert.deepEqual([item.status, item.readyQty], ['قيد التصنيع', 40], 'a sale does not change the batch');
  ok(await call(t, `/invoices/${encodeURIComponent(saleId)}/return`, { mode: 'refund' }));
  ok(await sell('e', 15));

  // ── Shipping: never more than is ready ──
  const ship = (id: string, qty: number) => ({ id, date: today, customerName: 'زبون أول', destination: 'الموقع', driverName: 'سائق', items: [{ serialNumber: SN, desc: 'كرسي', qty, batchQty: 100 }] });
  ok(await save(t, 'shipping_orders', ship('S1', 20)));
  assert.equal((await save(t, 'shipping_orders', ship('S2', 21))).status, 409);
  ok(await save(t, 'shipping_orders', ship('S1', 18)));
  const below = { ...order, items: (order.items as Row[]).map((i) => (i.serialNumber === SN ? { ...i, readyQty: 17 } : i)) };
  const refused = await save(t, 'work_orders', below);
  assert.deepEqual([refused.status, refused.body.code], [409, 'BATCH_LIMIT'], 'ready pieces cannot drop below the shipped ones');

  // ── Report: pieces sold in the period at what one piece cost ──
  const report = (await call(t, `/inventory/report?from=${today}&to=${today}`)).body.data as InventoryReport;
  const product = report.products.find((p) => p.serial === SN)!;
  assert.deepEqual([product.estimated, product.actual, product.revenue], [800, 800, 2000], JSON.stringify(product));
}
