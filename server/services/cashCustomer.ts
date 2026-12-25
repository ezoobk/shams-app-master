import { txQuery } from '../db/tenantContext';

export class CashCustomerProtectedError extends Error {
  readonly statusCode = 409;
  readonly code = 'CASH_CUSTOMER_PROTECTED';
}

/** The company's walk-in cash customer (migration 047). */
export async function loadCashCustomerIdInTx(): Promise<string | null> {
  const res = await txQuery<{ id: string }>('SELECT id FROM public.customers WHERE is_cash LIMIT 1');
  return res.rows[0]?.id ?? null;
}

/**
 * The cash customer keeps its name, which ties walk-in sales to it, and carries no opening balance.
 * Rows sent back unchanged with a batch are fine.
 */
export async function assertCashCustomerUnchangedInTx(items: Array<Record<string, unknown>>): Promise<void> {
  const res = await txQuery<{ id: string; name: string; opening_balance: string }>(
    'SELECT id, name, opening_balance::text FROM public.customers WHERE is_cash LIMIT 1'
  );
  const cash = res.rows[0];
  const item = cash && items.find((i) => String(i?.id ?? '') === cash.id);
  if (!item) return;
  const renamed = String(item.name ?? '').trim() !== cash.name.trim();
  const rebalanced = Math.abs((Number(item.openingBalance) || 0) - (Number(cash.opening_balance) || 0)) > 0.0005;
  if (renamed || rebalanced) {
    throw new CashCustomerProtectedError('«عميل نقدي» حساب ثابت للمبيعات النقدية: لا يُغيَّر اسمه ولا رصيده الافتتاحي.');
  }
}

export async function assertNotDeletingCashCustomerInTx(ids: Array<string | number>): Promise<void> {
  const cashId = await loadCashCustomerIdInTx();
  // deleteFromCollection also tries an id with and without a trailing ".0".
  const plain = (id: string | number) => String(id).replace(/\.0$/, '');
  if (cashId && ids.some((id) => plain(id) === plain(cashId))) {
    throw new CashCustomerProtectedError('«عميل نقدي» حساب ثابت للمبيعات النقدية ولا يُحذف.');
  }
}
