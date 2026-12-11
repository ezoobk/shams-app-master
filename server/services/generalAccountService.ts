import { txQuery } from '../db/tenantContext';
import { assertUniquePartyNamesInTx } from './partyNameGuard';
import { PaymentServiceError } from './paymentService';

export type GeneralAccountKind = 'expense' | 'revenue' | 'advance' | 'other';

export interface GeneralAccountView {
  id: string;
  name: string;
  kind: GeneralAccountKind;
  phone: string | null;
  notes: string | null;
  openingBalance: number;
  /** Sum of vouchers paid out from the treasury to this account. */
  totalOut: number;
  /** Sum of vouchers received into the treasury from this account. */
  totalIn: number;
  /** opening + out − in: positive = debit (مدين), negative = credit (دائن). */
  balance: number;
  vouchersCount: number;
  lastVoucherDate: string | null;
  createdAt: string;
}

export interface GeneralAccountInput {
  name: string;
  kind: GeneralAccountKind;
  phone?: string | null;
  notes?: string | null;
  openingBalance?: number | null;
}

interface AccountRow {
  id: string;
  name: string;
  kind: GeneralAccountKind;
  phone: string | null;
  notes: string | null;
  opening_balance: string;
  total_out: string;
  total_in: string;
  vouchers_count: string;
  last_voucher_date: string | Date | null;
  created_at: string | Date;
}

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

const toDate = (v: string | Date | null): string | null => {
  if (!v) return null;
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  }
  return String(v).slice(0, 10);
};

function mapAccount(r: AccountRow): GeneralAccountView {
  const opening = round3(Number(r.opening_balance) || 0);
  const totalOut = round3(Number(r.total_out) || 0);
  const totalIn = round3(Number(r.total_in) || 0);
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    phone: r.phone,
    notes: r.notes,
    openingBalance: opening,
    totalOut,
    totalIn,
    balance: round3(opening + totalOut - totalIn),
    vouchersCount: Number(r.vouchers_count) || 0,
    lastVoucherDate: toDate(r.last_voucher_date),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  };
}

const SELECT_ACCOUNTS = `
  SELECT a.id, a.name, a.kind, a.phone, a.notes, a.opening_balance::text, a.created_at,
         COALESCE(SUM(p.amount) FILTER (WHERE p.direction = 'out'), 0)::text AS total_out,
         COALESCE(SUM(p.amount) FILTER (WHERE p.direction = 'in'), 0)::text AS total_in,
         COUNT(p.id)::text AS vouchers_count,
         MAX(p.date) AS last_voucher_date
  FROM public.general_accounts a
  LEFT JOIN public.payments p
    ON p.tenant_id = a.tenant_id AND p.party_type = 'account' AND p.party_id = a.id`;

/** Every general account with its voucher totals and current balance. */
export async function listGeneralAccountsInTx(): Promise<GeneralAccountView[]> {
  const res = await txQuery<AccountRow>(`${SELECT_ACCOUNTS} GROUP BY a.tenant_id, a.id ORDER BY a.name`);
  return res.rows.map(mapAccount);
}

async function getAccountInTx(id: string): Promise<GeneralAccountView> {
  const res = await txQuery<AccountRow>(`${SELECT_ACCOUNTS} WHERE a.id = $1 GROUP BY a.tenant_id, a.id`, [id]);
  if (!res.rows[0]) throw new PaymentServiceError(404, 'PARTY_NOT_FOUND', 'لم يتم العثور على الحساب المحدد.');
  return mapAccount(res.rows[0]);
}

function normalizeInput(input: GeneralAccountInput) {
  const name = input.name.replace(/\s+/g, ' ').trim();
  if (!name) throw new PaymentServiceError(400, 'NAME_REQUIRED', 'يرجى إدخال اسم الحساب.');
  return {
    name,
    kind: input.kind,
    phone: input.phone?.trim() || null,
    notes: input.notes?.trim() || null,
    openingBalance: round3(Number(input.openingBalance) || 0),
  };
}

export async function createGeneralAccountInTx(
  tenantId: string,
  input: GeneralAccountInput,
  createdBy: string
): Promise<GeneralAccountView> {
  const data = normalizeInput(input);
  const counter = await txQuery<{ current_value: string }>(
    `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
     VALUES ($1, 'general_account', 1, NOW())
     ON CONFLICT (tenant_id, counter_key)
     DO UPDATE SET current_value = public.tenant_counters.current_value + 1, updated_at = NOW()
     RETURNING current_value::text`,
    [tenantId]
  );
  const id = `ACC-${String(Number(counter.rows[0]?.current_value) || 1).padStart(4, '0')}`;
  await assertUniquePartyNamesInTx('general_accounts', [{ id, name: data.name }]);
  await txQuery(
    `INSERT INTO public.general_accounts (tenant_id, id, name, kind, phone, notes, opening_balance, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [tenantId, id, data.name, data.kind, data.phone, data.notes, data.openingBalance, createdBy]
  );
  return getAccountInTx(id);
}

export async function updateGeneralAccountInTx(id: string, input: GeneralAccountInput): Promise<GeneralAccountView> {
  const data = normalizeInput(input);
  await assertUniquePartyNamesInTx('general_accounts', [{ id, name: data.name }]);
  const res = await txQuery(
    `UPDATE public.general_accounts
     SET name = $2, kind = $3, phone = $4, notes = $5, opening_balance = $6, updated_at = NOW()
     WHERE id = $1`,
    [id, data.name, data.kind, data.phone, data.notes, data.openingBalance]
  );
  if (!res.rowCount) throw new PaymentServiceError(404, 'PARTY_NOT_FOUND', 'لم يتم العثور على الحساب المحدد.');
  // Keep the name printed on this account's vouchers in step with the account.
  await txQuery(`UPDATE public.payments SET party_name = $2 WHERE party_type = 'account' AND party_id = $1`, [id, data.name]);
  return getAccountInTx(id);
}

/** An account with vouchers cannot be deleted: its history would disappear from the treasury. */
export async function deleteGeneralAccountInTx(id: string): Promise<void> {
  const used = await txQuery<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM public.payments WHERE party_type = 'account' AND party_id = $1`,
    [id]
  );
  if (Number(used.rows[0]?.n) > 0) {
    throw new PaymentServiceError(409, 'ACCOUNT_HAS_VOUCHERS', 'لا يمكن حذف حساب عليه سندات. احذف السندات أولاً.');
  }
  const res = await txQuery('DELETE FROM public.general_accounts WHERE id = $1', [id]);
  if (!res.rowCount) throw new PaymentServiceError(404, 'PARTY_NOT_FOUND', 'لم يتم العثور على الحساب المحدد.');
}
