import crypto from 'node:crypto';
import { getPool } from '../db/pool';
import { txQuery } from '../db/tenantContext';

/** The agent checks in every minute; a few missed check-ins are normal on a weak line. */
const HEARTBEAT_ONLINE_WINDOW_MS = 5 * 60 * 1000;

export const PAIRING_CODE_TTL_MINUTES = 15;
// No 0/O, 1/I/L: the code is read from one screen and typed on another.
const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PAIRING_CODE_LENGTH = 8;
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
  /** The PC the agent runs on, and the local networks it is connected to. */
  hostName: string | null;
  networks: string[];
  agentVersion: string | null;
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
  host_name: string | null;
  networks: unknown;
  agent_version: string | null;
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
  id, tenant_id, name, serial_number, device_ip, host_name, networks, agent_version, api_key_prefix, status,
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
    hostName: row.host_name,
    networks: Array.isArray(row.networks) ? row.networks.filter((n): n is string => typeof n === 'string') : [],
    agentVersion: row.agent_version,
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

/** The company's linked agent, or null when none is linked (or it was stopped). */
export async function getActiveAgentInTx(): Promise<AgentDeviceView | null> {
  const res = await txQuery<AgentDeviceDbRow>(
    `SELECT ${SAFE_AGENT_DEVICE_COLUMNS} FROM public.agent_devices WHERE status = 'active' LIMIT 1`
  );
  return res.rows[0] ? hydrateAgentDeviceRow(res.rows[0]) : null;
}

function normalizePairingCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** A new one-time code for the agent's setup page; it replaces any code still open. Only its hash is kept. */
export async function createPairingCodeInTx(
  tenantId: string,
  createdBy: string
): Promise<{ code: string; expiresAt: string }> {
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i += 1) code += PAIRING_ALPHABET[crypto.randomInt(PAIRING_ALPHABET.length)];
  const res = await txQuery<{ expires_at: string | Date }>(
    `INSERT INTO public.agent_pairing_codes (tenant_id, code_hash, expires_at, created_by)
     VALUES ($1, $2, NOW() + make_interval(mins => $3), $4)
     ON CONFLICT (tenant_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
           created_by = EXCLUDED.created_by, created_at = NOW()
     RETURNING expires_at`,
    [tenantId, hashAgentApiKey(code), PAIRING_CODE_TTL_MINUTES, createdBy]
  );
  return {
    code: `${code.slice(0, 4)}-${code.slice(4)}`,
    expiresAt: toIsoOrNull(res.rows[0].expires_at) ?? '',
  };
}

export interface ClaimedAgent {
  agentId: string;
  tenantId: string;
  tenantName: string;
  apiKey: string;
}

/** Exchanges a pairing code for the agent's key. The company's previous agent stops at the same moment. */
export async function claimPairingCode(input: {
  code: string;
  hostName: string;
  networks: string[];
  agentVersion: string;
}): Promise<ClaimedAgent> {
  const code = normalizePairingCode(input.code);
  const { rawKey, prefix, hash } = generateRawAgentKey();
  const res =
    code.length === PAIRING_CODE_LENGTH
      ? await getPool().query<{ agent_id: string; tenant_id: string; tenant_name: string }>(
          'SELECT * FROM public.public_claim_agent_pairing_code($1, $2, $3, $4, $5::jsonb, $6)',
          [hashAgentApiKey(code), hash, prefix, input.hostName, JSON.stringify(input.networks), input.agentVersion]
        )
      : null;
  const row = res?.rows[0];
  if (!row) {
    throw new AgentDeviceError(
      400,
      'PAIRING_CODE_INVALID',
      'رمز الربط غير صحيح أو انتهت صلاحيته. أنشئ رمزاً جديداً من إعدادات البصمة.'
    );
  }
  return { agentId: row.agent_id, tenantId: row.tenant_id, tenantName: row.tenant_name, apiKey: rawKey };
}

/** Ends the agent's access. Punches already received stay. */
export async function stopActiveAgentInTx(): Promise<void> {
  const res = await txQuery(
    "UPDATE public.agent_devices SET status = 'revoked', updated_at = NOW() WHERE status = 'active'"
  );
  if ((res.rowCount ?? 0) === 0) {
    throw new AgentDeviceError(404, 'AGENT_NOT_LINKED', 'لا يوجد وسيط مربوط بهذه الشركة.');
  }
}

export async function getTenantAgentStatsSummaryInTx(): Promise<AgentStatsSummary> {
  const res = await txQuery<{ status: string; last_heartbeat_at: string | Date | null }>(
    "SELECT status, last_heartbeat_at FROM public.agent_devices WHERE status = 'active'"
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
