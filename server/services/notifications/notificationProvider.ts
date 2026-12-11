import crypto from 'node:crypto';
import {
  NotificationValidationError,
  sanitizeNotificationError,
} from './notificationCrypto';
import type { NotificationChannel, NotificationProviderType } from './notificationTypes';
import { assertSafeExternalUrl } from './ssrfGuard';
import { PLATFORM_NAME_EN } from '../../../src/config/platformBrand';

export interface NotificationDispatchRequest {
  providerType: NotificationProviderType;
  channel: NotificationChannel;
  recipientPhone: string;
  message: string;
  eventType: string;
  whatsappPhoneNumberId: string | null;
  smsGatewayUrl: string | null;
  smsSenderId: string | null;
  apiToken: string | null;
  allowHttpForTest?: boolean;
}

export interface NotificationDispatchResult {
  providerMessageId: string;
}

const OUTBOUND_TIMEOUT_MS = 10_000;

async function postJsonSafe(
  targetUrl: string,
  payload: Record<string, unknown>,
  apiToken: string | null,
  allowHttpForTest = false
): Promise<Record<string, unknown>> {
  const safeUrl = await assertSafeExternalUrl(targetUrl, { allowHttpForTest });
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiToken) {
    headers.Authorization = `Bearer ${apiToken}`;
  }

  const secretList = apiToken ? [apiToken] : [];
  try {
    const response = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
    });
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    if (!response.ok) {
      throw new Error(`فشل مزود الإشعارات برمز HTTP ${response.status}`);
    }
    return parsed;
  } catch (err) {
    if (err instanceof NotificationValidationError) {
      throw err;
    }
    throw new Error(sanitizeNotificationError(err, secretList));
  }
}

export async function dispatchViaNotificationProvider(
  req: NotificationDispatchRequest
): Promise<NotificationDispatchResult> {
  if (req.providerType === 'mock') {
    return {
      providerMessageId: `mock-${crypto.randomUUID()}`,
    };
  }

  if (req.providerType === 'whatsapp_cloud') {
    const phoneId = req.whatsappPhoneNumberId?.trim() ?? '';
    if (!phoneId || !/^[A-Za-z0-9_-]{4,64}$/.test(phoneId)) {
      throw new NotificationValidationError(
        'MISSING_WHATSAPP_PHONE_ID',
        'معرّف رقم واتساب للأعمال (Phone Number ID) مطلوب وغير مكتمل.'
      );
    }
    if (!req.apiToken) {
      throw new NotificationValidationError(
        'MISSING_PROVIDER_TOKEN',
        'توكن WhatsApp Cloud API غير مضبوط.'
      );
    }
    const url = `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`;
    const body = await postJsonSafe(
      url,
      {
        messaging_product: 'whatsapp',
        to: req.recipientPhone.replace(/^\+/, ''),
        type: 'text',
        text: { preview_url: false, body: req.message },
      },
      req.apiToken,
      false
    );
    const messages = Array.isArray(body.messages) ? (body.messages as Array<{ id?: unknown }>) : [];
    const providerId = typeof messages[0]?.id === 'string' ? messages[0].id : `wa-${crypto.randomUUID()}`;
    return { providerMessageId: providerId };
  }

  // `sms_http` custom HTTP gateway
  const gatewayUrl = req.smsGatewayUrl?.trim() ?? '';
  if (!gatewayUrl) {
    throw new NotificationValidationError('MISSING_SMS_GATEWAY_URL', 'رابط بوابة SMS المخصّصة مطلوب.');
  }
  const body = await postJsonSafe(
    gatewayUrl,
    {
      to: req.recipientPhone,
      channel: req.channel,
      sender: req.smsSenderId || PLATFORM_NAME_EN,
      message: req.message,
      eventType: req.eventType,
    },
    req.apiToken,
    Boolean(req.allowHttpForTest)
  );
  const providerId =
    typeof body.messageId === 'string'
      ? body.messageId
      : typeof body.id === 'string'
        ? body.id
        : `sms-${crypto.randomUUID()}`;
  return { providerMessageId: providerId };
}
