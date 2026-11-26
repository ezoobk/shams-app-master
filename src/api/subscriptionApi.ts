import { API_BASE_URL, getAuthToken, type ApiResult } from './client';

export interface PlanCatalogItem {
  code: string;
  nameAr: string;
  nameEn: string;
  priceMonthly: number;
  priceQuarterly: number;
  priceYearly: number;
  currency: string;
  maxUsers: number | null;
  features: string[];
  sortOrder: number;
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
  features: string[];
  isReadOnly: boolean;
  readOnlyReason: 'trial_expired' | 'past_due' | 'suspended' | 'cancelled' | null;
}

async function subscriptionFetch<T>(path: string): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { method: 'GET', headers });
    const parsed = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !parsed.success) {
      return {
        ...parsed,
        success: false,
        status: res.status,
        error: parsed.error || `فشل الطلب (${res.status})`,
      };
    }
    return parsed;
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.',
    };
  }
}

export async function fetchPlansCatalog(): Promise<ApiResult<PlanCatalogItem[]>> {
  return subscriptionFetch<PlanCatalogItem[]>('/api/plans');
}

export async function fetchSubscriptionStatus(): Promise<ApiResult<TenantSubscriptionStatus | null>> {
  return subscriptionFetch<TenantSubscriptionStatus | null>('/api/subscription/status');
}
