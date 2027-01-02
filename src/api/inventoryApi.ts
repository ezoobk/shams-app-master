import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type { InventoryReport, InventoryState, StockAssembly, StockMovement, StockTransfer } from '../config/inventory';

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
/** `ready`: for a batch, the ready pieces about to be saved; `onReady` is what they would take. */
export const fetchProductionStock = (serial: string, ready?: number) =>
  request<ProductionStock>(`/production/${encodeURIComponent(serial)}${ready === undefined ? '' : `?ready=${ready}`}`);
export const issueProduction = (
  serial: string,
  lines: Array<{ key: string; issued: number; later: boolean; materialId?: string | null }>,
  warehouseId?: string | null
) => request<void>(`/production/${encodeURIComponent(serial)}/issue`, { method: 'POST', body: { lines, warehouseId } });
export const createWarehouse = (name: string) => request<{ id: string }>('/warehouses', { method: 'POST', body: { name } });
export const updateWarehouse = (id: string, body: { name?: string; isDefault?: true; isActive?: boolean }) =>
  request<void>(`/warehouses/${encodeURIComponent(id)}`, { method: 'PATCH', body });

export interface StockQtyInput {
  materialId: string;
  qty: number;
}

export const fetchTransfers = () => request<StockTransfer[]>('/transfers');
export const saveTransfer = (body: { from: string; to: string; lines: StockQtyInput[]; note?: string | null }) =>
  request<{ id: string }>('/transfers', { method: 'POST', body });
export const fetchAssemblies = () => request<StockAssembly[]>('/assemblies');
export const saveAssembly = (body: { materialId: string; qty: number; parts: StockQtyInput[]; warehouseId?: string | null; note?: string | null }) =>
  request<{ id: string }>('/assemblies', { method: 'POST', body });
export const cancelAssembly = (id: string) => request<void>(`/assemblies/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {} });
