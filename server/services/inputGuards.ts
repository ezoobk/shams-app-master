import { txQuery } from '../db/tenantContext';
import { cleanPhone, isPartyPhone, PARTY_PHONE_ERROR } from '../../src/config/phoneNumbers';
import { discountTooLargeMessage, isDiscountTooLarge } from '../../src/config/discounts';

export class InvalidInputError extends Error {
  readonly statusCode = 400;
  readonly code = 'INVALID_INPUT';
}

type Row = Record<string, unknown>;

const idOf = (item: Row) => String(item?.id ?? '');

/**
 * Refuses a customer phone that is not a number and stores the rest without spaces or dashes. A phone saved
 * before this rule (some hold two numbers) stays as it is until someone changes it.
 */
export async function normalizeCustomerPhonesInTx(items: Row[]): Promise<void> {
  const typed = items.filter((i) => i && typeof i.phone === 'string' && i.phone.trim() !== '');
  if (typed.length === 0) return;
  const stored = await txQuery<{ id: string; phone: string | null }>(
    'SELECT id, phone FROM public.customers WHERE id = ANY($1::text[])',
    [typed.map(idOf)]
  );
  const before = new Map(stored.rows.map((r) => [r.id, r.phone ?? '']));
  for (const item of typed) {
    if (before.get(idOf(item)) === item.phone) continue;
    if (!isPartyPhone(item.phone)) throw new InvalidInputError(`«${String(item.name ?? '')}»: ${PARTY_PHONE_ERROR}`);
    item.phone = cleanPhone(item.phone);
  }
}

/** A material's price and its grade prices are zero or more. */
export function assertMaterialPrices(items: Row[]): void {
  for (const item of items) {
    const tiers = Array.isArray(item?.priceTiers) ? (item.priceTiers as Array<{ price?: unknown }>) : [];
    if (Number(item?.defaultPrice) < 0 || tiers.some((t) => Number(t?.price) < 0)) {
      throw new InvalidInputError(`سعر المادة «${String(item.name ?? '')}» لا يمكن أن يكون سالباً.`);
    }
  }
}

/** An invoice's discount never exceeds its subtotal. Invoices saved before this rule can be edited as they are. */
export async function assertInvoiceDiscountsInTx(items: Row[]): Promise<void> {
  const over = items.filter((i) => i && isDiscountTooLarge(i.discount, i.total));
  if (over.length === 0) return;
  const stored = await txQuery<{ id: string; total: number; discount: number }>(
    'SELECT id, total::float8 AS total, discount::float8 AS discount FROM public.invoices WHERE id = ANY($1::text[])',
    [over.map(idOf)]
  );
  const before = new Map(stored.rows.map((r) => [r.id, r]));
  for (const item of over) {
    const old = before.get(idOf(item));
    if (old && old.total === Number(item.total) && old.discount === Number(item.discount)) continue;
    throw new InvalidInputError(discountTooLargeMessage(Number(item.discount), Number(item.total) || 0));
  }
}
