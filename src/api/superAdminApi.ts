import type { IndustryKey } from '../config/industryProfiles';
import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { BillingCycle, PlanCatalogItem, PaymentReceiptView, SubscriptionInvoiceView } from './subscriptionApi';
import type { PlanLimits, PlanUsage } from '../config/planEditing';
import type { PlatformBillingSettings } from '../config/platformBilling';
import type { FeatureKey } from '../config/featureMap';

export type TenantStatusType = 'trial' | 'active' | 'past_due' | 'suspended' | 'cancelled';

export interface AdminTenantSummary {
  id: string;
  name: string;
  slug: string;
  planCode: string;
  planNameAr: string;
  status: TenantStatusType;
  billingCycle: string;
  maxUsers: number | null;
  activeUsersCount: number;
  agentsCount: number;
  connectedAgentsCount: number;
  pendingReceiptsCount: number;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** Plan features before per-tenant overrides. */
  planFeatures: string[];
  /** Phone given at registration; null for companies registered before it was required. */
  contactPhone: string | null;
  /** Activity on the company record; null for companies older than activities. */
  industry: string | null;
  featureOverrides: { add: FeatureKey[]; remove: FeatureKey[] };
  /** Effective entitlements (plan + overrides). */
  features: string[];
  customPrices?: Partial<Record<BillingCycle, number>>;
  customPriceNote?: string;
  setupFeePaid?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReceiptView extends PaymentReceiptView {
  tenantSlug?: string;
  tenantName?: string;
  subscriptionInvoiceId?: string | null;
}

export interface ApprovedAdminReceiptResult extends AdminReceiptView {
  invoice: SubscriptionInvoiceView;
}

export interface IssuedVoucherResult {
  id: string;
  code: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycle;
  durationDays: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface VoucherRecordView {
  id: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycle;
  durationDays: number;
  isRedeemed: boolean;
  redeemedByTenantId: string | null;
  redeemedTenantSlug: string | null;
  redeemedTenantName: string | null;
  redeemedByUserId: string | null;
  redeemedAt: string | null;
  expiresAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface AdminAgentDeviceView {
  id: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  name: string;
  serialNumber: string | null;
  deviceIp: string | null;
  apiKeyPrefix: string;
  status: 'active' | 'revoked';
  isConnected: boolean;
  lastHeartbeatAt: string | null;
  lastSyncAt: string | null;
  lastSyncCount: number;
  createdAt: string;
}

export interface PlatformSystemHealthView {
  checkedAt: string;
  dbLatencyMs: number;
  pool: { totalCount: number; idleCount: number; waitingCount: number };
  storageDriver: 'local' | 's3';
  uptimeSeconds: number;
  memoryMb: { rss: number; heapUsed: number; heapTotal: number };
  tenantsByStatus: Record<string, number>;
  totalTenants: number;
  pendingReceiptsCount: number;
  agentsSummary: { total: number; active: number; connected: number; offline: number; revoked: number };
}

export interface SuperAdminAuditLogView {
  id: string;
  actorUserId: string;
  actorUsername: string;
  actionType: string;
  targetTenantId: string | null;
  targetTenantSlug: string | null;
  targetTenantName: string | null;
  targetEntityId: string | null;
  reason: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

async function adminRequest<T>(
  path: string,
  method: 'GET' | 'POST' = 'GET',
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
        error: json.error || `تعذر تنفيذ عملية الإدارة العليا (${res.status})`,
      };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'تعذر الاتصال بخادم المنصة.',
    };
  }
}

export function fetchAdminTenants(filters: { status?: string; search?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  return adminRequest<AdminTenantSummary[]>(`/api/admin/tenants${qs}`);
}

export function updateAdminTenantStatus(
  tenantId: string,
  payload: { status: TenantStatusType; reason?: string }
) {
  return adminRequest<AdminTenantSummary>(`/api/admin/tenants/${encodeURIComponent(tenantId)}/status`, 'POST', payload);
}

export function updateAdminTenantPlan(
  tenantId: string,
  payload: { planCode: string; billingCycle: BillingCycle; durationDays?: number | null; reason?: string }
) {
  return adminRequest<AdminTenantSummary>(`/api/admin/tenants/${encodeURIComponent(tenantId)}/plan`, 'POST', payload);
}

export function fetchPlatformBillingSettings() {
  return adminRequest<PlatformBillingSettings>('/api/admin/billing-settings');
}

export function savePlatformBillingSettings(input: PlatformBillingSettings) {
  return adminRequest<PlatformBillingSettings>('/api/admin/billing-settings', 'POST', input);
}

export interface TenantFeaturesPayload {
  add: FeatureKey[];
  remove: FeatureKey[];
  /** Left out: unchanged. */
  industry?: IndustryKey;
  reason?: string;
}

export function updateAdminTenantFeatures(
  tenantId: string,
  payload: TenantFeaturesPayload
) {
  return adminRequest<AdminTenantSummary>(`/api/admin/tenants/${encodeURIComponent(tenantId)}/features`, 'POST', payload);
}

export function fetchAdminReceipts(status = 'all') {
  return adminRequest<AdminReceiptView[]>(`/api/admin/billing/receipts?status=${encodeURIComponent(status)}`);
}

export function approveAdminReceipt(receiptId: string) {
  return adminRequest<ApprovedAdminReceiptResult>(`/api/admin/billing/receipts/${encodeURIComponent(receiptId)}/approve`, 'POST', {});
}

export function rejectAdminReceipt(receiptId: string, rejectionReason: string) {
  return adminRequest<AdminReceiptView>(`/api/admin/billing/receipts/${encodeURIComponent(receiptId)}/reject`, 'POST', { rejectionReason });
}

export function fetchAdminVouchers(limit = 100) {
  return adminRequest<VoucherRecordView[]>(`/api/admin/vouchers?limit=${limit}`);
}

export function generateAdminVouchers(payload: {
  planCode: string;
  billingCycle: BillingCycle;
  durationDays?: number;
  count: number;
  expiresAt?: string | null;
}) {
  return adminRequest<IssuedVoucherResult[]>('/api/admin/vouchers', 'POST', payload);
}

export interface AdminPlanView extends PlanCatalogItem {
  updatedAt: string;
  usage: PlanUsage;
}

export interface AdminPlanBody extends PlanLimits {
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceSemiannual: number;
  priceYearly: number;
  descriptionAr: string;
  badgeAr: string;
  isPublic: boolean;
  billingCycles: BillingCycle[];
  setupFee: number;
  setupFeeWaivedCycles: BillingCycle[];
  sortOrder: number;
  reason?: string;
}

export interface AdminPlanUpdate extends AdminPlanBody {
  /** Version the editor was opened on; the server refuses the save when the plan changed since. */
  updatedAt: string;
  /** Modules taken out of the plan stay for its current subscribers as a per-company addition. */
  keepFeaturesForSubscribers: boolean;
  /** Current subscribers keep today's price of each changed cycle as their own price. */
  keepPricesForSubscribers: boolean;
}

export interface AdminPlanCreate extends AdminPlanBody {
  code: string;
}

export function createAdminPlan(payload: AdminPlanCreate) {
  return adminRequest<AdminPlanView>('/api/admin/plans', 'POST', payload);
}

export function setAdminPlanArchived(code: string, archived: boolean, reason?: string) {
  return adminRequest<AdminPlanView>(`/api/admin/plans/${encodeURIComponent(code)}/archive`, 'POST', { archived, reason });
}

export interface TenantPricingView {
  tenantId: string;
  planCode: string;
  customPrices: Partial<Record<BillingCycle, number>>;
  customPriceNote: string;
  setupFeePaid: boolean;
}

export function setAdminTenantPricing(
  tenantId: string,
  payload: { customPrices: Partial<Record<BillingCycle, number>>; note: string; setupFeePaid?: boolean }
) {
  return adminRequest<TenantPricingView>(`/api/admin/tenants/${encodeURIComponent(tenantId)}/pricing`, 'POST', payload);
}

export interface DiscountCodeView {
  id: string;
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  value: number;
  planCodes: string[];
  billingCycles: BillingCycle[];
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export type DiscountCodeInput = Omit<DiscountCodeView, 'id' | 'usedCount' | 'createdAt'>;

export function fetchDiscountCodes() {
  return adminRequest<DiscountCodeView[]>('/api/admin/discount-codes');
}

export function saveDiscountCode(input: DiscountCodeInput, id?: string) {
  return adminRequest<DiscountCodeView>(
    id ? `/api/admin/discount-codes/${encodeURIComponent(id)}` : '/api/admin/discount-codes',
    'POST',
    input
  );
}

export function fetchAdminPlans() {
  return adminRequest<AdminPlanView[]>('/api/admin/plans');
}

export function updateAdminPlan(code: string, payload: AdminPlanUpdate) {
  return adminRequest<AdminPlanView>(`/api/admin/plans/${encodeURIComponent(code)}`, 'POST', payload);
}

export interface AdminPasswordResetView {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  username: string;
  displayName: string;
  isOwner: boolean;
  /** Typed by whoever filed the request: unverified. */
  contact: string;
  registeredPhones: string;
  registeredEmail: string;
  status: 'pending' | 'issued' | 'completed' | 'dismissed';
  linkExpiresAt: string | null;
  handledBy: string | null;
  createdAt: string;
}

export function fetchAdminPasswordResets() {
  return adminRequest<AdminPasswordResetView[]>('/api/admin/password-resets');
}

export function issueAdminPasswordReset(requestId: string) {
  return adminRequest<{ token: string; expiresAt: string }>(
    `/api/admin/password-resets/${encodeURIComponent(requestId)}/issue`,
    'POST',
    {}
  );
}

export function dismissAdminPasswordReset(requestId: string) {
  return adminRequest<void>(`/api/admin/password-resets/${encodeURIComponent(requestId)}/dismiss`, 'POST', {});
}

export function fetchAdminAgents() {
  return adminRequest<AdminAgentDeviceView[]>('/api/admin/agents');
}

export function fetchAdminSystemHealth() {
  return adminRequest<PlatformSystemHealthView>('/api/admin/system-health');
}

export function fetchAdminAuditLogs(actionType = 'all', limit = 100) {
  return adminRequest<SuperAdminAuditLogView[]>(
    `/api/admin/audit-logs?actionType=${encodeURIComponent(actionType)}&limit=${limit}`
  );
}

export interface AdminPlatformUserView {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  tenantStatus: TenantStatusType;
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'user';
  jobTitle: string;
  isActive: boolean;
  isOwner: boolean;
  twoFactorEnabled: boolean;
  pagesCount: number;
  createdAt: string;
}

/** Users of one company and/or matching a search (2+ letters); the server returns none for neither. */
export function fetchAdminPlatformUsers(query: { search?: string; tenantId?: string }) {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.tenantId) params.set('tenantId', query.tenantId);
  const qs = params.toString();
  return adminRequest<AdminPlatformUserView[]>(`/api/admin/users${qs ? `?${qs}` : ''}`);
}

export function setAdminPlatformUserActive(
  tenantId: string,
  userId: string,
  payload: { active: boolean; reason?: string }
) {
  return adminRequest<AdminPlatformUserView>(
    `/api/admin/users/${encodeURIComponent(tenantId)}/${encodeURIComponent(userId)}/active`,
    'POST',
    payload
  );
}
