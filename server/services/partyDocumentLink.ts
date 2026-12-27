import crypto from 'node:crypto';
import { partyNameKey } from '../../src/config/partyNames';
import { PRODUCTION_INVOICE_TYPE } from '../../src/config/productionInvoice';
import { upsertCollection } from '../db/repos/collectionRepo';
import { txQuery } from '../db/tenantContext';
import { RECEIVABLE_INVOICE_TYPE } from './paymentService';

/** Which customer or supplier a saved invoice belongs to, for the client to keep and to tell the user. */
export interface PartyLink {
  documentId: string;
  partyId: string;
  partyName: string;
  /** They were not registered and this save registered them. */
  created: boolean;
}

export type PartyTable = 'customers' | 'suppliers';
export type PartyDocumentTable = 'invoices' | 'purchase_invoices';

type Row = Record<string, unknown>;

interface PartyRow {
  id: string;
  name: string;
  is_cash: boolean;
}

interface PartySide {
  parties: PartyTable;
  documents: PartyDocumentTable;
  /** Deleted invoices, kept with their party so a restored one finds its account. */
  archive: 'deleted_invoices' | null;
  partyType: 'customer' | 'supplier';
  idColumn: 'customer_id' | 'supplier_id';
  nameColumn: 'customer_name' | 'supplier_name';
  idKey: 'customerId' | 'supplierId';
  nameKey: 'customerName' | 'supplierName';
  newIdPrefix: 'C' | 'S';
  /** Documents whose name is this kind of party's, as SQL and for one item. */
  ownSql: string;
  isOwn: (item: Row) => boolean;
  /** Documents that count in the account, as SQL and for one item; saving one registers an unknown name. */
  countsSql: string;
  counts: (item: Row) => boolean;
}

const SIDES: Record<PartyDocumentTable, PartySide> = {
  invoices: {
    parties: 'customers',
    documents: 'invoices',
    archive: 'deleted_invoices',
    partyType: 'customer',
    idColumn: 'customer_id',
    nameColumn: 'customer_name',
    idKey: 'customerId',
    nameKey: 'customerName',
    newIdPrefix: 'C',
    // A production invoice names a technician, not a customer.
    ownSql: `d.type <> '${PRODUCTION_INVOICE_TYPE}'`,
    isOwn: (item) => item.type !== PRODUCTION_INVOICE_TYPE,
    countsSql: `d.type = '${RECEIVABLE_INVOICE_TYPE}'`,
    counts: (item) => item.type === RECEIVABLE_INVOICE_TYPE,
  },
  purchase_invoices: {
    parties: 'suppliers',
    documents: 'purchase_invoices',
    archive: null,
    partyType: 'supplier',
    idColumn: 'supplier_id',
    nameColumn: 'supplier_name',
    idKey: 'supplierId',
    nameKey: 'supplierName',
    newIdPrefix: 'S',
    ownSql: 'TRUE',
    isOwn: () => true,
    countsSql: `COALESCE(d.status, 'completed') <> 'draft'`,
    counts: (item) => (item.status ?? 'completed') !== 'draft',
  },
};

const sideOf = (table: PartyTable): PartySide => (table === 'customers' ? SIDES.invoices : SIDES.purchase_invoices);

const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

const loadParties = async (table: PartyTable): Promise<PartyRow[]> =>
  (
    await txQuery<PartyRow>(
      `SELECT id, name, ${table === 'customers' ? 'is_cash' : 'FALSE AS is_cash'} FROM public.${table} ORDER BY id`
    )
  ).rows;

/**
 * Sets the customer's or supplier's id on invoices about to be saved, so an account follows the party and not
 * the spelling of the name. An invoice that counts in the accounts registers a name nobody has: its debt has to
 * show there. The name on the invoice stays as it was typed.
 *
 * Walk-in cash sales keep no id; they are matched by the cash customer's fixed name.
 */
export async function linkDocumentPartiesInTx(table: PartyDocumentTable, items: Row[]): Promise<PartyLink[]> {
  const side = SIDES[table];
  const own = items.filter((i) => i && text(i.id) && side.isOwn(i));
  if (own.length === 0) return [];

  let parties = await loadParties(side.parties);
  const saved = await txQuery<{ id: string; party_id: string | null; party_name: string | null }>(
    `SELECT id, ${side.idColumn} AS party_id, ${side.nameColumn} AS party_name FROM public.${side.documents} WHERE id = ANY($1::text[])${
      side.archive
        ? `
     UNION ALL
     SELECT id, ${side.idColumn}, ${side.nameColumn} FROM public.${side.archive} d
     WHERE id = ANY($1::text[])
       AND NOT EXISTS (SELECT 1 FROM public.${side.documents} i WHERE i.tenant_id = d.tenant_id AND i.id = d.id)`
        : ''
    }`,
    [own.map((i) => text(i.id))]
  );
  const savedById = new Map(saved.rows.map((r) => [r.id, r]));

  /** null: nobody has this name. */
  const find = (item: Row, name: string): PartyRow | null => {
    const byId = (id: string) => (id ? parties.find((p) => p.id === id) : undefined);
    const before = savedById.get(text(item.id));
    const sent = byId(text(item[side.idKey]));
    if (sent && sent.name.trim() === name) return sent;
    // Same name as last saved: still the same party, even if the register's spelling changed since.
    const kept = before && text(before.party_name) === name ? byId(text(before.party_id)) : undefined;
    if (kept) return kept;
    const exact = parties.filter((p) => p.name.trim() === name);
    const named = exact.find((p) => p.is_cash) ?? exact[0];
    if (named) return named;
    // A new invoice made from another document of a party renamed since.
    return !before && sent ? sent : null;
  };

  const links: PartyLink[] = [];
  for (const item of own) {
    const name = text(item[side.nameKey]);
    if (!name) continue;
    let party = find(item, name);
    let created = false;
    if (!party && side.counts(item)) {
      // Two people saving the same new name at once must not register it twice.
      await txQuery(`SELECT pg_advisory_xact_lock(hashtext($1 || current_setting('app.current_tenant', true)))`, [
        `new-${side.partyType}:`,
      ]);
      parties = await loadParties(side.parties);
      const key = partyNameKey(name);
      party = find(item, name) ?? (key ? parties.find((p) => !p.is_cash && partyNameKey(p.name) === key) : undefined) ?? null;
      if (!party) {
        party = { id: `${side.newIdPrefix}${Date.now()}${crypto.randomInt(1000, 10000)}`, name, is_cash: false };
        await upsertCollection(side.parties, [{ id: party.id, name, phone: '', notes: '' }]);
        parties.push(party);
        created = true;
      }
    }
    if (!party || party.is_cash) {
      item[side.idKey] = null;
      continue;
    }
    item[side.idKey] = party.id;
    links.push({ documentId: text(item.id), partyId: party.id, partyName: party.name, created });
  }
  return links;
}

async function linkByNameInTx(side: PartySide, partyId: string, name: string): Promise<number> {
  let linked = 0;
  for (const table of [side.documents, side.archive]) {
    if (!table) continue;
    const res = await txQuery(
      `UPDATE public.${table} d SET ${side.idColumn} = $1
       WHERE d.${side.idColumn} IS NULL AND ${side.ownSql} AND btrim(d.${side.nameColumn}) = $2`,
      [partyId, name]
    );
    linked += res.rowCount ?? 0;
  }
  await txQuery(
    `UPDATE public.payments SET party_id = $1
     WHERE party_type = $3 AND party_id IS NULL AND btrim(party_name) = $2`,
    [partyId, name, side.partyType]
  );
  return linked;
}

/**
 * Call before customers or suppliers are saved: ties documents that carry only a name to the party who has it,
 * under the name they have now and the one they are getting. Without this, renaming a party would leave their
 * older invoices and vouchers behind. Returns how many invoices were tied.
 */
export async function linkDocumentsToPartiesInTx(table: PartyTable, items: Row[]): Promise<number> {
  const side = sideOf(table);
  const parties = await loadParties(table);
  let linked = 0;
  for (const item of items) {
    const id = text(item?.id);
    const next = text(item?.name);
    const current = parties.find((p) => p.id === id);
    if (!id || !next || current?.is_cash || current?.name.trim() === next) continue;
    const old = current?.name.trim() ?? '';
    // A name two parties share (older data) says nothing about whose document it is.
    const isTheirs = (name: string) => name && !parties.some((p) => p.id !== id && p.name.trim() === name);
    if (isTheirs(old)) linked += await linkByNameInTx(side, id, old);
    if (isTheirs(next)) linked += await linkByNameInTx(side, id, next);
  }
  return linked;
}

export class PartyHasMovementsError extends Error {
  readonly statusCode = 409;
  readonly code = 'PARTY_HAS_MOVEMENTS';
}

/**
 * Call before customers or suppliers are deleted. Refuses while they have invoices, vouchers, open work orders
 * or an opening balance: deleting the party would take that money out of the accounts without anyone noticing.
 * Documents outside the account (proformas, drafts) go back to being matched by name.
 */
export async function preparePartyDeletionInTx(table: PartyTable, ids: Array<string | number>): Promise<void> {
  const side = sideOf(table);
  // deleteFromCollection also tries an id with and without a trailing ".0".
  const wanted = [...new Set(ids.flatMap((id) => [String(id), String(id).replace(/\.0$/, ''), `${String(id)}.0`]))];
  const res = await txQuery<{ name: string; invoices: number; vouchers: number; orders: number; opening: string }>(
    `SELECT p.name, COALESCE(p.opening_balance, 0)::text AS opening,
       (SELECT COUNT(*)::int FROM public.${side.documents} d
        WHERE d.tenant_id = p.tenant_id AND ${side.countsSql}
          AND (d.${side.idColumn} = p.id OR (d.${side.idColumn} IS NULL AND btrim(d.${side.nameColumn}) = btrim(p.name)))) AS invoices,
       (SELECT COUNT(*)::int FROM public.payments v
        WHERE v.tenant_id = p.tenant_id AND v.party_type = $2
          AND (v.party_id = p.id OR (v.party_id IS NULL AND btrim(v.party_name) = btrim(p.name)))) AS vouchers,
       ${
         table === 'customers'
           ? `(SELECT COUNT(*)::int FROM public.open_work_orders o WHERE o.tenant_id = p.tenant_id AND o.customer_id = p.id)`
           : '0'
       } AS orders
     FROM public.${table} p WHERE p.id = ANY($1::text[]) ORDER BY p.name`,
    [wanted, side.partyType]
  );
  for (const p of res.rows) {
    const has = [
      p.invoices > 0 ? `فواتير: ${p.invoices}` : '',
      p.vouchers > 0 ? `سندات: ${p.vouchers}` : '',
      p.orders > 0 ? `أوامر عمل مفتوحة: ${p.orders}` : '',
      Math.abs(Number(p.opening) || 0) > 0.0005 ? 'رصيد افتتاحي' : '',
    ].filter(Boolean);
    if (has.length > 0) {
      throw new PartyHasMovementsError(
        `لا يمكن حذف «${p.name}» لأن له حركة في الحسابات (${has.join('، ')})، وحذفه يخفي رصيده. يمكنك تعديل اسمه بدلاً من حذفه.`
      );
    }
  }

  for (const docs of [side.documents, side.archive]) {
    if (!docs) continue;
    await txQuery(
      `UPDATE public.${docs} d SET ${side.idColumn} = NULL FROM public.${table} p
       WHERE p.id = ANY($1::text[]) AND p.tenant_id = d.tenant_id AND d.${side.idColumn} = p.id
         AND btrim(d.${side.nameColumn}) = btrim(p.name)`,
      [wanted]
    );
  }
}
