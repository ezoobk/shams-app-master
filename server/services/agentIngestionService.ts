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

export async function recordAgentHeartbeatInTx(input: {
  deviceId: string;
  deviceIp?: string;
  serialNumber?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ deviceId: string; name: string; lastHeartbeatAt: string }> {
  if (!isValidUuid(input.deviceId)) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REQUIRED', 'هوية جهاز البصمة مفقودة أو غير صالحة.');
  }

  const res = await txQuery<{ id: string; name: string; last_heartbeat_at: string | Date }>(
    `UPDATE public.agent_devices
     SET last_heartbeat_at = NOW(),
         device_ip = COALESCE(NULLIF($2, ''), device_ip),
         serial_number = COALESCE(NULLIF($3, ''), serial_number),
         metadata = CASE WHEN $4::jsonb IS NOT NULL THEN $4::jsonb ELSE metadata END,
         updated_at = NOW()
     WHERE id = $1 AND status = 'active'
     RETURNING id, name, last_heartbeat_at`,
    [
      input.deviceId,
      input.deviceIp?.trim() || '',
      input.serialNumber?.trim() || '',
      input.metadata ? JSON.stringify(input.metadata) : null,
    ]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AgentDeviceError(401, 'AGENT_DEVICE_REVOKED', 'تم إلغاء صلاحية هذا الوكيل أو غير موجود.');
  }

  return {
    deviceId: row.id,
    name: row.name,
    lastHeartbeatAt:
      row.last_heartbeat_at instanceof Date
        ? row.last_heartbeat_at.toISOString()
        : String(row.last_heartbeat_at),
  };
}

/**
 * Ingests biometric attendance punches idempotently using PostgreSQL `uq_hr_attendance_agent_dedup`
 * (`ON CONFLICT DO NOTHING`) while normalizing `log_date` & `check_time` for `analyze-day` compatibility.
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

  let insertedCount = 0;
  for (const rec of input.records) {
    const cleanUserId = rec.deviceUserId.trim();
    const cleanBadge = (rec.badgeNumber ?? rec.deviceUserId).trim();
    const normalizedIso = cleanTimestamptzInput(rec.checkTime);
    if (!normalizedIso) {
      throw new AgentDeviceError(400, 'INVALID_PUNCH_TIMESTAMP', `طابع وقت غير صالح في البصمة: ${rec.checkTime}`);
    }
    const parsedDate = new Date(normalizedIso);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AgentDeviceError(400, 'INVALID_PUNCH_TIMESTAMP', `طابع وقت غير صالح في البصمة: ${rec.checkTime}`);
    }

    const canonicalIso = parsedDate.toISOString();
    const logDate = formatLibyaDate(parsedDate);
    const deterministicId = `ag_${crypto
      .createHash('sha256')
      .update(`${device.id}|${cleanUserId}|${canonicalIso}`)
      .digest('hex')
      .slice(0, 24)}`;

    const checkType = rec.checkType?.trim() || 'I';
    const verifyCode = rec.verifyCode?.trim() || null;
    const sn = rec.sn?.trim() || device.serial_number || null;
    const rawSource = rec.source?.trim() || 'zkteco';
    const safeSource = rawSource === 'manual' ? 'zkteco' : rawSource;

    const ins = await txQuery<{ id: string }>(
      `INSERT INTO public.hr_attendance_logs (
         tenant_id, id, user_id, badge_number, log_date, check_time,
         check_type, verify_code, sn, source, notes, device_id
       )
       VALUES ($1, $2, $3, $4, $5::date, $6::timestamptz, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (tenant_id, device_id, user_id, check_time) WHERE device_id IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        input.tenantId,
        deterministicId,
        cleanUserId,
        cleanBadge,
        logDate,
        canonicalIso,
        checkType,
        verifyCode,
        sn,
        safeSource,
        rec.notes?.trim() || null,
        device.id,
      ]
    );
    if ((ins.rowCount ?? 0) > 0) {
      insertedCount += 1;
    }
  }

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
      serialNumber: device.serial_number || prevStats.serialNumber || null,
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
