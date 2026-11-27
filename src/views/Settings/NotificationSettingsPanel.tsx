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
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
        <Loader2 className="ml-2 h-4 w-4 animate-spin" />
        جاري التحقق من مزايا الباقة...
      </div>
    );
  }

  if (!hasFeature('notifications')) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              إشعارات WhatsApp و SMS التلقائية متاحة في الباقة الاحترافية والشركات
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              باقة البداية الحالية (<span className="font-bold">starter</span>) لا تشمل خدمة إرسال إشعارات الفواتير وتنبيهات الاشتراك وسندات الصرف عبر WhatsApp و SMS. قم بالترقية من تبويب الفوترة والاشتراكات لتفعيل الربط فوراً.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
        إعدادات ومفاتيح بوابة WhatsApp / SMS متاحة لمدير النظام في الشركة فقط.
      </div>
    );
  }

  if (isLoading || !settings) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
        <Loader2 className="ml-2 h-4 w-4 animate-spin" />
        جاري تحميل إعدادات الإشعارات...
      </div>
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
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-800">
                إعدادات بوابة WhatsApp و SMS المشفّرة (AES-256-GCM)
              </h3>
              <p className="text-xs text-slate-500">
                تُشفّر جميع مفاتيح الربط في الخادم ولا تُعرض مجدداً في أي استجابة شبكة.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-800">
            <input
              type="checkbox"
              checked={settings.isEnabled}
              onChange={(e) => setSettings({ ...settings, isEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            تفعيل الإرسال التلقائي
          </label>
        </div>

        {feedback && (
          <div
            className={`mb-4 rounded-lg border px-3.5 py-2.5 text-xs font-bold ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            المزوّد المعتمد
            <select
              value={settings.providerType}
              onChange={(e) => setSettings({ ...settings, providerType: e.target.value as NotificationProviderType })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="mock">وضع المحاكاة الآمن (Mock / Development)</option>
              <option value="whatsapp_cloud">WhatsApp Cloud API (Meta)</option>
              <option value="sms_http">بوابة SMS عبر HTTP (HTTPS محمية ضد SSRF)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            القناة الافتراضية
            <select
              value={settings.defaultChannel}
              onChange={(e) => setSettings({ ...settings, defaultChannel: e.target.value as NotificationChannel })}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">رسائل قصيرة SMS</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            هاتف الإدارة للتنبيهات الاشتراكية (مثال: 091xxxxxxx)
            <input
              type="text"
              dir="ltr"
              value={settings.defaultAdminPhone ?? ''}
              onChange={(e) => setSettings({ ...settings, defaultAdminPhone: e.target.value })}
              placeholder="0911234567"
              className="rounded-lg border border-slate-300 px-3 py-2 text-left text-sm outline-none focus:border-indigo-500"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              مفتاح / توكن المزوّد {settings.hasCredentials && settings.maskedToken ? `(الحالي: ${settings.maskedToken})` : ''}
            </span>
            <input
              type="password"
              dir="ltr"
              value={apiTokenInput}
              onChange={(e) => setApiTokenInput(e.target.value)}
              placeholder={settings.hasCredentials ? 'اتركه فارغاً للإبقاء على المفتاح المشفّر الحالي' : 'أدخل التوكن أو مفتاح API...'}
              className="rounded-lg border border-slate-300 px-3 py-2 text-left text-sm outline-none focus:border-indigo-500"
            />
          </label>

          {settings.providerType === 'whatsapp_cloud' && (
            <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 md:col-span-2">
              معرّف رقم واتساب للأعمال (Phone Number ID)
              <input
                type="text"
                dir="ltr"
                value={settings.whatsappPhoneNumberId ?? ''}
                onChange={(e) => setSettings({ ...settings, whatsappPhoneNumberId: e.target.value })}
                placeholder="109876543210123"
                className="rounded-lg border border-slate-300 px-3 py-2 text-left text-sm outline-none focus:border-indigo-500"
              />
            </label>
          )}

          {settings.providerType === 'sms_http' && (
            <>
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                رابط بوابة SMS المخصّصة (HTTPS فقط)
                <input
                  type="url"
                  dir="ltr"
                  value={settings.smsGatewayUrl ?? ''}
                  onChange={(e) => setSettings({ ...settings, smsGatewayUrl: e.target.value })}
                  placeholder="https://sms.example.com/api/send"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-left text-sm outline-none focus:border-indigo-500"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
                اسم المُرسل (Sender ID)
                <input
                  type="text"
                  dir="ltr"
                  value={settings.smsSenderId ?? ''}
                  onChange={(e) => setSettings({ ...settings, smsSenderId: e.target.value })}
                  placeholder="SHAMS"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-left text-sm outline-none focus:border-indigo-500"
                />
              </label>
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            توحيد تلقائي لأرقام ليبيا (`+2189xxxxxxxx`) وحجب طلبات SSRF الداخلية.
          </div>
          <button
            type="button"
            disabled={isSavingSettings}
            onClick={() => void handleSaveSettings()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSavingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            حفظ الإعدادات
          </button>
        </div>
      </div>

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
