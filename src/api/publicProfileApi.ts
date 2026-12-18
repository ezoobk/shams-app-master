import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { PublicProfileInput, ShowcaseCompany } from '../config/publicProfile';

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAuthToken();
  if (token && path.startsWith('/api/tenant/')) headers.set('Authorization', `Bearer ${token}`);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || 'تعذر الاتصال بالخادم.' };
    }
    return json;
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.' };
  }
}

/** The company's own public profile; `data` is null when it was never saved. */
export const fetchOwnPublicProfile = () => request<PublicProfileInput | null>('/api/tenant/public-profile');

export const saveOwnPublicProfile = (profile: PublicProfileInput) =>
  request<PublicProfileInput>('/api/tenant/public-profile', 'PUT', profile);

/** Listed companies for the public «عملاؤنا» page (no sign-in). */
export const fetchShowcaseCompanies = () => request<ShowcaseCompany[]>('/api/public/showcase');

export const showcaseLogoUrl = (slug: string) =>
  `${API_BASE_URL}/api/public/showcase/${encodeURIComponent(slug)}/logo`;
