import crypto from 'node:crypto';
import { partyNameKey } from '../../src/config/partyNames';
import { PRODUCTION_INVOICE_TYPE } from '../../src/config/productionInvoice';
import { upsertCollection } from '../db/repos/collectionRepo';
import { txQuery } from '../db/tenantContext';
import { RECEIVABLE_INVOICE_TYPE } from './paymentService';

/** Which customer a saved invoice belongs to, for the client to keep and to tell the user. */
export interface InvoiceCustomerLink {
  invoiceId: string;
  customerId: string;
  customerName: string;
  /** The customer was not registered and this save registered them. */
  created: boolean;
}

type Row = Record<string, unknown>;

interface CustomerRow {
  id: string;
  name: string;
  is_cash: boolean;
}

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

const loadCustomers = async (): Promise<CustomerRow[]> =>
  (await txQuery<CustomerRow>('SELECT id, name, is_cash FROM public.customers ORDER BY id')).rows;

/**
 * Sets customerId on invoices about to be saved, so an account follows the customer and not the spelling of
 * the name. A final invoice in a name nobody registered registers that customer: its debt has to show in the
 * accounts. The name printed on the invoice stays as it was typed.
 *
 * Walk-in cash sales keep no id (they are matched by the cash customer's fixed name), and production invoices
 * name a technician, not a customer.
 */
export async function linkInvoiceCustomersInTx(items: Row[]): Promise<InvoiceCustomerLink[]> {
  const sales = items.filter((i) => i && text(i.id) && i.type !== PRODUCTION_INVOICE_TYPE);
  if (sales.length === 0) return [];

  let customers = await loadCustomers();
  const saved = await txQuery<{ id: string; customer_id: string | null; customer_name: string | null }>(
    `SELECT id, customer_id, customer_name FROM public.invoices WHERE id = ANY($1::text[])
     UNION ALL
     SELECT id, customer_id, customer_name FROM public.deleted_invoices d
     WHERE id = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM public.invoices i WHERE i.tenant_id = d.tenant_id AND i.id = d.id)`,
    [sales.map((i) => text(i.id))]
  );
  const savedById = new Map(saved.rows.map((r) => [r.id, r]));

  /** null: nobody has this name. */
  const find = (item: Row, name: string): CustomerRow | null => {
    const byId = (id: string) => (id ? customers.find((c) => c.id === id) : undefined);
    const before = savedById.get(text(item.id));
    const sent = byId(text(item.customerId));
    if (sent && sent.name.trim() === name) return sent;
    // Same name as last saved: still the same customer, even if the register's spelling changed since.
    const kept = before && text(before.customer_name) === name ? byId(text(before.customer_id)) : undefined;
    if (kept) return kept;
    const exact = customers.filter((c) => c.name.trim() === name);
    const named = exact.find((c) => c.is_cash) ?? exact[0];
    if (named) return named;
    // A new invoice made from another document of a customer renamed since.
    return !before && sent ? sent : null;
  };

  const links: InvoiceCustomerLink[] = [];
  for (const item of sales) {
    const name = text(item.customerName);
    if (!name) continue;
    let customer = find(item, name);
    let created = false;
    if (!customer && item.type === RECEIVABLE_INVOICE_TYPE) {
      // Two people saving the same new name at once must not register it twice.
      await txQuery(`SELECT pg_advisory_xact_lock(hashtext('new-customer:' || current_setting('app.current_tenant', true)))`);
      customers = await loadCustomers();
      const key = partyNameKey(name);
      customer = find(item, name) ?? (key ? customers.find((c) => !c.is_cash && partyNameKey(c.name) === key) : undefined) ?? null;
      if (!customer) {
        customer = { id: `C${Date.now()}${crypto.randomInt(1000, 10000)}`, name, is_cash: false };
        await upsertCollection('customers', [{ id: customer.id, name, phone: '', notes: '' }]);
        customers.push(customer);
        created = true;
      }
    }
    if (!customer || customer.is_cash) {
      item.customerId = null;
      continue;
    }
    item.customerId = customer.id;
    links.push({ invoiceId: text(item.id), customerId: customer.id, customerName: customer.name, created });
  }
  return links;
}

async function linkByNameInTx(customerId: string, name: string): Promise<number> {
  const invoices = await txQuery(
    `UPDATE public.invoices SET customer_id = $1
     WHERE customer_id IS NULL AND type <> $3 AND btrim(customer_name) = $2`,
    [customerId, name, PRODUCTION_INVOICE_TYPE]
  );
  await txQuery(
    `UPDATE public.deleted_invoices SET customer_id = $1
     WHERE customer_id IS NULL AND type <> $3 AND btrim(customer_name) = $2`,
    [customerId, name, PRODUCTION_INVOICE_TYPE]
  );
  await txQuery(
    `UPDATE public.payments SET party_id = $1
     WHERE party_type = 'customer' AND party_id IS NULL AND btrim(party_name) = $2`,
    [customerId, name]
  );
  return invoices.rowCount ?? 0;
}

/**
 * Call before customers are saved: ties documents that carry only a name to the customer who has it, under the
 * name they have now and the one they are getting. Without this, renaming a customer would leave their older
 * invoices and vouchers behind. Returns how many invoices were tied.
 */
export async function linkDocumentsToCustomersInTx(items: Row[]): Promise<number> {
  const customers = await loadCustomers();
  let linked = 0;
  for (const item of items) {
    const id = text(item?.id);
    const next = text(item?.name);
    const current = customers.find((c) => c.id === id);
    if (!id || !next || current?.is_cash || current?.name.trim() === next) continue;
    const old = current?.name.trim() ?? '';
    // A name two customers share (older data) says nothing about whose document it is.
    const isTheirs = (name: string) => name && !customers.some((c) => c.id !== id && c.name.trim() === name);
    if (isTheirs(old)) linked += await linkByNameInTx(id, old);
    if (isTheirs(next)) linked += await linkByNameInTx(id, next);
  }
  return linked;
}

/**
 * Call before customers are deleted: their documents in the same name go back to being matched by name, so
 * registering the customer again brings the account back, as it always did.
 */
export async function unlinkDeletedCustomersInTx(ids: Array<string | number>): Promise<void> {
  const params = [ids.map((id) => String(id))];
  for (const table of ['invoices', 'deleted_invoices']) {
    await txQuery(
      `UPDATE public.${table} d SET customer_id = NULL FROM public.customers c
       WHERE c.id = ANY($1::text[]) AND c.tenant_id = d.tenant_id AND d.customer_id = c.id AND btrim(d.customer_name) = btrim(c.name)`,
      params
    );
  }
  await txQuery(
    `UPDATE public.payments p SET party_id = NULL FROM public.customers c
     WHERE c.id = ANY($1::text[]) AND c.tenant_id = p.tenant_id AND p.party_type = 'customer'
       AND p.party_id = c.id AND btrim(p.party_name) = btrim(c.name)`,
    params
  );
}
