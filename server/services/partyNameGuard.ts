import { txQuery } from '../db/tenantContext';
import { partyNameKey } from '../../src/config/partyNames';

export class DuplicatePartyNameError extends Error {
  readonly statusCode = 409;
  readonly code = 'DUPLICATE_PARTY_NAME';
}

/**
 * Rejects customer/supplier upserts that would register the same business twice ("شركة السلام" vs
 * "السلام"). Only new rows and renamed rows are checked, so duplicates that predate this rule do not
 * block unrelated edits.
 */
export async function assertUniquePartyNamesInTx(
  table: 'customers' | 'suppliers' | 'general_accounts',
  items: Array<Record<string, unknown>>
): Promise<void> {
  const existing = await txQuery<{ id: string; name: string }>(`SELECT id, name FROM public.${table}`);
  const byId = new Map(existing.rows.map((r) => [String(r.id), r.name]));
  const owners = new Map<string, { id: string; name: string }>();
  for (const r of existing.rows) {
    const key = partyNameKey(r.name);
    if (key && !owners.has(key)) owners.set(key, { id: String(r.id), name: r.name });
  }
  const label = table === 'customers' ? 'عميل' : table === 'suppliers' ? 'مورد' : 'حساب';

  for (const item of items) {
    const id = String(item?.id ?? '');
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!id || !name) continue;
    if (byId.get(id) === name) continue; // unchanged name
    const key = partyNameKey(name);
    if (!key) continue;
    const owner = owners.get(key);
    const ownerIsOther =
      owner && owner.id !== id && partyNameKey(byId.get(owner.id) ?? owner.name) === key;
    if (ownerIsOther) {
      throw new DuplicatePartyNameError(`يوجد ${label} مسجل مسبقاً بنفس الاسم أو اسم مطابق: «${owner.name}».`);
    }
    owners.set(key, { id, name });
  }
}
