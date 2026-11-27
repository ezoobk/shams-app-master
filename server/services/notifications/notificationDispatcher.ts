import { getPool } from '../../db/pool';
import { runInTenantTransaction, txQuery } from '../../db/tenantContext';
import { enqueueNotificationJob } from '../queue/reportQueue';
import {
  decryptNotificationSecret,
  normalizePhoneNumber,
  NotificationValidationError,
  sanitizeNotificationError,
} from './notificationCrypto';
import { dispatchViaNotificationProvider } from './notificationProvider';
import {
  getRawNotificationSettingsInTx,
  mapNotificationLogRow,
  type NotificationLogDbRow,
  type NotificationTemplateDbRow,
} from './notificationService';
import {
  NOTIFICATION_EVENT_CATALOG,
  type NotificationChannel,
  type NotificationEventType,
  type NotificationLogEventType,
  type NotificationLogView,
  renderNotificationTemplate,
} from './notificationTypes';

export interface ReserveNotificationInput {
  tenantId: string;
  eventType: NotificationLogEventType;
  recipientPhone: string;
  variables?: Record<string, string | number | null | undefined>;
  customMessage?: string;
  channelOverride?: NotificationChannel;
  dedupKey?: string | null;
  requireEnabled?: boolean;
}

export interface ReserveNotificationResult {
  log: NotificationLogView | null;
  deduplicated: boolean;
  skippedDisabled: boolean;
}

export async function reserveNotificationLogInTx(
  input: ReserveNotificationInput
): Promise<ReserveNotificationResult> {
  const settings = await getRawNotificationSettingsInTx(input.tenantId);
  if (input.requireEnabled && !settings?.is_enabled) {
    return { log: null, deduplicated: false, skippedDisabled: true };
  }

  let templateId: string | null = null;
  let resolvedChannel: NotificationChannel =
    input.channelOverride ?? settings?.default_channel ?? 'whatsapp';
  let renderedMessage = input.customMessage?.trim() ?? '';

  if (input.eventType !== 'manual_test') {
    const evt = input.eventType as NotificationEventType;
    const tplRes = await txQuery<NotificationTemplateDbRow>(
      `SELECT id, tenant_id, event_type, channel, is_active, body_template, updated_at
       FROM public.notification_templates
       WHERE tenant_id = $1 AND event_type = $2
       LIMIT 1`,
      [input.tenantId, evt]
    );
    const tplRow = tplRes.rows[0];
    if (tplRow && !tplRow.is_active && input.requireEnabled) {
      return { log: null, deduplicated: false, skippedDisabled: true };
    }
    templateId = tplRow?.id ?? null;
    resolvedChannel = input.channelOverride ?? tplRow?.channel ?? resolvedChannel;
    const bodyTemplate = tplRow?.body_template ?? NOTIFICATION_EVENT_CATALOG[evt].defaultTemplate;
    if (!renderedMessage) {
      renderedMessage = renderNotificationTemplate(bodyTemplate, input.variables ?? {});
    }
  }

  if (!renderedMessage) {
    throw new NotificationValidationError('EMPTY_NOTIFICATION_MESSAGE', 'محتوى رسالة الإشعار فارغ.');
  }

  const normalizedPhone = normalizePhoneNumber(input.recipientPhone);
  const providerType = settings?.provider_type ?? 'mock';
  const cleanDedupKey = input.dedupKey?.trim() || null;

  const insertRes = await txQuery<NotificationLogDbRow>(
    `INSERT INTO public.notification_logs (
       tenant_id, template_id, event_type, channel, provider_type,
       recipient_phone, rendered_message, status, dedup_key, attempts
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'queued', $8, 0)
     ON CONFLICT (tenant_id, dedup_key) WHERE dedup_key IS NOT NULL
     DO NOTHING
     RETURNING *`,
    [
      input.tenantId,
      templateId,
      input.eventType,
      resolvedChannel,
      providerType,
      normalizedPhone,
      renderedMessage,
      cleanDedupKey,
    ]
  );

  if (insertRes.rows.length === 0) {
    return { log: null, deduplicated: true, skippedDisabled: false };
  }

  return {
    log: mapNotificationLogRow(insertRes.rows[0]),
    deduplicated: false,
    skippedDisabled: false,
  };
}

export async function queueNotificationInTxAndSchedule(
  input: ReserveNotificationInput,
  requestedByUserId: string
): Promise<{
  reserved: ReserveNotificationResult;
  schedule: () => void;
}> {
  const reserved = await reserveNotificationLogInTx(input);
  const log = reserved.log;
  const schedule = () => {
    if (!log) return;
    void enqueueNotificationJob({
      logId: log.id,
      tenantId: input.tenantId,
      requestedByUserId,
    }).catch(() => undefined);
  };
  return { reserved, schedule };
}

async function withWorkerTenantTx<T>(
  tenantId: string,
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  return runInTenantTransaction(async () => fn(), {
    pool: getPool(),
    context: {
      tenantId,
      isSuperAdmin: false,
      userId,
      role: 'worker',
    },
  });
}

export interface ProcessNotificationOptions {
  attemptNumber?: number;
  maxAttempts?: number;
  allowHttpForTest?: boolean;
}

export async function processNotificationJob(
  input: { logId: string; tenantId: string; requestedByUserId: string },
  options: ProcessNotificationOptions = {}
): Promise<NotificationLogView | null> {
  const attemptNumber = options.attemptNumber ?? 1;
  const maxAttempts = options.maxAttempts ?? 1;

  const jobSnapshot = await withWorkerTenantTx(input.tenantId, input.requestedByUserId, async () => {
    const upd = await txQuery<NotificationLogDbRow>(
      `UPDATE public.notification_logs
       SET attempts = GREATEST(attempts, $2)
       WHERE id = $1 AND tenant_id = $3 AND status <> 'sent'
       RETURNING *`,
      [input.logId, attemptNumber, input.tenantId]
    );
    const logRow = upd.rows[0];
    if (!logRow) return null;

    const settings = await getRawNotificationSettingsInTx(input.tenantId);
    let decryptedToken: string | null = null;
    if (settings?.encrypted_api_token) {
      decryptedToken = decryptNotificationSecret(settings.encrypted_api_token);
    }

    return { logRow, settings, decryptedToken };
  });

  if (!jobSnapshot) {
    return null;
  }

  const secretList = jobSnapshot.decryptedToken ? [jobSnapshot.decryptedToken] : [];
  try {
    const result = await dispatchViaNotificationProvider({
      providerType: jobSnapshot.logRow.provider_type,
      channel: jobSnapshot.logRow.channel,
      recipientPhone: jobSnapshot.logRow.recipient_phone,
      message: jobSnapshot.logRow.rendered_message,
      eventType: jobSnapshot.logRow.event_type,
      whatsappPhoneNumberId: jobSnapshot.settings?.whatsapp_phone_number_id ?? null,
      smsGatewayUrl: jobSnapshot.settings?.sms_gateway_url ?? null,
      smsSenderId: jobSnapshot.settings?.sms_sender_id ?? null,
      apiToken: jobSnapshot.decryptedToken,
      allowHttpForTest: Boolean(options.allowHttpForTest),
    });

    return await withWorkerTenantTx(input.tenantId, input.requestedByUserId, async () => {
      const done = await txQuery<NotificationLogDbRow>(
        `UPDATE public.notification_logs
         SET status = 'sent',
             provider_message_id = $2,
             error_message = NULL,
             sent_at = NOW()
         WHERE id = $1 AND tenant_id = $3
         RETURNING *`,
        [input.logId, result.providerMessageId, input.tenantId]
      );
      return done.rows[0] ? mapNotificationLogRow(done.rows[0]) : null;
    });
  } catch (err) {
    const safeError = sanitizeNotificationError(err, secretList);
    const isTerminal =
      err instanceof NotificationValidationError || attemptNumber >= maxAttempts;

    await withWorkerTenantTx(input.tenantId, input.requestedByUserId, async () => {
      await txQuery(
        `UPDATE public.notification_logs
         SET status = $2,
             error_message = $3
         WHERE id = $1 AND tenant_id = $4`,
        [input.logId, isTerminal ? 'failed' : 'queued', safeError, input.tenantId]
      );
    }).catch(() => undefined);

    throw err;
  }
}
