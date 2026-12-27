import { API_BASE_URL, getAuthToken, type ApiResult } from './client';

/** The program on the company's PC that reads the fingerprint devices. */
export interface FingerprintAgent {
  id: string;
  hostName: string | null;
  networks: string[];
  isConnected: boolean;
  lastHeartbeatAt: string | null;
  lastSyncAt: string | null;
}

export interface FingerprintDevice {
  id: string;
  name: string;
  ip: string;
  port: number;
  hasCommKey: boolean;
  serialNumber: string | null;
  model: string | null;
  logCount: number | null;
  lastOkAt: string | null;
  lastPunchAt: string | null;
  lastErrorCode: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  command: {
    kind: 'test' | 'pull';
    requestedAt: string;
    doneAt: string | null;
    ok: boolean | null;
    message: string | null;
  } | null;
}

export interface FingerprintSetupData {
  agent: FingerprintAgent | null;
  devices: FingerprintDevice[];
  /** Bytes; null when the setup file is not on the server. */
  installerSize: number | null;
}

export interface FingerprintDeviceInput {
  name: string;
  ip: string;
  port: number;
  /** Left out, the saved one stays; empty removes it. */
  commKey?: string;
}

export interface PunchAlert {
  reason: 'not_linked' | 'agent_offline' | 'device_error' | 'no_punches';
  since: string;
  deviceName: string | null;
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  try {
    const res = await fetch(`${API_BASE_URL}/api/zkteco${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const parsed = (await res.json().catch(() => ({}))) as ApiResult<T>;
    return res.ok && parsed.success
      ? parsed
      : { ...parsed, success: false, status: res.status, error: parsed.error || `تعذر إتمام الطلب (${res.status})` };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

const devicePath = (id: string): string => `/devices/${encodeURIComponent(id)}`;

export const fetchFingerprintSetup = () => request<FingerprintSetupData>('/setup');
export const fetchPunchAlert = () => request<PunchAlert | null>('/alert');
export const createPairingCode = () => request<{ code: string; expiresAt: string }>('/pairing-code', 'POST');
export const stopFingerprintAgent = () => request<void>('/agent/stop', 'POST');
export const deleteFingerprintDevice = (id: string) => request<void>(devicePath(id), 'DELETE');
export const saveFingerprintDevice = (id: string | null, input: FingerprintDeviceInput) =>
  id ? request<FingerprintDevice>(devicePath(id), 'PUT', input) : request<FingerprintDevice>('/devices', 'POST', input);
export const runDeviceCommand = (id: string, command: 'test' | 'pull') =>
  request<FingerprintDevice>(`${devicePath(id)}/command`, 'POST', { command });

/** Starts the browser download of the setup file through a short-lived link. */
export async function downloadAgentInstaller(): Promise<ApiResult<{ url: string }>> {
  const res = await request<{ url: string }>('/installer-link', 'POST');
  if (res.success && res.data) window.location.assign(`${API_BASE_URL}${res.data.url}`);
  return res;
}
