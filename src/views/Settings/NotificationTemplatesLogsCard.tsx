import React, { useState } from 'react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import {
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import type {
  NotificationChannel,
  NotificationLogView,
  NotificationTemplateView,
} from '../../api/notificationsApi';

interface NotificationTemplatesLogsCardProps {
  templates: NotificationTemplateView[];
  logs: NotificationLogView[];
  defaultPhone: string;
  defaultChannel: NotificationChannel;
  isSavingTemplates: boolean;
  isTestingSend: boolean;
  isLoadingLogs: boolean;
  onChangeTemplates: (next: NotificationTemplateView[]) => void;
  onSaveTemplates: () => Promise<void>;
  onSendTest: (recipientPhone: string, message: string, channel: NotificationChannel) => Promise<void>;
  onRefreshLogs: () => Promise<void>;
}

const EVENT_LABELS: Record<string, string> = {
  invoice_created: 'فاتورة جديدة',
  subscription_activated: 'تفعيل الاشتراك',
  subscription_expiry: 'قرب انتهاء الاشتراك',
  voucher_disbursement: 'سند صرف / رواتب',
  manual_test: 'إرسال تجريبي',
};

function renderLogStatus(log: NotificationLogView) {
  if (log.status === 'sent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        مُرسَل
      </span>
    );
  }
  if (log.status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
        <XCircle className="h-3 w-3" />
        تعذر ({log.attempts})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
      <Clock className="h-3 w-3" />
      قيد الانتظار
    </span>
  );
}

export const NotificationTemplatesLogsCard: React.FC<NotificationTemplatesLogsCardProps> = ({
  templates,
  logs,
  defaultPhone,
  defaultChannel,
  isSavingTemplates,
  isTestingSend,
  isLoadingLogs,
  onChangeTemplates,
  onSaveTemplates,
  onSendTest,
  onRefreshLogs,
}) => {
  const [testPhone, setTestPhone] = useState(defaultPhone);
  const [testMessage, setTestMessage] = useState(
    `رسالة اختبار من ${PLATFORM_NAME_AR}: الربط مع بوابة الإشعارات يعمل بنجاح.`
  );
  const [testChannel, setTestChannel] = useState<NotificationChannel>(defaultChannel);

  const updateTemplateField = (
    idx: number,
    patch: Partial<NotificationTemplateView>
  ) => {
    const next = [...templates];
    next[idx] = { ...next[idx], ...patch };
    onChangeTemplates(next);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-bold text-slate-800">قوالب الرسائل المخصّصة</h3>
              <p className="text-xs text-slate-500">
                خصص نصوص الإشعارات التلقائية باستخدام المتغيرات المتاحة لكل حدث.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSavingTemplates}
            onClick={() => void onSaveTemplates()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSavingTemplates && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            حفظ القوالب
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((tpl, idx) => (
            <div
              key={tpl.eventType}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-800">{tpl.labelAr}</span>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={tpl.isActive}
                    onChange={(e) => updateTemplateField(idx, { isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  مُفعّل
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">القناة:</span>
                <select
                  value={tpl.channel}
                  onChange={(e) =>
                    updateTemplateField(idx, {
                      channel: e.target.value as NotificationChannel,
                    })
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                </select>
              </div>

              <textarea
                rows={3}
                value={tpl.bodyTemplate}
                onChange={(e) => updateTemplateField(idx, { bodyTemplate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs leading-relaxed text-slate-800 outline-none focus:border-indigo-500"
              />

              <div className="flex flex-wrap gap-1">
                {tpl.availableVariables.map((v) => (
                  <span
                    key={v}
                    className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700"
                  >
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-800">
          <Send className="h-4 w-4 text-emerald-600" />
          إرسال رسالة اختبار فورية
        </h3>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-xs font-bold text-slate-700">
            رقم الهاتف المستلم (مثال: 091xxxxxxx أو +21891xxxxxxx)
            <input
              type="text"
              dir="ltr"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="0911234567"
              className="rounded-lg border border-slate-300 px-3 py-2 text-end text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <label className="flex w-36 flex-col gap-1 text-xs font-bold text-slate-700">
            القناة
            <select
              value={testChannel}
              onChange={(e) => setTestChannel(e.target.value as NotificationChannel)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
            </select>
          </label>
          <label className="flex min-w-[240px] flex-[2] flex-col gap-1 text-xs font-bold text-slate-700">
            نص رسالة الاختبار
            <input
              type="text"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </label>
          <button
            type="button"
            disabled={isTestingSend || !testPhone.trim()}
            onClick={() => void onSendTest(testPhone, testMessage, testChannel)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {isTestingSend ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            إرسال تجريبي
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-800">سجل الإشعارات الأخيرة</h3>
          <button
            type="button"
            disabled={isLoadingLogs}
            onClick={() => void onRefreshLogs()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`} />
            تحديث السجل
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            لا توجد إشعارات مسجلة حتى الآن لهذه الشركة.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-2">الحدث</th>
                  <th className="py-2 px-2">الهاتف</th>
                  <th className="py-2 px-2">القناة / المزود</th>
                  <th className="py-2 px-2">الحالة</th>
                  <th className="py-2 px-2">المحتوى / الملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-2 font-medium text-slate-800">
                      {EVENT_LABELS[log.eventType] ?? log.eventType}
                    </td>
                    <td className="py-2 px-2 font-mono text-left dir-ltr text-slate-700">
                      {log.recipientPhone}
                    </td>
                    <td className="py-2 px-2 uppercase text-slate-600">
                      {log.channel} / {log.providerType}
                    </td>
                    <td className="py-2 px-2">{renderLogStatus(log)}</td>
                    <td className="py-2 px-2 max-w-md truncate text-slate-600" title={log.errorMessage || log.renderedMessage}>
                      {log.status === 'failed' && log.errorMessage ? (
                        <span className="text-red-600">{log.errorMessage}</span>
                      ) : (
                        log.renderedMessage
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
