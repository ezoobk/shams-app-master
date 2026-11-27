import { API_BASE_URL, getAuthToken, type ApiResult } from './client';

export type NotificationChannel = 'whatsapp' | 'sms';
export type NotificationProviderType = 'mock' | 'whatsapp_cloud' | 'sms_http';
export type NotificationEventType =
  | 'invoice_created'
  | 'subscription_activated'
  | 'subscription_expiry'
  | 'voucher_disbursement';
export type NotificationLogEventType = NotificationEventType | 'manual_test';
export type NotificationLogStatus = 'queued' | 'sent' | 'failed';

export interface NotificationSettingsView {
  tenantId: string;
  isEnabled: boolean;
  defaultChannel: NotificationChannel;
  providerType: NotificationProviderType;
  whatsappPhoneNumberId: string | null;
  smsGatewayUrl: string | null;
  smsSenderId: string | null;
  defaultAdminPhone: string | null;
  hasCredentials: boolean;
  maskedToken: string | null;
  updatedAt: string | null;
}

export interface NotificationTemplateView {
  id: string | null;
  eventType: NotificationEventType;
  labelAr: string;
  channel: NotificationChannel;
  isActive: boolean;
  bodyTemplate: string;
  availableVariables: string[];
  updatedAt: string | null;
}

export interface NotificationLogView {
  id: string;
  tenantId: string;
  eventType: NotificationLogEventType;
  channel: NotificationChannel;
  providerType: NotificationProviderType;
  recipientPhone: string;
  renderedMessage: string;
  status: NotificationLogStatus;
  providerMessageId: string | null;
  dedupKey: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  sentAt: string | null;
}

async function notifFetch<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const headers = new Headers(init.headers);
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as ApiResult<T>;
    if (!res.ok || !json.success) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر إكمال طلب الإشعارات (${res.status})`,
      };
    }
    return { success: true, status: res.status, data: json.data };
  } catch {
    return { success: false, error: 'تعذر الاتصال بخادم الإشعارات.' };
  }
}

export function fetchNotificationSettings(): Promise<ApiResult<NotificationSettingsView>> {
  return notifFetch<NotificationSettingsView>('/api/notifications/settings', { method: 'GET' });
}

export function saveNotificationSettings(payload: {
  isEnabled: boolean;
  defaultChannel: NotificationChannel;
  providerType: NotificationProviderType;
  whatsappPhoneNumberId: string | null;
  smsGatewayUrl: string | null;
  smsSenderId: string | null;
  defaultAdminPhone: string | null;
  apiToken?: string | null;
}): Promise<ApiResult<NotificationSettingsView>> {
  return notifFetch<NotificationSettingsView>('/api/notifications/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchNotificationTemplates(): Promise<ApiResult<NotificationTemplateView[]>> {
  return notifFetch<NotificationTemplateView[]>('/api/notifications/templates', { method: 'GET' });
}

export function saveNotificationTemplates(
  templates: Array<{
    eventType: NotificationEventType;
    channel: NotificationChannel;
    isActive: boolean;
    bodyTemplate: string;
  }>
): Promise<ApiResult<NotificationTemplateView[]>> {
  return notifFetch<NotificationTemplateView[]>('/api/notifications/templates', {
    method: 'PUT',
    body: JSON.stringify({ templates }),
  });
}

export function sendTestNotification(payload: {
  recipientPhone: string;
  channel?: NotificationChannel;
  message?: string;
}): Promise<ApiResult<NotificationLogView>> {
  return notifFetch<NotificationLogView>('/api/notifications/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchNotificationLogs(limit = 30): Promise<ApiResult<NotificationLogView[]>> {
  return notifFetch<NotificationLogView[]>(`/api/notifications/logs?limit=${limit}`, {
    method: 'GET',
  });
}
