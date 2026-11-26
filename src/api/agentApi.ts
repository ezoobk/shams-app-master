import { API_BASE_URL, getAuthToken, type ApiResult } from './client';

export interface AgentDeviceView {
  id: string;
  tenantId: string;
  name: string;
  serialNumber: string | null;
  deviceIp: string | null;
  apiKeyPrefix: string;
  status: 'active' | 'revoked';
  isConnected: boolean;
  lastHeartbeatAt: string | null;
  lastSyncAt: string | null;
  lastSyncCount: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IssuedAgentDeviceResult {
  device: AgentDeviceView;
  apiKey: string;
}

export interface CreateAgentDeviceInput {
  name: string;
  serialNumber?: string;
  deviceIp?: string;
}

async function agentAdminRequest<T>(
  path: string,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  body?: unknown
): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const parsed = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !parsed.success) {
      return {
        ...parsed,
        success: false,
        status: res.status,
        error: parsed.error || `تعذر إتمام الطلب (${res.status})`,
      };
    }
    return parsed;
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.',
    };
  }
}

export async function fetchAgentDevices(): Promise<ApiResult<AgentDeviceView[]>> {
  return agentAdminRequest<AgentDeviceView[]>('/api/zkteco/agents');
}

export async function createAgentDevice(
  input: CreateAgentDeviceInput
): Promise<ApiResult<IssuedAgentDeviceResult>> {
  return agentAdminRequest<IssuedAgentDeviceResult>('/api/zkteco/agents', 'POST', input);
}

export async function rotateAgentDeviceKey(
  deviceId: string
): Promise<ApiResult<IssuedAgentDeviceResult>> {
  return agentAdminRequest<IssuedAgentDeviceResult>(
    `/api/zkteco/agents/${encodeURIComponent(deviceId)}/rotate-key`,
    'POST'
  );
}

export async function deleteAgentDevice(
  deviceId: string,
  mode: 'delete' | 'revoke' = 'delete'
): Promise<ApiResult<{ mode: string }>> {
  const query = mode === 'revoke' ? '?mode=revoke' : '';
  return agentAdminRequest<{ mode: string }>(
    `/api/zkteco/agents/${encodeURIComponent(deviceId)}${query}`,
    'DELETE'
  );
}
