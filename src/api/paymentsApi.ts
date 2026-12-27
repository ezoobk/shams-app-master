import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { GeneralAccountKind, PartyType, PaymentDirection, PaymentMethod, VoucherPartyType } from '../config/payments';

export interface PaymentView {
  id: string;
  partyType: VoucherPartyType;
  direction: PaymentDirection;
  category: string | null;
  partyId: string | null;
  partyName: string;
  invoiceId: string | null;
  purchaseInvoiceId: string | null;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  date: string;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  /** Invoices a voucher was spread over (oldest first); empty for single-invoice or on-account vouchers. */
  allocations: Array<{ invoiceId: string | null; purchaseInvoiceId: string | null; amount: number }>;
}

export interface PaymentReceiptView {
  payment: PaymentView;
  partyPhone: string | null;
  document: {
    kind: 'invoice' | 'purchase_invoice';
    id: string;
    externalNumber: string | null;
    date: string;
    netTotal: number;
    paidBefore: number;
    remainingAfter: number;
  } | null;
  /** Invoices a spread voucher settled, each with its before/after amounts. */
  allocations?: Array<{
    kind: 'invoice' | 'purchase_invoice';
    id: string;
    externalNumber: string | null;
    date: string;
    netTotal: number;
    paidBefore: number;
    amount: number;
    remainingAfter: number;
  }>;
  /** Part of a spread voucher kept on the account as a credit. */
  unallocated?: number;
  accountBalance: number | null;
}

export interface CreatePaymentPayload {
  partyType: VoucherPartyType;
  direction?: PaymentDirection | null;
  category?: string | null;
  partyName?: string | null;
  partyId?: string | null;
  invoiceId?: string | null;
  purchaseInvoiceId?: string | null;
  amount: number;
  method: PaymentMethod;
  reference?: string | null;
  date?: string | null;
  notes?: string | null;
  /** Customer/supplier voucher with no invoice: spread over open invoices oldest first, excess kept as credit. */
  autoAllocate?: boolean;
}

export interface StatementLine {
  date: string;
  kind: 'invoice' | 'payment';
  ref: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface PartyStatement {
  partyType: PartyType;
  partyId: string;
  partyName: string;
  from: string | null;
  to: string | null;
  openingBalance: number;
  broughtForward: number;
  lines: StatementLine[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  /** The walk-in cash customer: shown one line per day. */
  isCash?: boolean;
}

export interface AgingBuckets {
  current: number;
  days31to60: number;
  days61to90: number;
  over90: number;
}

export interface PartyBalance {
  partyId: string;
  partyName: string;
  openingBalance: number;
  invoiced: number;
  paid: number;
  balance: number;
  aging: AgingBuckets;
  /** The walk-in cash customer; its balance should be zero. */
  isCash?: boolean;
}

export interface GeneralAccount {
  id: string;
  name: string;
  kind: GeneralAccountKind;
  phone: string | null;
  notes: string | null;
  openingBalance: number;
  totalOut: number;
  totalIn: number;
  /** opening + out − in: positive = debit (مدين), negative = credit (دائن). */
  balance: number;
  vouchersCount: number;
  lastVoucherDate: string | null;
  createdAt: string;
}

export interface GeneralAccountPayload {
  name: string;
  kind: GeneralAccountKind;
  phone?: string | null;
  notes?: string | null;
  openingBalance?: number | null;
}

async function paymentsRequest<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown
): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر تنفيذ العملية (${res.status})`,
      };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.' };
  }
}

function toQuery(params: Record<string, string | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export function listPayments(filters: {
  partyType?: VoucherPartyType;
  direction?: PaymentDirection;
  partyId?: string;
  invoiceId?: string;
  purchaseInvoiceId?: string;
  from?: string;
  to?: string;
}) {
  return paymentsRequest<PaymentView[]>(`/api/payments${toQuery(filters)}`);
}

export function getPaymentReceipt(id: string) {
  return paymentsRequest<PaymentReceiptView>(`/api/payments/${encodeURIComponent(id)}/receipt`);
}

export function createPayment(payload: CreatePaymentPayload) {
  return paymentsRequest<PaymentView>('/api/payments', 'POST', payload);
}

export function deletePayment(id: string) {
  return paymentsRequest<void>(`/api/payments/${encodeURIComponent(id)}`, 'DELETE');
}

export function getPartyStatement(partyType: PartyType, partyId: string, range: { from?: string; to?: string } = {}) {
  return paymentsRequest<PartyStatement>(
    `/api/statements/${partyType}/${encodeURIComponent(partyId)}${toQuery(range)}`
  );
}

export function listPartyBalances(partyType: PartyType, asOf?: string) {
  return paymentsRequest<PartyBalance[]>(`/api/balances/${partyType}${toQuery({ asOf })}`);
}

export function listGeneralAccounts() {
  return paymentsRequest<GeneralAccount[]>('/api/general-accounts');
}

export function createGeneralAccount(payload: GeneralAccountPayload) {
  return paymentsRequest<GeneralAccount>('/api/general-accounts', 'POST', payload);
}

export function updateGeneralAccount(id: string, payload: GeneralAccountPayload) {
  return paymentsRequest<GeneralAccount>(`/api/general-accounts/${encodeURIComponent(id)}`, 'PUT', payload);
}

export function deleteGeneralAccount(id: string) {
  return paymentsRequest<void>(`/api/general-accounts/${encodeURIComponent(id)}`, 'DELETE');
}

/** Tells open collection screens (useDatabaseCollection) to reload after a payment changes. */
export function notifyPaymentTablesChanged(partyType: VoucherPartyType): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('shams-payments-change'));
  if (partyType === 'other' || partyType === 'account') return;
  const table = partyType === 'customer' ? 'invoices' : 'purchase_invoices';
  window.dispatchEvent(new CustomEvent('shams-db-change', { detail: table }));
}
