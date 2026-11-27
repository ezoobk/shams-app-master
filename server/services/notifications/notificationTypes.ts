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

export interface NotificationEventMetadata {
  eventType: NotificationEventType;
  labelAr: string;
  defaultTemplate: string;
  availableVariables: string[];
}

export const NOTIFICATION_EVENT_CATALOG: Record<NotificationEventType, NotificationEventMetadata> = {
  invoice_created: {
    eventType: 'invoice_created',
    labelAr: 'إصدار فاتورة جديدة',
    defaultTemplate:
      'مرحباً {{customer_name}}، تم إصدار الفاتورة رقم {{invoice_number}} بقيمة {{amount}} {{currency}} من {{company_name}} بتاريخ {{date}}.',
    availableVariables: ['customer_name', 'invoice_number', 'amount', 'currency', 'date', 'company_name'],
  },
  subscription_activated: {
    eventType: 'subscription_activated',
    labelAr: 'تفعيل أو تجديد الاشتراك',
    defaultTemplate:
      'تم تفعيل باقة {{plan_name}} لشركة {{company_name}} ({{billing_cycle}}) بنجاح، وتسري حتى {{period_end}}. رقم الفاتورة: {{invoice_number}}.',
    availableVariables: ['company_name', 'plan_name', 'billing_cycle', 'period_end', 'invoice_number'],
  },
  subscription_expiry: {
    eventType: 'subscription_expiry',
    labelAr: 'تنبيه قرب انتهاء الاشتراك',
    defaultTemplate:
      'تنبيه من منصة شمس ({{company_name}}): متبقي {{days_remaining}} يوم/أيام على انتهاء باقة {{plan_name}} بتاريخ {{expiry_date}}. يرجى التجديد لتفادي التوقف.',
    availableVariables: ['company_name', 'plan_name', 'days_remaining', 'expiry_date'],
  },
  voucher_disbursement: {
    eventType: 'voucher_disbursement',
    labelAr: 'سند صرف أو مخالصة / رواتب',
    defaultTemplate:
      'تم تسجيل {{voucher_label}} لـ {{employee_name}} بمبلغ {{amount}} {{currency}} بتاريخ {{date}}. البيان: {{notes}}.',
    availableVariables: ['voucher_label', 'employee_name', 'amount', 'currency', 'date', 'notes', 'company_name'],
  },
};

const TEMPLATE_PLACEHOLDER_REGEX = /{{\s*([a-zA-Z0-9_]+)\s*}}/g;

/** Safely interpolates `{{variable}}` placeholders without code evaluation. */
export function renderNotificationTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined>
): string {
  return template.replace(TEMPLATE_PLACEHOLDER_REGEX, (_match, rawKey: string) => {
    const val = variables[rawKey];
    if (val === null || val === undefined) return '';
    return String(val).trim();
  });
}
