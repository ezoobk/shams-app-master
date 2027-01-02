import { batchQtyOf, isBatchLine, readyQtyOf, shippedQtyBySerial, soldQtyBySerial } from '../../src/config/productionBatch';
import { txQuery } from '../db/tenantContext';

/**
 * Keeps the pieces sold and shipped out of a batch within what it has. Sold and shipped are never stored:
 * they are summed here from the saved documents, behind a lock on the work order, so two users saving at
 * the same moment cannot together take more than the batch.
 */
type Row = Record<string, unknown>;

export class BatchLimitError extends Error {
  readonly statusCode = 409;
  readonly code = 'BATCH_LIMIT';
}

const rowsOf = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => typeof x === 'object' && x !== null) : []);

/** The lines of a shipping order; one saved without any has none. */
const SHIPPED_ITEMS = `CASE WHEN jsonb_typeof(data->'items') = 'array' THEN data->'items' ELSE '[]'::jsonb END`;

const containing = (items: string) => `EXISTS (SELECT 1 FROM jsonb_array_elements(${items}) e WHERE e->>'serialNumber' = ANY($1::text[]))`;

/** Pieces of these batches on saved final invoices. */
export async function soldPiecesInTx(serials: string[]): Promise<Map<string, number>> {
  if (serials.length === 0) return new Map();
  const res = await txQuery<{ id: string; type: string; items: Row[] }>(
    `SELECT id, type, items FROM public.invoices WHERE type = 'نهائية' AND ${containing('items')}`,
    [serials]
  );
  return soldQtyBySerial(res.rows);
}

async function shippedPiecesInTx(serials: string[]): Promise<Map<string, number>> {
  const res = await txQuery<{ id: string; items: Row[] }>(
    `SELECT id, ${SHIPPED_ITEMS} AS items FROM public.shipping_orders WHERE ${containing(SHIPPED_ITEMS)}`,
    [serials]
  );
  return shippedQtyBySerial(res.rows);
}

/** The ready pieces of a batch cannot drop below the ones that already left the factory. */
async function assertReadyCoversShippedInTx(orderIds: string[]): Promise<void> {
  const orders = await txQuery<{ items: unknown }>('SELECT items FROM public.work_orders WHERE id = ANY($1::text[])', [orderIds]);
  const batches = orders.rows.flatMap((o) => rowsOf(o.items)).filter((i) => isBatchLine(i) && i.serialNumber);
  if (batches.length === 0) return;
  const shipped = await shippedPiecesInTx(batches.map((i) => String(i.serialNumber)));
  for (const batch of batches) {
    const out = shipped.get(String(batch.serialNumber)) ?? 0;
    if (out <= readyQtyOf(batch)) continue;
    throw new BatchLimitError(
      `نُقلت ${out} من الدفعة «${String(batch.desc ?? '')}» (${String(batch.serialNumber)})، فلا تكون الكمية الجاهزة أقل من ذلك.`
    );
  }
}

/** Called after final invoices, shipping orders or work orders were written; refusing rolls the request back. */
export async function assertBatchLimitsInTx(table: string, ids: unknown[]): Promise<void> {
  if (table === 'work_orders') return assertReadyCoversShippedInTx(ids.map(String));
  if (table !== 'invoices' && table !== 'shipping_orders') return;
  const saved = await txQuery<{ items: unknown }>(
    table === 'invoices'
      ? `SELECT items FROM public.invoices WHERE id = ANY($1::text[]) AND type = 'نهائية'`
      : `SELECT ${SHIPPED_ITEMS} AS items FROM public.shipping_orders WHERE id = ANY($1::text[])`,
    [ids.map(String)]
  );
  const lines = saved.rows.flatMap((r) => rowsOf(r.items));
  const serials = [...new Set(lines.map((l) => String(l.serialNumber ?? '').trim()).filter(Boolean))];
  if (serials.length === 0) return;

  const orders = await txQuery<{ items: unknown }>(
    `SELECT items FROM public.work_orders
     WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(items) e WHERE e->>'serialNumber' = ANY($1::text[]) AND e->>'batchQty' IS NOT NULL)
     ORDER BY id FOR UPDATE`,
    [serials]
  );
  const wanted = new Set(serials);
  const batches = new Map(
    orders.rows
      .flatMap((o) => rowsOf(o.items))
      .filter((i) => isBatchLine(i) && wanted.has(String(i.serialNumber)))
      .map((i) => [String(i.serialNumber), i])
  );
  if (batches.size === 0) return;

  for (const line of lines) {
    const batch = batches.get(String(line.serialNumber ?? '').trim());
    if (!batch) continue;
    const qty = Number((table === 'invoices' ? line.requestedQty : line.qty) ?? 1);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new BatchLimitError(`كمية «${String(batch.desc ?? batch.serialNumber)}» يجب أن تكون عدداً صحيحاً من 1 فأكثر.`);
    }
  }
  const keys = [...batches.keys()];
  const taken = table === 'invoices' ? await soldPiecesInTx(keys) : await shippedPiecesInTx(keys);
  for (const [serial, batch] of batches) {
    const total = taken.get(serial) ?? 0;
    const most = table === 'invoices' ? batchQtyOf(batch) : readyQtyOf(batch);
    if (total <= most) continue;
    const name = `«${String(batch.desc ?? '')}» (${serial})`;
    throw new BatchLimitError(
      table === 'invoices'
        ? `المباع من الدفعة ${name} سيصبح ${total}، وكميتها ${most}. راجع الفواتير الأخرى ثم أعد المحاولة.`
        : `المنقول من الدفعة ${name} سيصبح ${total}، والجاهز منها ${most}.`
    );
  }
}
