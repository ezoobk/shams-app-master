import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { ReturnMode, ReturnResult } from '../config/salesReturn';

/** Sales return of a final invoice (quick sales included), done by the server in one transaction. */
export async function returnInvoice(invoiceId: string, mode: ReturnMode | null): Promise<ApiResult<ReturnResult>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    const res = await fetch(`${API_BASE_URL}/api/invoices/${encodeURIComponent(invoiceId)}/return`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode }),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<ReturnResult>;
    if (!res.ok || !json.success) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذّر استرجاع الفاتورة (${res.status})`,
      };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم.' };
  }
}
