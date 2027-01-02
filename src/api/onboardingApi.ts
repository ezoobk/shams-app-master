import { API_BASE_URL, getAuthToken, setAuthToken, type ApiResult } from './client';
import type { AppSettings, User } from '../types';

export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{2,62}$/;
export const RESERVED_TENANT_SLUGS = new Set<string>([
  'admin',
  'superadmin',
  'api',
  'app',
  'auth',
  'login',
  'register',
  'billing',
  'storage',
  'system',
  'public',
  'health',
  'support',
  'www',
]);

export const TENANT_SLUG_STORAGE_KEY = 'shams_tenant_slug';

export interface TenantProfile {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  maxUsers: number;
  onboardingCompleted: boolean;
  onboardingCompletedAt?: string | null;
  settings?: Record<string, unknown>;
}

export interface SlugCheckResult {
  slug: string;
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken' | 'available';
}

export interface RegisterTenantPayload {
  companyName: string;
  companyNameEn?: string;
  slug?: string;
  adminDisplayName: string;
  adminJobTitle?: string;
  adminUsername: string;
  adminPassword: string;
  /** Libyan mobile, 09xxxxxxxx. */
  phone: string;
  invoicePrefix?: string;
  currency?: string;
  industry?: string;
}

export interface RegisterTenantResponse {
  token: string;
  user: User;
  tenant: TenantProfile;
}

export interface TenantOnboardingPayload {
  companyName?: string;
  companyNameEn?: string;
  address?: string;
  phones?: string;
  cr?: string;
  email?: string;
  website?: string;
  logoBase64?: string | null;
  stamp?: string | null;
  signature?: string | null;
  invoicePrefix?: string;
  currency?: string;
  markCompleted?: boolean;
}

export interface TenantOnboardingResponse {
  tenant: TenantProfile;
  settings: AppSettings;
  user?: User;
}

export function normalizeTenantSlug(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

export function resolveUrlTenantSlug(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const params = new URLSearchParams(window.location.search);
  const fromQuery = normalizeTenantSlug(params.get('tenant') || params.get('tenantSlug'));
  return fromQuery || undefined;
}

export function resolveInitialTenantSlug(): string {
  const fromUrl = resolveUrlTenantSlug();
  if (fromUrl) return fromUrl;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = normalizeTenantSlug(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY));
      if (saved) return saved;
    } catch {
      // Ignore storage access restrictions
    }
  }
  return 'shams';
}

export function saveTenantSlug(slug: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const clean = normalizeTenantSlug(slug) || 'shams';
  try {
    window.localStorage.setItem(TENANT_SLUG_STORAGE_KEY, clean);
  } catch {
    // Ignore storage errors
  }
}

export function clearTenantSlug(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(TENANT_SLUG_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function validateTenantSlugClient(rawSlug: string): {
  valid: boolean;
  normalized: string;
  reason?: 'invalid' | 'reserved';
  error?: string;
} {
  const normalized = normalizeTenantSlug(rawSlug);
  if (!SLUG_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'invalid',
      error: 'يجب أن يتكون معرّف الشركة من 3 إلى 32 حرفاً (أحرف إنجليزية صغيرة وأرقام وشرطة `-` فقط، ويبدأ بحرف أو رقم).',
    };
  }
  if (RESERVED_TENANT_SLUGS.has(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'reserved',
      error: `المعرّف "${normalized}" محجوز للنظام ولا يمكن استخدامه.`,
    };
  }
  return { valid: true, normalized };
}

async function onboardingFetch<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers || {});
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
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

export async function checkTenantSlugAvailability(slug: string): Promise<ApiResult<SlugCheckResult>> {
  const clean = normalizeTenantSlug(slug);
  return onboardingFetch<SlugCheckResult>(
    `/api/onboarding/check-slug?slug=${encodeURIComponent(clean)}`
  );
}

export async function apiRegisterTenant(
  payload: RegisterTenantPayload
): Promise<ApiResult<RegisterTenantResponse>> {
  const cleanSlug = normalizeTenantSlug(payload.slug);
  const res = await onboardingFetch<RegisterTenantResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      ...(cleanSlug ? { slug: cleanSlug } : {}),
    }),
  });

  if (res.success && res.data?.token && res.data.tenant) {
    saveTenantSlug(res.data.tenant.slug);
    setAuthToken(res.data.token);
  }
  return res;
}

export async function getTenantProfile(): Promise<ApiResult<TenantProfile>> {
  return onboardingFetch<TenantProfile>('/api/tenant/profile');
}

export async function saveTenantOnboarding(
  payload: TenantOnboardingPayload
): Promise<ApiResult<TenantOnboardingResponse>> {
  const res = await onboardingFetch<TenantOnboardingResponse>('/api/tenant/onboarding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (res.success && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'shams_appSettings' }));
    if (payload.stamp !== undefined || payload.signature !== undefined) {
      window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'users' }));
    }
  }
  return res;
}
