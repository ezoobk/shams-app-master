import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type {
  AdminPurchaseRequestView,
  PublicOfferInput,
  PublicPurchaseRequest,
  PurchaseOfferView,
  PurchaseRequestInput,
  PurchaseRequestView,
} from '../config/purchaseRequests';

async function request<T>(path: string, method = 'GET', body?: unknown, auth = true): Promise<ApiResult<T>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = auth ? getAuthToken() : null;
  if (token) headers.set('Authorization', `Bearer ${token}`);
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

const base = '/api/purchase-requests';
const enc = encodeURIComponent;

export const fetchOwnPurchaseRequests = () => request<PurchaseRequestView[]>(base);
export const fetchNewOffersCount = () => request<{ count: number }>(`${base}/new-offers-count`);
export const createPurchaseRequest = (input: PurchaseRequestInput) => request<PurchaseRequestView>(base, 'POST', input);
export const updatePurchaseRequest = (id: string, input: PurchaseRequestInput, publish?: boolean) =>
  request<PurchaseRequestView>(`${base}/${enc(id)}`, 'PUT', { ...input, publish });
export const deletePurchaseRequest = (id: string) => request<void>(`${base}/${enc(id)}`, 'DELETE');
export const fetchRequestOffers = (id: string) => request<PurchaseOfferView[]>(`${base}/${enc(id)}/offers`);
export const decideOffer = (id: string, offerId: string, decision: 'accepted' | 'rejected') =>
  request<PurchaseRequestView>(`${base}/${enc(id)}/offers/${enc(offerId)}/decision`, 'POST', { decision });

export const fetchPublicPurchaseRequests = () =>
  request<PublicPurchaseRequest[]>('/api/public/purchase-requests', 'GET', undefined, false);
export const submitPublicOffer = (id: string, input: PublicOfferInput) =>
  request<void>(`/api/public/purchase-requests/${enc(id)}/offers`, 'POST', input, false);

export const fetchAdminPurchaseRequests = (q: { search?: string; tenantId?: string }) => {
  const params = new URLSearchParams();
  if (q.search?.trim()) params.set('search', q.search.trim());
  if (q.tenantId) params.set('tenantId', q.tenantId);
  const qs = params.toString();
  return request<AdminPurchaseRequestView[]>(`/api/admin/purchase-requests${qs ? `?${qs}` : ''}`);
};
export const setAdminPurchaseRequestFrozen = (id: string, frozen: boolean, reason: string) =>
  request<void>(`/api/admin/purchase-requests/${enc(id)}/freeze`, 'POST', { frozen, reason });
export const deleteAdminPurchaseRequest = (id: string, reason: string) =>
  request<void>(`/api/admin/purchase-requests/${enc(id)}/delete`, 'POST', { reason });
