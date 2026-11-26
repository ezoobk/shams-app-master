import { getPoolStats } from '../db/pool';
import { txQuery } from '../db/tenantContext';
import { toIsoOrNull } from './billingService';
import { LocalStorageDriver } from './storage/localStorageDriver';
import { getStorageDriver } from './storage/storageService';

export interface AdminAgentDeviceView {
  id: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  name: string;
  serialNumber: string | null;
  deviceIp: string | null;
  apiKeyPrefix: string;
  status: 'active' | 'revoked';
  isConnected: boolean;
  lastHeartbeatAt: string | null;
  lastSyncAt: string | null;
  lastSyncCount: number;
  createdAt: string;
}

export interface PlatformSystemHealthView {
  checkedAt: string;
  dbLatencyMs: number;
  pool: { totalCount: number; idleCount: number; waitingCount: number };
  storageDriver: 'local' | 's3';
  uptimeSeconds: number;
  memoryMb: { rss: number; heapUsed: number; heapTotal: number };
  tenantsByStatus: Record<string, number>;
  totalTenants: number;
  pendingReceiptsCount: number;
  agentsSummary: { total: number; active: number; connected: number; offline: number; revoked: number };
}

/**
 * Lists all ZKTeco cloud agent devices across tenants strictly without `api_key_hash` or raw keys.
 */
export async function listAllAgentDevicesInTx(): Promise<AdminAgentDeviceView[]> {
  interface Row {
    id: string;
    tenant_id: string;
    tenant_slug: string;
    tenant_name: string;
    name: string;
    serial_number: string | null;
    device_ip: string | null;
    api_key_prefix: string;
    status: string;
    is_connected: boolean;
    last_heartbeat_at: string | Date | null;
    last_sync_at: string | Date | null;
    last_sync_count: number;
    created_at: string | Date;
  }

  const res = await txQuery<Row>(
    `SELECT d.id, d.tenant_id, t.slug AS tenant_slug, t.name AS tenant_name,
            d.name, d.serial_number, d.device_ip, d.api_key_prefix, d.status,
            (d.status = 'active' AND d.last_heartbeat_at IS NOT NULL AND d.last_heartbeat_at > NOW() - INTERVAL '10 minutes') AS is_connected,
            d.last_heartbeat_at, d.last_sync_at, d.last_sync_count, d.created_at
     FROM public.agent_devices d
     JOIN public.tenants t ON t.id = d.tenant_id
     ORDER BY d.last_heartbeat_at DESC NULLS LAST, d.created_at DESC
     LIMIT 300`
  );

  return res.rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    tenantSlug: r.tenant_slug,
    tenantName: r.tenant_name,
    name: r.name,
    serialNumber: r.serial_number,
    deviceIp: r.device_ip,
    apiKeyPrefix: r.api_key_prefix,
    status: r.status === 'revoked' ? 'revoked' : 'active',
    isConnected: Boolean(r.is_connected),
    lastHeartbeatAt: toIsoOrNull(r.last_heartbeat_at),
    lastSyncAt: toIsoOrNull(r.last_sync_at),
    lastSyncCount: Number(r.last_sync_count) || 0,
    createdAt: toIsoOrNull(r.created_at) ?? new Date().toISOString(),
  }));
}

/**
 * Computes non-secret platform runtime health (DB latency, pool stats, memory, storage driver,
 * tenant distribution, and agent counts) for `super_admin`.
 */
export async function getPlatformSystemHealthInTx(): Promise<PlatformSystemHealthView> {
  const startedNs = process.hrtime.bigint();
  await txQuery('SELECT 1');
  const dbLatencyMs = Math.round((Number(process.hrtime.bigint() - startedNs) / 1_000_000) * 100) / 100;

  const tenantCountsRes = await txQuery<{ status: string; cnt: number }>(
    'SELECT status, COUNT(*)::int AS cnt FROM public.tenants GROUP BY status'
  );
  const tenantsByStatus: Record<string, number> = { trial: 0, active: 0, past_due: 0, suspended: 0, cancelled: 0 };
  let totalTenants = 0;
  for (const row of tenantCountsRes.rows) {
    const cnt = Number(row.cnt) || 0;
    tenantsByStatus[row.status] = cnt;
    totalTenants += cnt;
  }

  const receiptsRes = await txQuery<{ cnt: number }>(
    "SELECT COUNT(*)::int AS cnt FROM public.payment_receipts WHERE status = 'pending_review'"
  );
  const agentsRes = await txQuery<{ total: number; active: number; connected: number; revoked: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'active')::int AS active,
            COUNT(*) FILTER (WHERE status = 'active' AND last_heartbeat_at IS NOT NULL AND last_heartbeat_at > NOW() - INTERVAL '10 minutes')::int AS connected,
            COUNT(*) FILTER (WHERE status = 'revoked')::int AS revoked
     FROM public.agent_devices`
  );
  const ag = agentsRes.rows[0];
  const active = Number(ag?.active) || 0;
  const connected = Number(ag?.connected) || 0;
  const mem = process.memoryUsage();
  const toMb = (b: number): number => Math.round((b / (1024 * 1024)) * 10) / 10;

  return {
    checkedAt: new Date().toISOString(),
    dbLatencyMs,
    pool: getPoolStats(),
    storageDriver: getStorageDriver() instanceof LocalStorageDriver ? 'local' : 's3',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryMb: { rss: toMb(mem.rss), heapUsed: toMb(mem.heapUsed), heapTotal: toMb(mem.heapTotal) },
    tenantsByStatus,
    totalTenants,
    pendingReceiptsCount: Number(receiptsRes.rows[0]?.cnt) || 0,
    agentsSummary: {
      total: Number(ag?.total) || 0,
      active,
      connected,
      offline: Math.max(0, active - connected),
      revoked: Number(ag?.revoked) || 0,
    },
  };
}
