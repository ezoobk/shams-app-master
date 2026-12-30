import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { InventoryReport, InventoryState, StockMovement } from '../config/inventory';

export interface CountedLineInput {
  materialId: string;
  qty: number;
  unitCost?: number | null;
}

export interface StockAdjustment {
  id: string;
  kind: 'opening' | 'count' | 'adjust';
  date: string;
  warehouseId: string;
  reason: string;
  lines: Array<{ materialId: string; before: number; after: number; delta: number; unitCost?: number }>;
  createdBy: string | null;
  createdAt: string;
}

export interface ProductionStockLine {
  key: string;
  name: string;
  unit: string | null;
  sectionId: string;
  materialId: string | null;
  planned: number;
  issued: number;
  pending: number;
  /** What changing the product to «ready» would issue for this line. */
  onReady: number;
  settled: boolean;
  problem: 'unlinked' | 'untracked' | 'unit' | null;
  available: number | null;
  cost?: number;
}

export interface ProductionStock {
  enabled: boolean;
  ready?: boolean;
  lines: ProductionStockLine[];
  removed: Array<{ key: string; name: string; unit: string; issued: number }>;
}

export interface MovementFilter {
  materialId?: string;
  from?: string;
  to?: string;
  kind?: string;
  before?: string;
  limit?: number;
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(`${API_BASE_URL}/api/inventory${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return { success: false, status: res.status, code: json.code, error: json.error || `تعذر تنفيذ الطلب (${res.status})` };
    }
    return { ...json, status: res.status };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

const query = (filter: MovementFilter): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) if (value) params.set(key, String(value));
  return params.toString();
};

export const fetchInventoryState = () => request<InventoryState>('/state');
export const activateInventory = (body: { lines: CountedLineInput[]; trackNew: boolean }) =>
  request<void>('/activate', { method: 'POST', body });
export const updateInventorySettings = (body: { enabled?: false; trackNew?: boolean }) =>
  request<void>('/settings', { method: 'PATCH', body });
export const updateStockItem = (
  id: string,
  body: { tracked?: boolean; reorderLevel?: number | null; qty?: number; unitCost?: number | null }
) => request<void>(`/items/${encodeURIComponent(id)}`, { method: 'PATCH', body });
export const fetchMovements = (filter: MovementFilter) =>
  request<{ rows: StockMovement[]; more: boolean }>(`/movements?${query(filter)}`);
export const fetchAdjustments = () => request<StockAdjustment[]>('/adjustments');
export const saveAdjustment = (body: { mode: 'set' | 'add'; reason: string; warehouseId?: string; lines: CountedLineInput[] }) =>
  request<{ id: string; changed: number }>('/adjustments', { method: 'POST', body });
export const fetchInventoryReport = (from: string, to: string) => request<InventoryReport>(`/report?from=${from}&to=${to}`);
export const fetchProductionStock = (serial: string) => request<ProductionStock>(`/production/${encodeURIComponent(serial)}`);
export const issueProduction = (
  serial: string,
  lines: Array<{ key: string; issued: number; later: boolean; materialId?: string | null }>
) => request<void>(`/production/${encodeURIComponent(serial)}/issue`, { method: 'POST', body: { lines } });
