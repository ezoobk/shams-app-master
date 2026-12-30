import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { PurchaseReturnLine } from '../config/purchaseCosts';

/** Sends goods back to the supplier, done by the server in one transaction. `returned` is the total of each line. */
export async function returnPurchase(id: string, lines: PurchaseReturnLine[], reason: string): Promise<ApiResult<{ amount: number }>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    const res = await fetch(`${API_BASE_URL}/api/purchases/${encodeURIComponent(id)}/return`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ lines, reason }),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<{ amount: number }>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || `تعذّر إرجاع البضاعة (${res.status})` };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم.' };
  }
}
