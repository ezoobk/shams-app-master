import crypto from 'node:crypto';
import { hoursWithoutDaysOff, PUNCH_SILENCE_ALERT_HOURS } from '../../src/utils/punchSilence';
import { getStoreObject } from '../db/repos/collectionRepo';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { AgentDeviceError, getActiveAgentInTx, type AgentDeviceView } from './agentDeviceService';
import { decryptNotificationSecret, encryptNotificationSecret } from './notifications/notificationCrypto';
import { assertDeviceQuotaInTx } from './resourceQuotaService';

export type DeviceCommand = 'test' | 'pull';

export interface FingerprintDeviceInput {
  name: string;
  ip: string;
  port: number;
  /** Digits; empty for a device without one. Left out of an edit, the saved one stays. */
  commKey?: string;
}

export interface FingerprintDeviceView {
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
    kind: DeviceCommand;
    requestedAt: string;
    doneAt: string | null;
    ok: boolean | null;
    message: string | null;
  } | null;
}

interface DeviceRow {
  id: string;
  name: string;
  ip: string;
  port: number;
  comm_key_enc: string | null;
  serial_number: string | null;
  model: string | null;
  log_count: number | null;
  last_ok_at: Date | null;
  last_punch_at: Date | null;
  last_error_code: string | null;
  last_error: string | null;
  last_error_at: Date | null;
  command_id: string | null;
  command: DeviceCommand | null;
  command_requested_at: Date | null;
  command_done_at: Date | null;
  command_ok: boolean | null;
  command_message: string | null;
  created_at: Date;
}

const iso = (value: Date | null): string | null => (value ? value.toISOString() : null);

function toView(row: DeviceRow): FingerprintDeviceView {
  return {
    id: row.id,
    name: row.name,
    ip: row.ip,
    port: row.port,
    hasCommKey: Boolean(row.comm_key_enc),
    serialNumber: row.serial_number,
    model: row.model,
    logCount: row.log_count,
    lastOkAt: iso(row.last_ok_at),
    lastPunchAt: iso(row.last_punch_at),
    lastErrorCode: row.last_error_code,
    lastError: row.last_error,
    lastErrorAt: iso(row.last_error_at),
    command:
      row.command && row.command_requested_at
        ? {
            kind: row.command,
            requestedAt: row.command_requested_at.toISOString(),
            doneAt: iso(row.command_done_at),
            ok: row.command_ok,
            message: row.command_message,
          }
        : null,
  };
}

/**
 * The agent only ever connects inside the company's own network, so a public address is refused here and
 * again in the agent. Loopback is for the simulated device used in development.
 */
export function isAllowedDeviceIp(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || parts.some((n) => n > 255)) return false;
  const [a, b] = parts;
  if (a === 127) return process.env.NODE_ENV !== 'production';
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function assertDeviceIp(ip: string): void {
  if (!isAllowedDeviceIp(ip)) {
    throw new AgentDeviceError(
      400,
      'DEVICE_IP_NOT_LOCAL',
      'اكتب عنوان الجهاز داخل شبكة الشركة، مثل 192.168.1.201. تجده في إعدادات الشبكة على شاشة الجهاز.'
    );
  }
}

function rethrowDuplicate(err: unknown): never {
  if ((err as { code?: string })?.code === '23505') {
    throw new AgentDeviceError(409, 'DEVICE_ALREADY_ADDED', 'يوجد جهاز بصمة بهذا العنوان والمنفذ.');
  }
  throw err;
}

const encryptCommKey = (commKey: string | undefined): string | null =>
  commKey?.trim() ? encryptNotificationSecret(commKey) : null;

export async function listDevicesInTx(): Promise<FingerprintDeviceView[]> {
  const res = await txQuery<DeviceRow>('SELECT * FROM public.fingerprint_devices ORDER BY created_at, id');
  return res.rows.map(toView);
}

export async function createDeviceInTx(
  tenantId: string,
  input: FingerprintDeviceInput,
  createdBy: string
): Promise<FingerprintDeviceView> {
  assertDeviceIp(input.ip);
  await assertDeviceQuotaInTx(tenantId);
  const res = await txQuery<DeviceRow>(
    `INSERT INTO public.fingerprint_devices (tenant_id, name, ip, port, comm_key_enc, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [tenantId, input.name, input.ip, input.port, encryptCommKey(input.commKey), createdBy]
  ).catch(rethrowDuplicate);
  return toView(res.rows[0]);
}

export async function updateDeviceInTx(id: string, input: FingerprintDeviceInput): Promise<FingerprintDeviceView> {
  assertDeviceIp(input.ip);
  const keepKey = input.commKey === undefined;
  // The last error belongs to the settings it was seen with.
  const res = isValidUuid(id)
    ? await txQuery<DeviceRow>(
        `UPDATE public.fingerprint_devices
         SET name = $2, ip = $3, port = $4,
             comm_key_enc = CASE WHEN $5 THEN comm_key_enc ELSE $6 END,
             last_error_code = NULL, last_error = NULL, last_error_at = NULL,
             command_id = NULL, command = NULL, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id, input.name, input.ip, input.port, keepKey, encryptCommKey(input.commKey)]
      ).catch(rethrowDuplicate)
    : null;
  if (!res?.rows[0]) throw deviceNotFound();
  return toView(res.rows[0]);
}

const deviceNotFound = (): AgentDeviceError =>
  new AgentDeviceError(404, 'DEVICE_NOT_FOUND', 'جهاز البصمة غير موجود.');

export async function deleteDeviceInTx(id: string): Promise<void> {
  const res = isValidUuid(id) ? await txQuery('DELETE FROM public.fingerprint_devices WHERE id = $1', [id]) : null;
  if (!res?.rowCount) throw deviceNotFound();
}

/** Asks the agent for a connection test or an immediate pull. It answers on its next check-in. */
export async function requestCommandInTx(id: string, command: DeviceCommand): Promise<FingerprintDeviceView> {
  const agent = await getActiveAgentInTx();
  if (!agent?.isConnected) {
    throw new AgentDeviceError(
      409,
      'AGENT_NOT_CONNECTED',
      agent
        ? 'الوسيط غير متصل بالموقع الآن. تأكد أن الكمبيوتر الذي ثُبّت عليه يعمل ومتصل بالإنترنت.'
        : 'اربط الوسيط أولاً، ثم اختبر الجهاز.'
    );
  }
  const res = isValidUuid(id)
    ? await txQuery<DeviceRow>(
        `UPDATE public.fingerprint_devices
         SET command_id = $2, command = $3, command_requested_at = NOW(), command_done_at = NULL,
             command_ok = NULL, command_message = NULL, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id, crypto.randomUUID(), command]
      )
    : null;
  if (!res?.rows[0]) throw deviceNotFound();
  return toView(res.rows[0]);
}

export interface AgentDeviceConfig {
  id: string;
  name: string;
  ip: string;
  port: number;
  commKey: string;
  command: { id: string; kind: DeviceCommand } | null;
}

/** What the agent needs to work: sent to it only, over its own key. */
export async function getAgentConfigInTx(): Promise<{ devices: AgentDeviceConfig[] }> {
  const res = await txQuery<DeviceRow>('SELECT * FROM public.fingerprint_devices ORDER BY created_at, id');
  return {
    devices: res.rows.map((row) => ({
      id: row.id,
      name: row.name,
      ip: row.ip,
      port: row.port,
      commKey: row.comm_key_enc ? decryptNotificationSecret(row.comm_key_enc) : '',
      command: row.command_id && row.command && !row.command_done_at ? { id: row.command_id, kind: row.command } : null,
    })),
  };
}

export interface AgentDeviceReport {
  id: string;
  ok: boolean;
  errorCode?: string | null;
  error?: string | null;
  serialNumber?: string | null;
  model?: string | null;
  logCount?: number | null;
  /** Device clock, «YYYY-MM-DD HH:MM:SS», Libya time. */
  lastPunchAt?: string | null;
  commandId?: string | null;
  message?: string | null;
}

/** Saves what the agent saw on each device since its last check-in. */
export async function recordDeviceReportsInTx(reports: AgentDeviceReport[]): Promise<void> {
  for (const report of reports) {
    if (!isValidUuid(report.id)) continue;
    const punchAt = report.lastPunchAt ? new Date(`${report.lastPunchAt.replace(' ', 'T')}+02:00`) : null;
    await txQuery(
      `UPDATE public.fingerprint_devices
       SET last_ok_at = CASE WHEN $2 THEN NOW() ELSE last_ok_at END,
           last_error_code = CASE WHEN $2 THEN NULL ELSE $3 END,
           last_error = CASE WHEN $2 THEN NULL ELSE $4 END,
           last_error_at = CASE WHEN $2 THEN NULL ELSE NOW() END,
           serial_number = COALESCE($5, serial_number),
           model = COALESCE($6, model),
           log_count = COALESCE($7, log_count),
           last_punch_at = COALESCE($8, last_punch_at),
           command_done_at = CASE WHEN command_id = $9::uuid THEN NOW() ELSE command_done_at END,
           command_ok = CASE WHEN command_id = $9::uuid THEN $2 ELSE command_ok END,
           command_message = CASE WHEN command_id = $9::uuid THEN COALESCE($10, $4) ELSE command_message END,
           updated_at = NOW()
       WHERE id = $1`,
      [
        report.id,
        report.ok,
        report.errorCode ?? 'UNKNOWN',
        report.error ?? 'تعذر قراءة الجهاز.',
        report.serialNumber || null,
        report.model || null,
        report.logCount ?? null,
        punchAt && !Number.isNaN(punchAt.getTime()) ? punchAt : null,
        isValidUuid(report.commandId) ? report.commandId : null,
        report.message || null,
      ]
    );
  }
}

export interface PunchAlert {
  reason: 'not_linked' | 'agent_offline' | 'device_error' | 'no_punches';
  /** Last punch read from any device, or when the first device was added if there is none yet. */
  since: string;
  deviceName: string | null;
}

/**
 * Tells the company admin that attendance stopped arriving, with the likeliest reason. Only for companies
 * that set up a device; days off do not count.
 */
export async function getPunchAlertInTx(now = Date.now()): Promise<PunchAlert | null> {
  const res = await txQuery<{ first_device: Date | null; last_punch: Date | null }>(
    `SELECT (SELECT MIN(created_at) FROM public.fingerprint_devices) AS first_device,
            (SELECT MAX(check_time) FROM public.hr_attendance_logs
             WHERE source IS DISTINCT FROM 'manual' AND check_time <= NOW() + INTERVAL '1 hour') AS last_punch`
  );
  const { first_device: firstDevice, last_punch: lastPunch } = res.rows[0];
  if (!firstDevice) return null;
  const sinceMs = Math.max(firstDevice.getTime(), lastPunch?.getTime() ?? 0);
  const settings = await getStoreObject<{ weekendDays?: string[] }>('shams_hr_settings');
  const daysOff = Array.isArray(settings?.weekendDays) ? settings.weekendDays : ['Friday'];
  if (hoursWithoutDaysOff(sinceMs, now, daysOff) < PUNCH_SILENCE_ALERT_HOURS) return null;

  const since = (lastPunch ?? firstDevice).toISOString();
  const agent = await getActiveAgentInTx();
  if (!agent) return { reason: 'not_linked', since, deviceName: null };
  if (!agent.isConnected) return { reason: 'agent_offline', since, deviceName: null };
  const failing = (await listDevicesInTx()).find((d) => d.lastErrorCode);
  return failing
    ? { reason: 'device_error', since, deviceName: failing.name }
    : { reason: 'no_punches', since, deviceName: null };
}

export interface FingerprintSetupView {
  agent: AgentDeviceView | null;
  devices: FingerprintDeviceView[];
}

export async function getFingerprintSetupInTx(): Promise<FingerprintSetupView> {
  return {
    agent: await getActiveAgentInTx(),
    devices: await listDevicesInTx(),
  };
}
