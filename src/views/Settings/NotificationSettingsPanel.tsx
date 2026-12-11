import React, { useCallback, useEffect, useState } from 'react';
import { Bell, KeyRound, Loader2, Lock, Save, ShieldCheck } from 'lucide-react';
import {
  fetchNotificationLogs,
  fetchNotificationSettings,
  fetchNotificationTemplates,
  saveNotificationSettings,
  saveNotificationTemplates,
  sendTestNotification,
  type NotificationChannel,
  type NotificationLogView,
  type NotificationProviderType,
  type NotificationSettingsView,
  type NotificationTemplateView,
} from '../../api/notificationsApi';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { NotificationTemplatesLogsCard } from './NotificationTemplatesLogsCard';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select } from '../../components/ui/Field';
import { StatusNote } from './SettingsParts';

export const NotificationSettingsPanel: React.FC = () => {
  const { currentUser } = useAuth();
  const { hasFeature, isLoading: subLoading } = useSubscription();

  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';
  const hasNotificationsFeature = !subLoading && hasFeature('notifications');

  const [settings, setSettings] = useState<NotificationSettingsView | null>(null);
  const [templates, setTemplates] = useState<NotificationTemplateView[]>([]);
  const [logs, setLogs] = useState<NotificationLogView[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);
  const [isTestingSend, setIsTestingSend] = useState(false);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  const [apiTokenInput, setApiTokenInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    if (!isAdmin || !hasNotificationsFeature) return;
    setIsLoading(true);
    const [settingsRes, tplRes, logsRes] = await Promise.all([
      fetchNotificationSettings(),
      fetchNotificationTemplates(),
      fetchNotificationLogs(30),
    ]);
    if (settingsRes.success && settingsRes.data) {
      setSettings(settingsRes.data);
    }
    if (tplRes.success && tplRes.data) {
      setTemplates(tplRes.data);
    }
    if (logsRes.success && logsRes.data) {
      setLogs(logsRes.data);
    }
    setIsLoading(false);
  }, [isAdmin, hasNotificationsFeature]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refreshLogs = useCallback(async () => {
    if (!isAdmin || !hasNotificationsFeature) return;
    setIsLoadingLogs(true);
    const res = await fetchNotificationLogs(30);
    if (res.success && res.data) {
      setLogs(res.data);
    }
    setIsLoadingLogs(false);
  }, [isAdmin, hasNotificationsFeature]);

  if (subLoading) {
    return (
      <Card className="flex items-center justify-center gap-2 py-10 text-sm text-ink-muted" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        جاري التحقق من مزايا الباقة...
      </Card>
    );
  }

  if (!hasFeature('notifications')) {
    return (
      <Card className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-warning-soft text-warning-ink">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-base font-bold text-ink">
            إشعارات WhatsApp و SMS التلقائية متاحة في الباقة الاحترافية والشركات
          </h3>
          <p className="mt-1 text-sm text-ink-muted">
            باقة البداية الحالية (<span className="font-bold">starter</span>) لا تشمل خدمة إرسال إشعارات الفواتير وتنبيهات الاشتراك وسندات الصرف عبر WhatsApp و SMS. قم بالترقية من تبويب الفوترة والاشتراكات لتفعيل الربط فوراً.
          </p>
        </div>
      </Card>
    );
  }

  if (!isAdmin) {
    return (
      <EmptyState
        icon={Lock}
        title="إعدادات ومفاتيح بوابة WhatsApp / SMS متاحة لمدير النظام في الشركة فقط."
      />
    );
  }

  if (isLoading || !settings) {
    return (
      <Card className="flex items-center justify-center gap-2 py-10 text-sm text-ink-muted" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        جاري تحميل إعدادات الإشعارات...
      </Card>
    );
  }

  const handleSaveSettings = async () => {
    setFeedback(null);
    setIsSavingSettings(true);
    const res = await saveNotificationSettings({
      isEnabled: settings.isEnabled,
      defaultChannel: settings.defaultChannel,
      providerType: settings.providerType,
      whatsappPhoneNumberId: settings.whatsappPhoneNumberId,
      smsGatewayUrl: settings.smsGatewayUrl,
      smsSenderId: settings.smsSenderId,
      defaultAdminPhone: settings.defaultAdminPhone,
      apiToken: apiTokenInput.trim() ? apiTokenInput.trim() : undefined,
    });
    setIsSavingSettings(false);
    if (!res.success || !res.data) {
      setFeedback({ type: 'error', text: res.error || 'تعذر حفظ إعدادات الإشعارات.' });
      return;
    }
    setSettings(res.data);
    setApiTokenInput('');
    setFeedback({ type: 'success', text: 'تم حفظ إعدادات بوابة الإشعارات وتشفيرها بنجاح.' });
  };

  const handleSaveTemplates = async () => {
    setFeedback(null);
    setIsSavingTemplates(true);
    const res = await saveNotificationTemplates(
      templates.map((t) => ({ eventType: t.eventType, channel: t.channel, isActive: t.isActive, bodyTemplate: t.bodyTemplate }))
    );
    setIsSavingTemplates(false);
    if (!res.success || !res.data) {
      setFeedback({ type: 'error', text: res.error || 'تعذر حفظ قوالب الإشعارات.' });
      return;
    }
    setTemplates(res.data);
    setFeedback({ type: 'success', text: 'تم حفظ قوالب الإشعارات بنجاح.' });
  };

  const handleSendTest = async (recipientPhone: string, message: string, channel: NotificationChannel) => {
    setFeedback(null);
    setIsTestingSend(true);
    const res = await sendTestNotification({ recipientPhone, message, channel });
    setIsTestingSend(false);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'تعذر جدولة رسالة الاختبار.' });
      return;
    }
    setFeedback({ type: 'success', text: 'تم وضع رسالة الاختبار في طابور الإرسال الخلفي بنجاح.' });
    window.setTimeout(() => { void refreshLogs(); }, 600);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="إعدادات بوابة WhatsApp و SMS المشفّرة (AES-256-GCM)"
          description="تُشفّر جميع مفاتيح الربط في الخادم ولا تُعرض مجدداً في أي استجابة شبكة."
          icon={Bell}
          actions={
            <label className="inline-flex items-center gap-2 h-9 rounded-control border border-border-subtle bg-surface-muted px-3 text-sm font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={settings.isEnabled}
                onChange={(e) => setSettings({ ...settings, isEnabled: e.target.checked })}
                className="h-4 w-4 accent-brand-primary"
              />
              تفعيل الإرسال التلقائي
            </label>
          }
        />

        {feedback && (
          <div className="mb-4">
            <StatusNote type={feedback.type}>{feedback.text}</StatusNote>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="المزوّد المعتمد">
            {({ id }) => (
              <Select
                id={id}
                value={settings.providerType}
                onChange={(e) => setSettings({ ...settings, providerType: e.target.value as NotificationProviderType })}
              >
                <option value="mock">وضع المحاكاة الآمن (Mock / Development)</option>
                <option value="whatsapp_cloud">WhatsApp Cloud API (Meta)</option>
                <option value="sms_http">بوابة SMS عبر HTTP (HTTPS محمية ضد SSRF)</option>
              </Select>
            )}
          </Field>

          <Field label="القناة الافتراضية">
            {({ id }) => (
              <Select
                id={id}
                value={settings.defaultChannel}
                onChange={(e) => setSettings({ ...settings, defaultChannel: e.target.value as NotificationChannel })}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">رسائل قصيرة SMS</option>
              </Select>
            )}
          </Field>

          <Field label="هاتف الإدارة للتنبيهات الاشتراكية" hint="مثال: 091xxxxxxx">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="text"
                dir="ltr"
                value={settings.defaultAdminPhone ?? ''}
                onChange={(e) => setSettings({ ...settings, defaultAdminPhone: e.target.value })}
                placeholder="0911234567"
              />
            )}
          </Field>

          <Field
            label={
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                مفتاح / توكن المزوّد
              </span>
            }
            hint={
              settings.hasCredentials && settings.maskedToken ? (
                <>
                  الحالي: <span dir="ltr">{settings.maskedToken}</span>
                </>
              ) : undefined
            }
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="password"
                dir="ltr"
                value={apiTokenInput}
                onChange={(e) => setApiTokenInput(e.target.value)}
                placeholder={settings.hasCredentials ? 'اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي' : 'أدخل التوكن أو مفتاح API...'}
                className="placeholder:text-end"
              />
            )}
          </Field>

          {settings.providerType === 'whatsapp_cloud' && (
            <Field label="معرّف رقم واتساب للأعمال (Phone Number ID)" className="md:col-span-2">
              {({ id }) => (
                <Input
                  id={id}
                  type="text"
                  dir="ltr"
                  value={settings.whatsappPhoneNumberId ?? ''}
                  onChange={(e) => setSettings({ ...settings, whatsappPhoneNumberId: e.target.value })}
                  placeholder="109876543210123"
                />
              )}
            </Field>
          )}

          {settings.providerType === 'sms_http' && (
            <>
              <Field label="رابط بوابة SMS المخصّصة (HTTPS فقط)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="url"
                    dir="ltr"
                    value={settings.smsGatewayUrl ?? ''}
                    onChange={(e) => setSettings({ ...settings, smsGatewayUrl: e.target.value })}
                    placeholder="https://sms.example.com/api/send"
                  />
                )}
              </Field>
              <Field label="اسم المُرسل (Sender ID)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="text"
                    dir="ltr"
                    value={settings.smsSenderId ?? ''}
                    onChange={(e) => setSettings({ ...settings, smsSenderId: e.target.value })}
                    placeholder="MyCompany"
                  />
                )}
              </Field>
            </>
          )}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <div className="flex items-start gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-success-ink" aria-hidden="true" />
            <span>
              توحيد تلقائي لأرقام ليبيا (<span dir="ltr">+2189xxxxxxxx</span>) وحجب طلبات SSRF الداخلية.
            </span>
          </div>
          <Button icon={Save} loading={isSavingSettings} onClick={() => void handleSaveSettings()}>
            حفظ الإعدادات
          </Button>
        </div>
      </Card>

      <NotificationTemplatesLogsCard
        templates={templates}
        logs={logs}
        defaultPhone={settings.defaultAdminPhone ?? ''}
        defaultChannel={settings.defaultChannel}
        isSavingTemplates={isSavingTemplates}
        isTestingSend={isTestingSend}
        isLoadingLogs={isLoadingLogs}
        onChangeTemplates={setTemplates}
        onSaveTemplates={handleSaveTemplates}
        onSendTest={handleSendTest}
        onRefreshLogs={refreshLogs}
      />
    </div>
  );
};
