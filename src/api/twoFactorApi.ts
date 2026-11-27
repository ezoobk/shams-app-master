import { API_BASE_URL, getAuthToken, setAuthToken, type ApiResult } from './client';
import type { User } from '../types';

export interface TwoFactorStatusView {
  enabled: boolean;
  backupCodesRemaining: number;
  verifiedAt: string | null;
}

export interface TwoFactorSetupView {
  otpauthUrl: string;
  manualSecret: string;
}

export interface TwoFactorConfirmView {
  enabled: boolean;
  backupCodes: string[];
}

export interface TwoFactorVerifySessionResult {
  token: string;
  user: User;
  tenantSlug?: string | null;
}

async function twoFactorFetch<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر إكمال طلب المصادقة الثنائية (${res.status})`,
      };
    }
    return { success: true, status: res.status, data: json.data };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم لإتمام عملية المصادقة الثنائية.' };
  }
}

export function fetchTwoFactorStatus(): Promise<ApiResult<TwoFactorStatusView>> {
  return twoFactorFetch<TwoFactorStatusView>('/api/auth/2fa/status', { method: 'GET' });
}

export function setupTwoFactor(): Promise<ApiResult<TwoFactorSetupView>> {
  return twoFactorFetch<TwoFactorSetupView>('/api/auth/2fa/setup', { method: 'POST' });
}

export function confirmTwoFactor(totpCode: string): Promise<ApiResult<TwoFactorConfirmView>> {
  return twoFactorFetch<TwoFactorConfirmView>('/api/auth/2fa/confirm', {
    method: 'POST',
    body: JSON.stringify({ totpCode }),
  });
}

export function disableTwoFactor(
  password: string,
  code: string
): Promise<ApiResult<{ enabled: boolean }>> {
  return twoFactorFetch<{ enabled: boolean }>('/api/auth/2fa/disable', {
    method: 'POST',
    body: JSON.stringify({ password, code }),
  });
}

export async function verifyTwoFactorChallenge(
  challengeToken: string,
  code: string
): Promise<ApiResult<TwoFactorVerifySessionResult>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/2fa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, code }),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<TwoFactorVerifySessionResult>;
    const token = json.data?.token || json.token;
    const user = json.data?.user || json.user;
    if (!res.ok || !json.success || !token || !user) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || 'رمز التحقق بخطوتين غير صحيح أو منتهي الصلاحية.',
      };
    }
    setAuthToken(token);
    return {
      success: true,
      status: res.status,
      data: {
        token,
        user,
        tenantSlug: json.data?.tenantSlug ?? null,
      },
    };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم للتحقق من الرمز.' };
  }
}
