import { txQuery } from '../db/tenantContext';

type Row = Record<string, unknown>;

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What a product cost and earned. Products carry them from the estimate into work orders and invoices. */
const COST_KEYS = ['totalCost', 'cost', 'profit', 'profitPercentage', 'pricingBasis'] as const;
/** Pay: on the employee, on an advance or deduction, and in the overtime worked out from them. */
const SALARY_KEYS = [
  'basicSalary',
  'dailyRate',
  'hourlyRate',
  'overtimeFixedAmount',
  'overtimeRate',
  'baseSalaryOrRate',
  'amount',
  'totalAmount',
] as const;

/** A copy without the given keys at any depth; `materialPrices` also drops the price of each used material. */
function without(value: unknown, keys: ReadonlySet<string>, materialPrices: boolean): unknown {
  if (Array.isArray(value)) return value.map((v) => without(v, keys, materialPrices));
  if (!isRow(value) || value instanceof Date) return value;
  const out: Row = {};
  for (const [key, v] of Object.entries(value)) {
    if (keys.has(key)) continue;
    const cleaned = without(v, keys, materialPrices);
    out[key] =
      materialPrices && key === 'materials' && Array.isArray(cleaned)
        ? cleaned.map((m) => (isRow(m) ? Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'price')) : m))
        : cleaned;
  }
  return out;
}

const COSTS = new Set<string>(COST_KEYS);
const SALARIES = new Set<string>(SALARY_KEYS);

export const hideCosts = <T>(value: T): T => without(value, COSTS, true) as T;
export const hideSalaries = <T>(value: T): T => without(value, SALARIES, false) as T;

const COST_TABLES = new Set(['estimates', 'work_orders', 'invoices', 'deleted_invoices']);
const SALARY_TABLES = new Set(['hr_employees', 'hr_transactions']);

/** One row as someone who may read the table, but perhaps not its costs or salaries, receives it. */
export function visibleRow(table: string, row: Row, may: { costs: boolean; salaries: boolean }): Row {
  // The log keeps copies of whole records, so both rules apply to it.
  let out = row;
  if (!may.costs && (COST_TABLES.has(table) || table === 'audit_logs')) out = hideCosts(out);
  if (!may.salaries && (SALARY_TABLES.has(table) || (table === 'audit_logs' && isHrEntry(row)))) out = hideSalaries(out);
  return out;
}

const isHrEntry = (row: Row): boolean => String(row.targetCollection ?? '').startsWith('hr_');

const productId = (line: Row) => String(line.estimateId ?? line.id ?? '');

function sameProduct(a: Row, b: Row): boolean {
  if (a.serialNumber || b.serialNumber) return a.serialNumber === b.serialNumber;
  if (productId(a) || productId(b)) return productId(a) === productId(b);
  return a.desc === b.desc && a.chassis === b.chassis;
}

/** Bought-in materials and hand-typed lines never had a cost. */
const isProduct = (line: Row) => !line.isMaterial && !line.isCustom;
const lacksCost = (line: Row) =>
  line.totalCost === undefined ||
  (Array.isArray(line.materials) && line.materials.some((m) => isRow(m) && m.price === undefined));

/** `line` with the costs of `source`: the missing ones, or all of them when `replace` is set. */
export function withCostsOf(line: Row, source: Row, replace: boolean): Row {
  const out: Row = { ...line };
  for (const key of COST_KEYS) {
    if (source[key] !== undefined && (replace || out[key] === undefined)) out[key] = source[key];
  }
  if (Array.isArray(line.materials) && Array.isArray(source.materials)) {
    const theirs = source.materials.filter(isRow);
    const same = (a: Row, b: Row | undefined) => Boolean(b) && String(a.id ?? '') === String(b?.id ?? '') && a.name === b?.name;
    out.materials = line.materials.map((m, i) => {
      if (!isRow(m) || (!replace && m.price !== undefined)) return m;
      const match = same(m, theirs[i]) ? theirs[i] : theirs.find((t) => same(m, t));
      return match?.price === undefined ? m : { ...m, price: match.price };
    });
  }
  return out;
}

const linesOf = (rows: Array<{ items: unknown }>): Row[] =>
  rows.flatMap((r) => (Array.isArray(r.items) ? r.items.filter(isRow) : []));

type ItemsRows = { rows: Array<{ items: unknown }> };

/** Where a product new to its document may take its costs from: the quote it came from, its work order, its estimate. */
async function productSourcesInTx(proformaId: string, products: Row[]): Promise<(line: Row) => Row | undefined> {
  const serials = products.map((l) => String(l.serialNumber ?? '')).filter(Boolean);
  const quotes: ItemsRows = proformaId
    ? await txQuery<{ items: unknown }>('SELECT items FROM public.invoices WHERE id = $1', [proformaId])
    : { rows: [] };
  const orders: ItemsRows = serials.length
    ? await txQuery<{ items: unknown }>(
        `SELECT items FROM public.work_orders w
         WHERE jsonb_typeof(w.items) = 'array'
           AND EXISTS (SELECT 1 FROM jsonb_array_elements(w.items) l WHERE l->>'serialNumber' = ANY($1::text[]))`,
        [serials]
      )
    : { rows: [] };
  const estimates = await txQuery<Row>(
    `SELECT id, total_cost::float8 AS "totalCost", profit_percentage::float8 AS "profitPercentage", materials
     FROM public.estimates WHERE id = ANY($1::text[])`,
    [products.map(productId).filter(Boolean)]
  );
  const lines = [...linesOf(orders.rows), ...linesOf(quotes.rows)].filter((l) => l.totalCost !== undefined);
  const byEstimate = new Map(estimates.rows.map((e) => [String(e.id), e]));
  return (line) => lines.find((s) => sameProduct(line, s)) ?? byEstimate.get(productId(line));
}

/** Products of a new work order with the costs of their estimate or quote: the missing ones, or all when the user does not see them. */
export async function withSourceCostsInTx(products: Row[], proformaId: string, trusted: boolean): Promise<Row[]> {
  const needs = (l: Row) => isProduct(l) && (!trusted || lacksCost(l));
  if (!products.some(needs)) return products;
  const sourceOf = await productSourcesInTx(proformaId, products);
  return products.map((l) => {
    const source = needs(l) ? sourceOf(l) : undefined;
    return source ? withCostsOf(l, source, !trusted) : l;
  });
}

/**
 * Someone who does not see costs still saves whole documents: a sale marks its product in the work order.
 * Their copy has no costs, so before saving, each product gets back those of the saved document, whatever it
 * had there; a product new to an invoice takes them from its work order or estimate. `trusted` (the user sees
 * costs) only fills what is missing from the saved document, such as when a manager undoes a change logged by
 * someone who does not.
 */
export async function restoreHiddenCostsInTx(table: string, items: Row[], trusted: boolean): Promise<Row[]> {
  if (table !== 'work_orders' && table !== 'invoices' && table !== 'deleted_invoices') return items;
  const savedSql =
    table === 'work_orders'
      ? 'SELECT items FROM public.work_orders WHERE id = $1'
      : `SELECT items FROM public.invoices WHERE id = $1
         UNION ALL SELECT items FROM public.deleted_invoices WHERE id = $1`;
  const out: Row[] = [];
  for (const item of items) {
    const lines = isRow(item) && Array.isArray(item.items) ? item.items : [];
    const needs = (l: unknown): l is Row => isRow(l) && isProduct(l) && (!trusted || lacksCost(l));
    if (!lines.some(needs)) {
      out.push(item);
      continue;
    }
    const saved = linesOf((await txQuery<{ items: unknown }>(savedSql, [String(item.id ?? '')])).rows);
    const savedLine = (l: Row) => saved.find((s) => sameProduct(l, s));
    const added = lines.filter(needs).filter((l) => !savedLine(l));
    const sourceOf =
      !trusted && added.length > 0 && table !== 'work_orders'
        ? await productSourcesInTx(String(item.sourceProformaId ?? ''), added)
        : () => undefined;
    out.push({
      ...item,
      items: lines.map((l) => {
        const source = needs(l) ? savedLine(l) ?? sourceOf(l) : undefined;
        return source ? withCostsOf(l as Row, source, !trusted) : l;
      }),
    });
  }
  return out;
}
