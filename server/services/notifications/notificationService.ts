import { txQuery } from '../../db/tenantContext';
import {
  encryptNotificationSecret,
  extractTokenLast4,
  formatMaskedToken,
  normalizePhoneNumber,
  NotificationValidationError,
} from './notificationCrypto';
import {
  NOTIFICATION_EVENT_CATALOG,
  type NotificationChannel,
  type NotificationEventType,
  type NotificationLogEventType,
  type NotificationLogStatus,
  type NotificationLogView,
  type NotificationProviderType,
  type NotificationSettingsView,
  type NotificationTemplateView,
} from './notificationTypes';
import { assertSafeExternalUrl } from './ssrfGuard';

export interface NotificationSettingsDbRow {
  tenant_id: string;
  is_enabled: boolean;
  default_channel: NotificationChannel;
  provider_type: NotificationProviderType;
  whatsapp_phone_number_id: string | null;
  sms_gateway_url: string | null;
  sms_sender_id: string | null;
  default_admin_phone: string | null;
  encrypted_api_token: string | null;
  token_last4: string | null;
  updated_at: Date | string;
}

export interface NotificationTemplateDbRow {
  id: string;
  tenant_id: string;
  event_type: NotificationEventType;
  channel: NotificationChannel;
  is_active: boolean;
  body_template: string;
  updated_at: Date | string;
}

export interface NotificationLogDbRow {
  id: string;
  tenant_id: string;
  template_id: string | null;
  event_type: NotificationLogEventType;
  channel: NotificationChannel;
  provider_type: NotificationProviderType;
  recipient_phone: string;
  rendered_message: string;
  status: NotificationLogStatus;
  provider_message_id: string | null;
  dedup_key: string | null;
  error_message: string | null;
  attempts: number;
  created_at: Date | string;
  sent_at: Date | string | null;
}

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

export function mapNotificationSettingsRow(
  tenantId: string,
  row?: NotificationSettingsDbRow
): NotificationSettingsView {
  return {
    tenantId,
    isEnabled: row ? Boolean(row.is_enabled) : false,
    defaultChannel: row?.default_channel ?? 'whatsapp',
    providerType: row?.provider_type ?? 'mock',
    whatsappPhoneNumberId: row?.whatsapp_phone_number_id ?? null,
    smsGatewayUrl: row?.sms_gateway_url ?? null,
    smsSenderId: row?.sms_sender_id ?? null,
    defaultAdminPhone: row?.default_admin_phone ?? null,
    hasCredentials: Boolean(row?.encrypted_api_token),
    maskedToken: formatMaskedToken(row?.token_last4),
    updatedAt: toIsoOrNull(row?.updated_at),
  };
}

export function mapNotificationLogRow(row: NotificationLogDbRow): NotificationLogView {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    eventType: row.event_type,
    channel: row.channel,
    providerType: row.provider_type,
    recipientPhone: row.recipient_phone,
    renderedMessage: row.rendered_message,
    status: row.status,
    providerMessageId: row.provider_message_id,
    dedupKey: row.dedup_key,
    errorMessage: row.error_message,
    attempts: Number(row.attempts ?? 0),
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    sentAt: toIsoOrNull(row.sent_at),
  };
}

export async function getRawNotificationSettingsInTx(
  tenantId: string
): Promise<NotificationSettingsDbRow | undefined> {
  const res = await txQuery<NotificationSettingsDbRow>(
    `SELECT tenant_id, is_enabled, default_channel, provider_type, whatsapp_phone_number_id,
            sms_gateway_url, sms_sender_id, default_admin_phone, encrypted_api_token, token_last4, updated_at
     FROM public.notification_settings
     WHERE tenant_id = $1
     LIMIT 1`,
    [tenantId]
  );
  return res.rows[0];
}

export async function getNotificationSettingsInTx(
  tenantId: string
): Promise<NotificationSettingsView> {
  const row = await getRawNotificationSettingsInTx(tenantId);
  return mapNotificationSettingsRow(tenantId, row);
}

export interface UpsertNotificationSettingsInput {
  isEnabled: boolean;
  defaultChannel: NotificationChannel;
  providerType: NotificationProviderType;
  whatsappPhoneNumberId?: string | null;
  smsGatewayUrl?: string | null;
  smsSenderId?: string | null;
  defaultAdminPhone?: string | null;
  apiToken?: string | null;
}

export async function upsertNotificationSettingsInTx(
  tenantId: string,
  actorUserId: string,
  input: UpsertNotificationSettingsInput
): Promise<NotificationSettingsView> {
  const normalizedPhone = input.defaultAdminPhone?.trim()
    ? normalizePhoneNumber(input.defaultAdminPhone)
    : null;

  const trimmedGatewayUrl = input.smsGatewayUrl?.trim() || null;
  if (input.providerType === 'sms_http' && input.isEnabled && !trimmedGatewayUrl) {
    throw new NotificationValidationError(
      'MISSING_SMS_GATEWAY_URL',
      'رابط بوابة SMS المخصّصة مطلوب عند تفعيل مزود HTTP.'
    );
  }
  if (trimmedGatewayUrl) {
    await assertSafeExternalUrl(trimmedGatewayUrl);
  }

  const trimmedPhoneNumberId = input.whatsappPhoneNumberId?.trim() || null;
  if (input.providerType === 'whatsapp_cloud' && input.isEnabled && !trimmedPhoneNumberId) {
    throw new NotificationValidationError(
      'MISSING_WHATSAPP_PHONE_ID',
      'معرّف رقم واتساب للأعمال (Phone Number ID) مطلوب عند تفعيل WhatsApp Cloud API.'
    );
  }

  const rawSecret = typeof input.apiToken === 'string' ? input.apiToken.trim() : '';
  const encryptedToken = rawSecret ? encryptNotificationSecret(rawSecret) : null;
  const tokenLast4 = rawSecret ? extractTokenLast4(rawSecret) : null;

  const existing = await getRawNotificationSettingsInTx(tenantId);
  const willHaveSecret = Boolean(encryptedToken || existing?.encrypted_api_token);
  if (input.providerType === 'whatsapp_cloud' && input.isEnabled && !willHaveSecret) {
    throw new NotificationValidationError(
      'MISSING_PROVIDER_TOKEN',
      'يرجى إدخال رمز الوصول (Access Token) لـ WhatsApp Cloud API.'
    );
  }

  const res = await txQuery<NotificationSettingsDbRow>(
    `INSERT INTO public.notification_settings (
       tenant_id, is_enabled, default_channel, provider_type, whatsapp_phone_number_id,
       sms_gateway_url, sms_sender_id, default_admin_phone,
       encrypted_api_token, token_last4, updated_by, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
     ON CONFLICT (tenant_id)
     DO UPDATE SET
       is_enabled = EXCLUDED.is_enabled,
       default_channel = EXCLUDED.default_channel,
       provider_type = EXCLUDED.provider_type,
       whatsapp_phone_number_id = EXCLUDED.whatsapp_phone_number_id,
       sms_gateway_url = EXCLUDED.sms_gateway_url,
       sms_sender_id = EXCLUDED.sms_sender_id,
       default_admin_phone = EXCLUDED.default_admin_phone,
       encrypted_api_token = COALESCE(EXCLUDED.encrypted_api_token, public.notification_settings.encrypted_api_token),
       token_last4 = COALESCE(EXCLUDED.token_last4, public.notification_settings.token_last4),
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()
     RETURNING tenant_id, is_enabled, default_channel, provider_type, whatsapp_phone_number_id,
               sms_gateway_url, sms_sender_id, default_admin_phone, encrypted_api_token, token_last4, updated_at`,
    [
      tenantId,
      input.isEnabled,
      input.defaultChannel,
      input.providerType,
      trimmedPhoneNumberId,
      trimmedGatewayUrl,
      input.smsSenderId?.trim() || null,
      normalizedPhone,
      encryptedToken,
      tokenLast4,
      actorUserId,
    ]
  );

  return mapNotificationSettingsRow(tenantId, res.rows[0]);
}

export async function listNotificationTemplatesInTx(
  tenantId: string
): Promise<NotificationTemplateView[]> {
  const res = await txQuery<NotificationTemplateDbRow>(
    `SELECT id, tenant_id, event_type, channel, is_active, body_template, updated_at
     FROM public.notification_templates
     WHERE tenant_id = $1`,
    [tenantId]
  );
  const byEvent = new Map(res.rows.map((r) => [r.event_type, r]));

  return (Object.keys(NOTIFICATION_EVENT_CATALOG) as NotificationEventType[]).map((eventType) => {
    const meta = NOTIFICATION_EVENT_CATALOG[eventType];
    const row = byEvent.get(eventType);
    return {
      id: row?.id ?? null,
      eventType,
      labelAr: meta.labelAr,
      channel: row?.channel ?? 'whatsapp',
      isActive: row ? Boolean(row.is_active) : true,
      bodyTemplate: row?.body_template ?? meta.defaultTemplate,
      availableVariables: meta.availableVariables,
      updatedAt: toIsoOrNull(row?.updated_at),
    };
  });
}

export interface UpsertNotificationTemplateItem {
  eventType: NotificationEventType;
  channel: NotificationChannel;
  isActive: boolean;
  bodyTemplate: string;
}

export async function upsertNotificationTemplatesInTx(
  tenantId: string,
  actorUserId: string,
  items: UpsertNotificationTemplateItem[]
): Promise<NotificationTemplateView[]> {
  for (const item of items) {
    await txQuery(
      `INSERT INTO public.notification_templates (
         tenant_id, event_type, channel, is_active, body_template, updated_by, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (tenant_id, event_type)
       DO UPDATE SET
         channel = EXCLUDED.channel,
         is_active = EXCLUDED.is_active,
         body_template = EXCLUDED.body_template,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [tenantId, item.eventType, item.channel, item.isActive, item.bodyTemplate.trim(), actorUserId]
    );
  }
  return listNotificationTemplatesInTx(tenantId);
}

export async function listNotificationLogsInTx(
  tenantId: string,
  limit = 50
): Promise<NotificationLogView[]> {
  const boundedLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const res = await txQuery<NotificationLogDbRow>(
    `SELECT *
     FROM public.notification_logs
     WHERE tenant_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [tenantId, boundedLimit]
  );
  return res.rows.map(mapNotificationLogRow);
}
