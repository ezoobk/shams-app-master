import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { IssueSummary, NumberingMode } from '../config/productionBatch';

export interface IssuedWorkOrders extends IssueSummary {
  orderIds: string[];
  batchOrderId: string | null;
}

/** Issues manufacturing orders; the server numbers them and saves all of them or none. */
export async function issueWorkOrders(body: {
  lines: Array<{ item: unknown; qty: number; mode: NumberingMode }>;
  customerName?: string;
  notes?: string;
  proformaId?: string;
}): Promise<ApiResult<IssuedWorkOrders>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  try {
    const res = await fetch(`${API_BASE_URL}/api/work-orders/issue`, { method: 'POST', headers, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as ApiResult<IssuedWorkOrders>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || `تعذّر إصدار أوامر التصنيع (${res.status})` };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم.' };
  }
}
