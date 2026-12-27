import crypto from 'node:crypto';
import { getStoreObject, setStoreObject } from '../db/repos/collectionRepo';
import { cleanTimestamptzInput } from '../db/repos/collectionMappings';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { AgentDeviceError } from './agentDeviceService';

export interface AgentPunchInput {
  deviceUserId: string;
  badgeNumber?: string | null;
  checkTime: string;
  checkType?: string | null;
  verifyCode?: string | null;
  sn?: string | null;
  source?: string | null;
  notes?: string | null;
}

export interface AgentBatchIngestionResult {
  deviceId: string;
  deviceName: string;
  receivedCount: number;
  insertedCount: number;
  duplicateCount: number;
}

const LIBYA_DATE_FMT = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Africa/Tripoli',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatLibyaDate(date: Date): string {
  return LIBYA_DATE_FMT.format(date).slice(0, 10);
}

/** The agent's minute-by-minute check-in. The PC's name and networks are shown to the company admin. */
export async function recordAgentHeartbeatInTx(input: {
  deviceId: string;
  hostName?: string;
  networks?: string[];
  agentVersion?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ deviceId: string; name: string; lastHeartbeatAt: string }> {
  if (!isValidUuid(input.deviceId)) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REQUIRED', 'هوية وسيط البصمة مفقودة أو غير صالحة.');
  }

  const res = await txQuery<{ id: string; name: string; last_heartbeat_at: string | Date }>(
    `UPDATE public.agent_devices
     SET last_heartbeat_at = NOW(),
         name = COALESCE(NULLIF($2, ''), name),
         host_name = COALESCE(NULLIF($2, ''), host_name),
         networks = COALESCE($3::jsonb, networks),
         agent_version = COALESCE(NULLIF($4, ''), agent_version),
         metadata = COALESCE($5::jsonb, metadata),
         updated_at = NOW()
     WHERE id = $1 AND status = 'active'
     RETURNING id, name, last_heartbeat_at`,
    [
      input.deviceId,
      input.hostName?.trim() || '',
      input.networks ? JSON.stringify(input.networks) : null,
      input.agentVersion?.trim() || '',
      input.metadata ? JSON.stringify(input.metadata) : null,
    ]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REVOKED', 'تم إيقاف هذا الوسيط أو ربط وسيط آخر بدلاً منه.');
  }

  return {
    deviceId: row.id,
    name: row.name,
    lastHeartbeatAt:
      row.last_heartbeat_at instanceof Date ? row.last_heartbeat_at.toISOString() : String(row.last_heartbeat_at),
  };
}

/**
 * Saves punches read from fingerprint devices, each one once. A punch is the same punch when the employee
 * number and the second match, whichever way the saved one arrived: read by this agent, by an agent linked
 * before it, or imported from the old desktop program. Punches typed by hand are never matched.
 */
export async function ingestAgentAttendanceBatchInTx(input: {
  tenantId: string;
  deviceId: string;
  records: AgentPunchInput[];
}): Promise<AgentBatchIngestionResult> {
  if (!isValidUuid(input.deviceId)) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REQUIRED', 'مفتاح وكيل جهاز صالح في قاعدة البيانات مطلوب لاستقبال البصمات.');
  }

  const deviceRes = await txQuery<{ id: string; name: string; serial_number: string | null }>(
    `SELECT id, name, serial_number
     FROM public.agent_devices
     WHERE id = $1 AND status = 'active'
     LIMIT 1`,
    [input.deviceId]
  );
  const device = deviceRes.rows[0];
  if (!device) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REVOKED', 'جهاز البصمة غير نشط أو غير مسجل لهذه الشركة.');
  }

  const punches = input.records.map((rec) => {
    const parsedDate = new Date(cleanTimestamptzInput(rec.checkTime) ?? Number.NaN);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AgentDeviceError(400, 'INVALID_PUNCH_TIMESTAMP', `طابع وقت غير صالح في البصمة: ${rec.checkTime}`);
    }
    const userId = rec.deviceUserId.trim();
    const checkTime = parsedDate.toISOString();
    const source = rec.source?.trim() || 'zkteco';
    return {
      id: `ag_${crypto.createHash('sha256').update(`${device.id}|${userId}|${checkTime}`).digest('hex').slice(0, 24)}`,
      user_id: userId,
      badge: (rec.badgeNumber ?? rec.deviceUserId).trim() || userId,
      log_date: formatLibyaDate(parsedDate),
      check_time: checkTime,
      check_type: rec.checkType?.trim() || 'I',
      verify_code: rec.verifyCode?.trim() || null,
      sn: rec.sn?.trim() || device.serial_number || null,
      source: source === 'manual' ? 'zkteco' : source,
      notes: rec.notes?.trim() || null,
    };
  });

  // One batch at a time per company, so two batches cannot both find the same punch missing.
  await txQuery("SELECT pg_advisory_xact_lock(hashtextextended('attendance-ingest:' || $1::text, 0))", [input.tenantId]);
  const inserted = await txQuery(
    `INSERT INTO public.hr_attendance_logs (
       tenant_id, id, user_id, badge_number, log_date, check_time,
       check_type, verify_code, sn, source, notes, device_id
     )
     SELECT DISTINCT ON (p.badge, p.check_time)
            $1::uuid, p.id, p.user_id, p.badge, p.log_date, p.check_time,
            p.check_type, p.verify_code, p.sn, p.source, p.notes, $2::uuid
     FROM jsonb_to_recordset($3::jsonb) AS p(
       id text, user_id text, badge text, log_date date, check_time timestamptz,
       check_type text, verify_code text, sn text, source text, notes text
     )
     WHERE NOT EXISTS (
       SELECT 1 FROM public.hr_attendance_logs l
       WHERE l.tenant_id = $1::uuid
         AND l.log_date BETWEEN p.log_date - 1 AND p.log_date + 1
         AND l.check_time = p.check_time
         AND COALESCE(NULLIF(l.badge_number, ''), l.user_id) = p.badge
         AND l.source IS DISTINCT FROM 'manual'
     )
     ORDER BY p.badge, p.check_time
     ON CONFLICT DO NOTHING`,
    [input.tenantId, device.id, JSON.stringify(punches)]
  );
  const insertedCount = inserted.rowCount ?? 0;

  const nowIso = new Date().toISOString();
  await txQuery(
    `UPDATE public.agent_devices
     SET last_heartbeat_at = NOW(),
         last_sync_at = NOW(),
         last_sync_count = $2,
         updated_at = NOW()
     WHERE id = $1`,
    [device.id, insertedCount]
  );

  if (insertedCount > 0) {
    const prevStats = (await getStoreObject<Record<string, unknown>>('zk_sync_stats')) || {};
    await setStoreObject('zk_sync_stats', {
      ...prevStats,
      lastSyncAt: nowIso,
      insertedLogsCount: insertedCount,
      connectionMode: 'cloud_agent',
      serialNumber: punches[0].sn || prevStats.serialNumber || null,
      lastError: undefined,
    });
    await setStoreObject('zk_last_sync', nowIso);
  }

  return {
    deviceId: device.id,
    deviceName: device.name,
    receivedCount: input.records.length,
    insertedCount,
    duplicateCount: input.records.length - insertedCount,
  };
}
