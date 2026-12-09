import React, { useState } from 'react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { Bell, CheckCircle2, Clock, FileText, History, RefreshCw, Save, Send, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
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
      <Badge tone="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        مُرسَل
      </Badge>
    );
  }
  if (log.status === 'failed') {
    return (
      <Badge tone="danger">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        تعذر (<span className="tabular-nums">{log.attempts}</span>)
      </Badge>
    );
  }
  return (
    <Badge tone="warning">
      <Clock className="h-3 w-3" aria-hidden="true" />
      قيد الانتظار
    </Badge>
  );
}

const TH = 'py-2.5 px-3 text-start text-xs font-semibold text-ink-muted whitespace-nowrap';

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
      <Card>
        <CardHeader
          title="قوالب الرسائل المخصّصة"
          description="خصص نصوص الإشعارات التلقائية باستخدام المتغيرات المتاحة لكل حدث."
          icon={FileText}
          actions={
            <Button size="sm" icon={Save} loading={isSavingTemplates} onClick={() => void onSaveTemplates()}>
              حفظ القوالب
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((tpl, idx) => (
            <div key={tpl.eventType} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-ink">{tpl.labelAr}</span>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.isActive}
                    onChange={(e) => updateTemplateField(idx, { isActive: e.target.checked })}
                    className="h-4 w-4 accent-brand-primary"
                  />
                  مُفعّل
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-muted">القناة:</span>
                <Select
                  value={tpl.channel}
                  aria-label={`قناة قالب ${tpl.labelAr}`}
                  onChange={(e) => updateTemplateField(idx, { channel: e.target.value as NotificationChannel })}
                  className="w-auto text-xs"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                </Select>
              </div>

              <Textarea
                rows={3}
                value={tpl.bodyTemplate}
                aria-label={`نص قالب ${tpl.labelAr}`}
                onChange={(e) => updateTemplateField(idx, { bodyTemplate: e.target.value })}
                className="text-xs leading-relaxed"
              />

              <div className="flex flex-wrap gap-1">
                {tpl.availableVariables.map((v) => (
                  <span
                    key={v}
                    dir="ltr"
                    className="rounded-control bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] text-brand-ink"
                  >
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="إرسال رسالة اختبار فورية" icon={Send} />
        <div className="flex flex-wrap items-end gap-3 sm:pb-5">
          <Field label="رقم الهاتف المستلم" className="relative min-w-[200px] flex-1">
            {({ id }) => (
              <>
                <Input
                  id={id}
                  aria-describedby="test-phone-hint"
                  type="text"
                  dir="ltr"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="0911234567"
                />
                <p id="test-phone-hint" className="text-xs text-ink-muted sm:absolute sm:top-full sm:mt-1">
                  مثال: <span dir="ltr">091xxxxxxx</span> أو <span dir="ltr">+21891xxxxxxx</span>
                </p>
              </>
            )}
          </Field>
          <Field label="القناة" className="w-36">
            {({ id }) => (
              <Select id={id} value={testChannel} onChange={(e) => setTestChannel(e.target.value as NotificationChannel)}>
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
              </Select>
            )}
          </Field>
          <Field label="نص رسالة الاختبار" className="min-w-[240px] flex-[2]">
            {({ id }) => <Input id={id} type="text" value={testMessage} onChange={(e) => setTestMessage(e.target.value)} />}
          </Field>
          <Button
            icon={Send}
            loading={isTestingSend}
            disabled={!testPhone.trim()}
            onClick={() => void onSendTest(testPhone, testMessage, testChannel)}
          >
            إرسال تجريبي
          </Button>
        </div>
      </Card>

      <Card flush>
        <CardHeader
          divided
          title="سجل الإشعارات الأخيرة"
          icon={History}
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              disabled={isLoadingLogs}
              onClick={() => void onRefreshLogs()}
              className={isLoadingLogs ? '[&>svg]:animate-spin' : ''}
            >
              تحديث السجل
            </Button>
          }
        />

        {logs.length === 0 ? (
          <div className="p-4 sm:p-5">
            <EmptyState icon={Bell} title="لا توجد إشعارات مسجلة حتى الآن لهذه الشركة." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-muted">
                <tr>
                  <th className={TH}>الحدث</th>
                  <th className={TH}>الهاتف</th>
                  <th className={TH}>القناة / المزود</th>
                  <th className={TH}>الحالة</th>
                  <th className={TH}>المحتوى / الملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-muted/60">
                    <td className="py-2.5 px-3 font-semibold text-ink whitespace-nowrap">
                      {EVENT_LABELS[log.eventType] ?? log.eventType}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-ink whitespace-nowrap">
                      <span dir="ltr">{log.recipientPhone}</span>
                    </td>
                    <td className="py-2.5 px-3 uppercase text-ink-muted whitespace-nowrap">
                      <span dir="ltr">
                        {log.channel} / {log.providerType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">{renderLogStatus(log)}</td>
                    <td
                      className="py-2.5 px-3 max-w-md truncate text-ink-muted"
                      title={log.errorMessage || log.renderedMessage}
                    >
                      {log.status === 'failed' && log.errorMessage ? (
                        <span className="text-danger-ink">{log.errorMessage}</span>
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
      </Card>
    </div>
  );
};
