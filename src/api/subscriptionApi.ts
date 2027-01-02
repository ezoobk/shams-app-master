import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import { formatNetworkError, getPayloadTimeoutMs, parseApiErrorMessage } from './networkResilience';
import { uploadStorageFile, type UploadedStorageFile } from './storageApi';

import type { BillingCycle } from '../config/billingCycles';
export type { BillingCycle };

export interface PlanCatalogItem {
  code: string;
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceSemiannual: number;
  priceYearly: number;
  currency: string;
  maxUsers: number | null;
  /** Resource quotas (`null` = unlimited). */
  maxDevices: number | null;
  maxEmployees: number | null;
  maxStorageMb: number | null;
  features: string[];
  sortOrder: number;
  descriptionAr: string;
  badgeAr: string;
  isPublic: boolean;
  /** False once archived: hidden from new purchases, current subscribers keep it. */
  isActive: boolean;
  billingCycles: BillingCycle[];
  setupFee: number;
  setupFeeWaivedCycles: BillingCycle[];
}

export interface TenantResourceUsage {
  activeDevicesCount: number;
  activeEmployeesCount: number;
  storageBytesUsed: number;
  storedFilesCount: number;
}

export interface TenantSubscriptionStatus {
  tenantId: string;
  planCode: string;
  planNameAr: string;
  planNameEn: string;
  status: string;
  billingCycle: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  maxUsers: number | null;
  activeUsersCount: number;
  remainingSeats: number | null;
  maxDevices?: number | null;
  maxEmployees?: number | null;
  maxStorageMb?: number | null;
  usage?: TenantResourceUsage;
  /** The company's own plan, also when archived or hidden (so it can renew). */
  currentPlan?: PlanCatalogItem | null;
  features: string[];
  /** Prices the platform set for this company, per cycle (empty = plan prices). */
  customPrices?: Partial<Record<BillingCycle, number>>;
  customPriceNote?: string;
  /** False while the plan's one-time setup fee is still owed. */
  setupFeePaid?: boolean;
  isReadOnly: boolean;
  readOnlyReason: 'trial_expired' | 'subscription_expired' | 'past_due' | 'suspended' | 'cancelled' | null;
  daysRemaining: number | null;
  expiryAlertLevel: 'none' | 'expiring_soon' | 'expired';
  expiryAlertMessage: string | null;
}

export interface SubscriptionInvoiceView {
  id: string;
  tenantId: string;
  subscriptionId: string | null;
  invoiceNumber: string;
  planCode: string;
  billingCycle: BillingCycle;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  status: 'pending' | 'paid' | 'void' | 'failed';
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  tenantNameSnapshot: string;
  tenantSlugSnapshot: string;
  planNameArSnapshot: string;
  planNameEnSnapshot: string;
  periodStart: string | null;
  periodEnd: string | null;
  paymentMethod: string;
  paymentReferenceSnapshot: string | null;
  notes: string | null;
}

export interface BankAccountInfo {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  branch: string;
  currency: string;
  notes?: string;
}

export interface PaymentProviderDescriptor {
  id: 'bank_transfer' | 'voucher' | 'tadawul' | 'sadad' | 'edfa3ly';
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  isOnlineGateway: boolean;
  isConfigured: boolean;
  statusLabelAr: string;
}

export interface PaymentMethodsCatalogResponse {
  providers: PaymentProviderDescriptor[];
  bankAccounts: BankAccountInfo[];
  /** Digits of the platform's WhatsApp for manual payment, or ''. */
  whatsapp: string;
}

export interface PaymentReceiptView {
  id: string;
  tenantId: string;
  planCode: string;
  billingCycle: BillingCycle;
  paymentMethod: string;
  bankName: string | null;
  bankReference: string | null;
  amount: number;
  listAmount?: number | null;
  setupFeeAmount?: number;
  discountAmount?: number;
  currency: string;
  receiptStorageKey: string | null;
  receiptUrl: string | null;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  periodDays: number;
  notes: string | null;
  createdAt: string;
}

export interface SubmitBankReceiptInput {
  planCode: string;
  billingCycle: BillingCycle;
  bankName: string;
  bankReference: string;
  amount: number;
  receiptStorageKey: string;
  notes?: string;
  discountCode?: string;
}

export interface CheckoutQuote {
  planCode: string;
  planNameAr: string;
  billingCycle: BillingCycle;
  currency: string;
  listAmount: number;
  planAmount: number;
  hasCustomPrice: boolean;
  setupFeeAmount: number;
  discountAmount: number;
  total: number;
  discountCode: string | null;
}

export interface VoucherRedeemResult {
  receiptId: string;
  invoiceId: string;
  invoiceNumber: string;
  planCode: string;
  billingCycle: BillingCycle;
  status: string;
  periodDays: number;
  currentPeriodEnd: string;
  maxUsers: number | null;
  invoice: SubscriptionInvoiceView | null;
}

async function subscriptionRequest<T>(
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown
): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const payloadBody = body !== undefined ? JSON.stringify(body) : undefined;
  const controller = new AbortController();
  const timeoutMs = getPayloadTimeoutMs(payloadBody, method);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: payloadBody,
      signal: controller.signal,
    });
    clearTimeout(timeout);
    const rawText = await res.text();
    let parsed: ApiResult<T> = { success: false };
    try {
      parsed = JSON.parse(rawText) as ApiResult<T>;
    } catch {
      // Handled via parseApiErrorMessage
    }
    if (!res.ok || !parsed.success) {
      return {
        ...parsed,
        success: false,
        status: res.status,
        error: parseApiErrorMessage(res.status, rawText || parsed),
      };
    }
    return parsed;
  } catch (err: unknown) {
    clearTimeout(timeout);
    return {
      success: false,
      error: formatNetworkError(err),
    };
  }
}

export async function fetchPlansCatalog(): Promise<ApiResult<PlanCatalogItem[]>> {
  return subscriptionRequest<PlanCatalogItem[]>('/api/plans');
}

export async function fetchSubscriptionStatus(): Promise<ApiResult<TenantSubscriptionStatus | null>> {
  return subscriptionRequest<TenantSubscriptionStatus | null>('/api/subscription/status');
}

export async function fetchPaymentMethodsCatalog(): Promise<ApiResult<PaymentMethodsCatalogResponse>> {
  return subscriptionRequest<PaymentMethodsCatalogResponse>('/api/subscription/payment-methods');
}

export async function fetchTenantReceipts(): Promise<ApiResult<PaymentReceiptView[]>> {
  return subscriptionRequest<PaymentReceiptView[]>('/api/subscription/receipts');
}

export async function uploadReceiptFile(file: File): Promise<ApiResult<UploadedStorageFile>> {
  return uploadStorageFile(file, 'receipts', { endpointUrl: '/api/subscription/receipts/upload' });
}

export async function submitBankTransferReceipt(
  input: SubmitBankReceiptInput
): Promise<ApiResult<PaymentReceiptView>> {
  return subscriptionRequest<PaymentReceiptView>('/api/subscription/receipts', 'POST', input);
}

export async function fetchCheckoutQuote(input: {
  planCode: string;
  billingCycle: BillingCycle;
  discountCode?: string;
}): Promise<ApiResult<CheckoutQuote>> {
  return subscriptionRequest<CheckoutQuote>('/api/subscription/quote', 'POST', input);
}

export async function redeemVoucherCode(code: string): Promise<ApiResult<VoucherRedeemResult>> {
  return subscriptionRequest<VoucherRedeemResult>('/api/subscription/vouchers/redeem', 'POST', { code });
}

export async function fetchSubscriptionInvoices(): Promise<ApiResult<SubscriptionInvoiceView[]>> {
  return subscriptionRequest<SubscriptionInvoiceView[]>('/api/subscription/invoices');
}

export async function fetchSubscriptionInvoiceById(
  id: string
): Promise<ApiResult<SubscriptionInvoiceView>> {
  return subscriptionRequest<SubscriptionInvoiceView>(`/api/subscription/invoices/${encodeURIComponent(id)}`);
}
