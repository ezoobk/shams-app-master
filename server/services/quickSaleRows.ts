type Row = Record<string, unknown>;

const pick = (row: Row, keys: readonly string[]): Row =>
  Object.fromEntries(keys.filter((k) => row[k] !== undefined).map((k) => [k, row[k]]));

/** Sold serial numbers (with the pieces sold, for a batch) and the most sold materials are read from invoice lines. */
const INVOICE_ITEM = ['serialNumber', 'serialNumbers', 'materialId'];
/** A ready product on the board: its name, serial number, state and sale price. */
const ORDER_ITEM = ['serialNumber', 'desc', 'mfgStatus', 'status', 'sellPrice', 'batchQty', 'readyQty'];

/**
 * An invoice or a work order as a user who only has the quick sale page receives it. A list of what is kept,
 * so a field added later (a cost, a note) stays out until someone adds it here.
 */
export function quickSaleRow(table: string, row: Row): Row {
  const items = (Array.isArray(row.items) ? row.items : []).filter((it): it is Row => Boolean(it) && typeof it === 'object');
  if (table === 'invoices') {
    return { ...pick(row, ['id', 'date', 'type']), items: items.map((it) => pick(it, it.batchQty != null ? [...INVOICE_ITEM, 'requestedQty'] : INVOICE_ITEM)) };
  }
  return { ...pick(row, ['id', 'date']), items: items.map((it) => pick(it, ORDER_ITEM)) };
}
