import crypto from 'node:crypto';
import { getPool } from '../db/pool';
import { isValidUuid, txQuery } from '../db/tenantContext';

const HEARTBEAT_ONLINE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEV_FALLBACK_AGENT_PEPPER = 'shams-dev-agent-key-pepper-change-in-production-2026';
let warnedFallbackAgentPepper = false;

export class AgentDeviceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AgentDeviceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AgentDeviceLookupMatch {
  deviceId: string;
  tenantId: string;
  tenantStatus: string;
  deviceName: string;
  status: string;
}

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

export interface AgentStatsSummary {
  totalAgentsCount: number;
  connectedAgentsCount: number;
  lastHeartbeatAt: string | null;
}

interface AgentDeviceDbRow {
  id: string;
  tenant_id: string;
  name: string;
  serial_number: string | null;
  device_ip: string | null;
  api_key_prefix: string;
  status: string;
  last_heartbeat_at: string | Date | null;
  last_sync_at: string | Date | null;
  last_sync_count: number;
  created_by: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

// Explicitly exclude `api_key_hash` from every SELECT / RETURNING projection
const SAFE_AGENT_DEVICE_COLUMNS = `
  id, tenant_id, name, serial_number, device_ip, api_key_prefix, status,
  last_heartbeat_at, last_sync_at, last_sync_count, created_by, created_at, updated_at
`;

function getAgentKeyPepper(): string {
  const configured = process.env.AGENT_KEY_PEPPER?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new AgentDeviceError(
      500,
      'AGENT_KEY_PEPPER_MISSING',
      '[FATAL] متغير البيئة AGENT_KEY_PEPPER مفقود في بيئة الإنتاج.'
    );
  }
  if (!warnedFallbackAgentPepper) {
    warnedFallbackAgentPepper = true;
    console.warn('[AgentAuth] AGENT_KEY_PEPPER not set; using local development fallback pepper.');
  }
  return DEV_FALLBACK_AGENT_PEPPER;
}

export function hashAgentApiKey(rawKey: string): string {
  const clean = rawKey.trim();
  const pepper = getAgentKeyPepper();
  return crypto.createHash('sha256').update(`${pepper}:${clean}`, 'utf8').digest('hex');
}

function generateRawAgentKey(): { rawKey: string; prefix: string; hash: string } {
  const rawKey = `shms_ag_${crypto.randomBytes(24).toString('hex')}`;
  const prefix = `${rawKey.slice(0, 14)}...`;
  const hash = hashAgentApiKey(rawKey);
  return { rawKey, prefix, hash };
}

function toIsoOrNull(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val.toISOString();
  return String(val);
}

function isHeartbeatRecent(lastHeartbeatAt: string | null, status: string): boolean {
  if (status !== 'active' || !lastHeartbeatAt) return false;
  const ts = new Date(lastHeartbeatAt).getTime();
  return Number.isFinite(ts) && Date.now() - ts <= HEARTBEAT_ONLINE_WINDOW_MS;
}

function hydrateAgentDeviceRow(row: AgentDeviceDbRow): AgentDeviceView {
  const lastHeartbeatAt = toIsoOrNull(row.last_heartbeat_at);
  const status = row.status === 'revoked' ? 'revoked' : 'active';
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    serialNumber: row.serial_number,
    deviceIp: row.device_ip,
    apiKeyPrefix: row.api_key_prefix,
    status,
    isConnected: isHeartbeatRecent(lastHeartbeatAt, status),
    lastHeartbeatAt,
    lastSyncAt: toIsoOrNull(row.last_sync_at),
    lastSyncCount: Number(row.last_sync_count) || 0,
    createdBy: row.created_by,
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIsoOrNull(row.updated_at) ?? new Date().toISOString(),
  };
}

/**
 * Authenticates an incoming `X-Agent-Key` via the hardened SECURITY DEFINER DB function
 * (`auth_lookup_agent_device_by_key_hash`) strictly matching `status = 'active'` devices.
 */
export async function lookupActiveAgentDeviceByKey(
  rawKey: string
): Promise<AgentDeviceLookupMatch | null> {
  const clean = rawKey.trim();
  if (!clean) return null;

  const keyHash = hashAgentApiKey(clean);
  const res = await getPool().query<{
    device_id: string;
    tenant_id: string;
    tenant_status: string;
    device_name: string;
    status: string;
  }>('SELECT * FROM public.auth_lookup_agent_device_by_key_hash($1)', [keyHash]);

  const row = res.rows[0];
  if (!row) return null;
  return {
    deviceId: row.device_id,
    tenantId: row.tenant_id,
    tenantStatus: row.tenant_status,
    deviceName: row.device_name,
    status: row.status,
  };
}

export async function listAgentDevicesInTx(): Promise<AgentDeviceView[]> {
  const res = await txQuery<AgentDeviceDbRow>(
    `SELECT ${SAFE_AGENT_DEVICE_COLUMNS}
     FROM public.agent_devices
     ORDER BY created_at DESC`
  );
  return res.rows.map(hydrateAgentDeviceRow);
}

export async function createAgentDeviceInTx(input: {
  tenantId: string;
  name: string;
  serialNumber?: string;
  deviceIp?: string;
  createdBy: string;
}): Promise<{ device: AgentDeviceView; apiKey: string }> {
  const { rawKey, prefix, hash } = generateRawAgentKey();
  const inserted = await txQuery<AgentDeviceDbRow>(
    `INSERT INTO public.agent_devices (
       tenant_id, name, serial_number, device_ip, api_key_hash, api_key_prefix, status, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)
     RETURNING ${SAFE_AGENT_DEVICE_COLUMNS}`,
    [
      input.tenantId,
      input.name.trim(),
      input.serialNumber?.trim() || null,
      input.deviceIp?.trim() || null,
      hash,
      prefix,
      input.createdBy,
    ]
  );
  return {
    device: hydrateAgentDeviceRow(inserted.rows[0]),
    apiKey: rawKey,
  };
}

export async function rotateAgentDeviceKeyInTx(
  deviceId: string
): Promise<{ device: AgentDeviceView; apiKey: string }> {
  if (!isValidUuid(deviceId)) {
    throw new AgentDeviceError(400, 'INVALID_DEVICE_ID', 'معرّف جهاز البصمة غير صالح.');
  }
  const { rawKey, prefix, hash } = generateRawAgentKey();
  const updated = await txQuery<AgentDeviceDbRow>(
    `UPDATE public.agent_devices
     SET api_key_hash = $2,
         api_key_prefix = $3,
         status = 'active',
         updated_at = NOW()
     WHERE id = $1
     RETURNING ${SAFE_AGENT_DEVICE_COLUMNS}`,
    [deviceId, hash, prefix]
  );
  const row = updated.rows[0];
  if (!row) {
    throw new AgentDeviceError(404, 'AGENT_DEVICE_NOT_FOUND', 'تعذر العثور على جهاز البصمة المطلوب.');
  }
  return {
    device: hydrateAgentDeviceRow(row),
    apiKey: rawKey,
  };
}

export async function deleteOrRevokeAgentDeviceInTx(
  deviceId: string,
  mode: 'delete' | 'revoke' = 'delete'
): Promise<{ mode: 'delete' | 'revoke'; device?: AgentDeviceView }> {
  if (!isValidUuid(deviceId)) {
    throw new AgentDeviceError(400, 'INVALID_DEVICE_ID', 'معرّف جهاز البصمة غير صالح.');
  }

  if (mode === 'revoke') {
    const res = await txQuery<AgentDeviceDbRow>(
      `UPDATE public.agent_devices
       SET status = 'revoked', updated_at = NOW()
       WHERE id = $1
       RETURNING ${SAFE_AGENT_DEVICE_COLUMNS}`,
      [deviceId]
    );
    const row = res.rows[0];
    if (!row) {
      throw new AgentDeviceError(404, 'AGENT_DEVICE_NOT_FOUND', 'تعذر العثور على جهاز البصمة المطلوب.');
    }
    return { mode: 'revoke', device: hydrateAgentDeviceRow(row) };
  }

  const deleted = await txQuery<{ id: string }>(
    'DELETE FROM public.agent_devices WHERE id = $1 RETURNING id',
    [deviceId]
  );
  if (deleted.rowCount === 0) {
    throw new AgentDeviceError(404, 'AGENT_DEVICE_NOT_FOUND', 'تعذر العثور على جهاز البصمة المطلوب.');
  }
  return { mode: 'delete' };
}

export async function getTenantAgentStatsSummaryInTx(): Promise<AgentStatsSummary> {
  const res = await txQuery<{ status: string; last_heartbeat_at: string | Date | null }>(
    'SELECT status, last_heartbeat_at FROM public.agent_devices'
  );
  let connectedAgentsCount = 0;
  let latestMs = 0;
  let lastHeartbeatAt: string | null = null;

  for (const row of res.rows) {
    const hbIso = toIsoOrNull(row.last_heartbeat_at);
    if (isHeartbeatRecent(hbIso, row.status)) {
      connectedAgentsCount += 1;
    }
    if (hbIso) {
      const ms = new Date(hbIso).getTime();
      if (Number.isFinite(ms) && ms > latestMs) {
        latestMs = ms;
        lastHeartbeatAt = hbIso;
      }
    }
  }

  return {
    totalAgentsCount: res.rowCount ?? res.rows.length,
    connectedAgentsCount,
    lastHeartbeatAt,
  };
}
