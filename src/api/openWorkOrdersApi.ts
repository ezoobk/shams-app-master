import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { OpenOrderLine, OpenOrderTotals } from '../config/openWorkOrder';
import type { PaymentMethod } from '../config/payments';

export interface OpenWorkOrderPayment {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

export interface OpenWorkOrder {
  id: string;
  title: string;
  customerId: string;
  customerName: string;
  site: string;
  startDate: string | null;
  deliveryDate: string | null;
  notes: string;
  markupPercent: number;
  /** What the company means to spend on the job; null when none was set. */
  budget: number | null;
  /** Where its materials leave from; null is the main warehouse. */
  warehouseId: string | null;
  lines: OpenOrderLine[];
  status: 'open' | 'closed';
  invoiceId: string | null;
  closedAt: string | null;
  closedBy: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  totals: OpenOrderTotals;
  payments: OpenWorkOrderPayment[];
}

export interface OpenWorkOrderInput {
  title: string;
  customerId: string;
  site: string;
  startDate: string;
  deliveryDate: string;
  notes: string;
  markupPercent: number;
  /** What the company means to spend on the job; null when none was set. */
  budget: number | null;
  warehouseId: string | null;
  lines: OpenOrderLine[];
}

export interface OpenWorkOrderPaymentInput {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  date?: string;
  notes?: string;
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(`${API_BASE_URL}/api/open-work-orders${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || `تعذر تنفيذ الطلب (${res.status})` };
    }
    return { ...json, status: res.status };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.' };
  }
}

export const listOpenWorkOrders = () => request<OpenWorkOrder[]>('');
export const getOpenWorkOrder = (id: string) => request<OpenWorkOrder>(`/${encodeURIComponent(id)}`);
export const createOpenWorkOrder = (input: OpenWorkOrderInput) =>
  request<OpenWorkOrder>('', { method: 'POST', body: input });
export const updateOpenWorkOrder = (id: string, input: OpenWorkOrderInput) =>
  request<OpenWorkOrder>(`/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
export const deleteOpenWorkOrder = (id: string) => request<void>(`/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const addOpenWorkOrderPayment = (id: string, input: OpenWorkOrderPaymentInput) =>
  request<{ order: OpenWorkOrder }>(`/${encodeURIComponent(id)}/payments`, { method: 'POST', body: input });
export const closeOpenWorkOrder = (id: string) =>
  request<{ order: OpenWorkOrder; invoiceId: string }>(`/${encodeURIComponent(id)}/close`, { method: 'POST' });
