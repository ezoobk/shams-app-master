/**
 * Shared payment vocabulary for the payments ledger (server + web client): methods, labels and the
 * paid / partial / unpaid status of a document derived from its net total and recorded payments.
 */

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'cheque', 'card', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS_AR: Record<PaymentMethod, string> = {
  cash: 'نقداً',
  bank_transfer: 'تحويل مصرفي',
  cheque: 'صك',
  card: 'بطاقة',
  other: 'أخرى',
};

/** Parties with a balance and statement: customers, suppliers and general accounts. */
export type PartyType = 'customer' | 'supplier' | 'account';
/** Voucher party: statement parties, or 'other' (a free-text payee or payer with no statement). */
export type VoucherPartyType = PartyType | 'other';

export type GeneralAccountKind = 'expense' | 'revenue' | 'advance' | 'other';

export const GENERAL_ACCOUNT_KIND_LABELS_AR: Record<GeneralAccountKind, string> = {
  expense: 'مصروفات',
  revenue: 'إيرادات أخرى',
  advance: 'سُلف وعُهد',
  other: 'أخرى',
};
export type PaymentDirection = 'in' | 'out';

export const DIRECTION_LABELS_AR: Record<PaymentDirection, string> = { in: 'سند قبض', out: 'سند صرف' };

export const VOUCHER_PARTY_LABELS_AR: Record<VoucherPartyType, string> = {
  customer: 'عميل',
  supplier: 'مورد',
  account: 'حساب عام',
  other: 'أخرى',
};

/** Suggested categories for general vouchers (users may type their own). */
export const EXPENSE_CATEGORIES_AR = [
  'إيجار',
  'رواتب وأجور',
  'كهرباء ومياه',
  'وقود ومواصلات',
  'صيانة وإصلاح',
  'اتصالات وإنترنت',
  'ضرائب ورسوم',
  'مستلزمات مكتبية',
  'ضيافة',
  'سلفة',
  'مصروفات أخرى',
];

export const INCOME_CATEGORIES_AR = ['إيرادات متنوعة', 'بيع خردة', 'استرداد مبلغ', 'رأس مال / تمويل', 'سداد سلفة', 'أخرى'];

/** Only final sales invoices create a receivable; proforma/production ones are not payable. */
export const RECEIVABLE_INVOICE_TYPE = 'نهائية';

export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export const PAYMENT_STATUS_LABELS_AR: Record<PaymentStatus, string> = {
  paid: 'مدفوعة',
  partial: 'مدفوعة جزئياً',
  unpaid: 'غير مدفوعة',
};

const EPSILON = 0.0005;

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 1000) / 1000;
}

/** Remaining balance of a document (never negative). */
export function remainingAmount(netTotal: number | undefined, paidAmount: number | undefined): number {
  return Math.max(0, roundMoney((Number(netTotal) || 0) - (Number(paidAmount) || 0)));
}

export interface OpenDocument {
  id: string;
  label: string;
  date?: string;
  remaining: number;
}

/**
 * How an amount is spread over open documents, oldest first (same rule as the server): each document
 * takes up to its remaining balance; what is left after the last one stays on the account as a credit.
 */
export function planOldestFirst(
  documents: readonly OpenDocument[],
  amount: number
): { shares: Array<OpenDocument & { share: number; settles: boolean }>; credit: number } {
  const ordered = [...documents].sort((a, b) => String(a.date ?? '').localeCompare(String(b.date ?? '')));
  const shares: Array<OpenDocument & { share: number; settles: boolean }> = [];
  let left = roundMoney(amount);
  for (const doc of ordered) {
    if (left <= EPSILON) break;
    const share = roundMoney(Math.min(doc.remaining, left));
    if (share <= EPSILON) continue;
    shares.push({ ...doc, share, settles: share >= doc.remaining - EPSILON });
    left = roundMoney(left - share);
  }
  return { shares, credit: Math.max(0, left) };
}

export function paymentStatusOf(netTotal: number | undefined, paidAmount: number | undefined): PaymentStatus {
  const paid = Number(paidAmount) || 0;
  if (paid <= EPSILON) return 'unpaid';
  return remainingAmount(netTotal, paid) <= EPSILON ? 'paid' : 'partial';
}

export interface AgingBuckets {
  current: number; // 0–30 days
  days31to60: number;
  days61to90: number;
  over90: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const OPENING_BALANCE_DATE = '0000-01-01';

/**
 * Allocates credits first-in-first-out against the opening balance and the oldest documents, then buckets
 * whatever is still open by document age as of `asOf` (YYYY-MM-DD). Opening balances count as over 90 days.
 */
export function computeAging(
  openingBalance: number,
  documents: Array<{ date: string; amount: number }>,
  totalCredits: number,
  asOf: string
): AgingBuckets {
  const items = [
    ...(openingBalance > 0 ? [{ date: OPENING_BALANCE_DATE, amount: openingBalance }] : []),
    ...documents.filter((d) => d.amount > 0).sort((a, b) => a.date.localeCompare(b.date)),
  ];
  let credits = totalCredits + (openingBalance < 0 ? -openingBalance : 0);
  const buckets: AgingBuckets = { current: 0, days31to60: 0, days61to90: 0, over90: 0 };
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  for (const item of items) {
    const applied = Math.min(credits, item.amount);
    credits = roundMoney(credits - applied);
    const open = roundMoney(item.amount - applied);
    if (open <= 0) continue;
    const age =
      item.date === OPENING_BALANCE_DATE
        ? Infinity
        : Math.floor((asOfMs - Date.parse(`${item.date}T00:00:00Z`)) / DAY_MS);
    if (age <= 30) buckets.current = roundMoney(buckets.current + open);
    else if (age <= 60) buckets.days31to60 = roundMoney(buckets.days31to60 + open);
    else if (age <= 90) buckets.days61to90 = roundMoney(buckets.days61to90 + open);
    else buckets.over90 = roundMoney(buckets.over90 + open);
  }
  return buckets;
}
