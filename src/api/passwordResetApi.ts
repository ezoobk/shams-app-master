import { API_BASE_URL, type ApiResult } from './client';

async function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || `فشل الطلب (${res.status})` };
    }
    return json;
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.' };
  }
}

/** Files a recovery request. Succeeds whether or not the account exists. */
export const requestPasswordReset = (username: string, contact: string) =>
  post<void>('/api/auth/password-reset/request', { username, contact });

/** Sets a new password with the single-use token from a recovery link. */
export const completePasswordReset = (token: string, password: string) =>
  post<{ username: string }>('/api/auth/password-reset/complete', { token, password });

/** The token travels in the URL fragment, which browsers never send to servers or proxies. */
export const buildPasswordResetUrl = (token: string): string =>
  `${window.location.origin}${window.location.pathname}#reset=${encodeURIComponent(token)}`;
