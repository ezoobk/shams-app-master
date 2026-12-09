import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, HardDrive, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import type { ZkFormSettings, ZkSettingsPatch } from './ZkSettingsParts';

export interface ZKTestResult {
  success: boolean;
  error?: string;
  productCode?: string;
  serialNumber?: string;
  userCount?: number;
  logCount?: number;
}

interface ZkConnectionCardProps {
  formSettings: ZkFormSettings;
  onPatch: ZkSettingsPatch;
  testingConnection: boolean;
  testResult: ZKTestResult | null;
  isSyncing: boolean;
  onTest: () => void;
  onMatchActive: () => void;
  onFullSync: () => void;
}

const MODES = [
  { id: 'direct' as const, label: 'مباشر عبر الشبكة (Ethernet IP) - موصى به', short: 'عبر الشبكة', icon: Wifi },
  { id: 'file' as const, label: 'ملف محلي (att2000.mdb)', short: 'ملف محلي', icon: HardDrive },
];

export const ZkConnectionCard: React.FC<ZkConnectionCardProps> = ({
  formSettings,
  onPatch,
  testingConnection,
  testResult,
  isSyncing,
  onTest,
  onMatchActive,
  onFullSync,
}) => (
  <Card as="section" className="space-y-5">
    <CardHeader
      icon={Wifi}
      title="طريقة الربط مع جهاز البصمة ZKTeco"
      className="!mb-0"
      actions={
        <div
          role="group"
          aria-label="طريقة الربط"
          className="flex w-full items-center gap-0.5 rounded-control bg-surface-muted p-0.5 sm:w-auto"
        >
          {MODES.map(({ id, label, short, icon: Icon }) => {
            const active = formSettings.zkConnectionMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                title={label}
                onClick={() => onPatch({ zkConnectionMode: id })}
                className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-control px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong sm:flex-none ${
                  active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="lg:hidden">{short}</span>
                <span className="hidden lg:inline">{label}</span>
              </button>
            );
          })}
        </div>
      }
    />

    {formSettings.zkConnectionMode === 'direct' && (
      <div className="space-y-3">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_8rem_auto]">
          <Field label="عنوان جهاز البصمة على الشبكة المحلية (IP Address)">
            {({ id }) => (
              <Input
                id={id}
                dir="ltr"
                value={formSettings.zkDeviceIp || '192.168.16.200'}
                onChange={e => onPatch({ zkDeviceIp: e.target.value })}
                placeholder="192.168.16.200"
                className="text-end font-mono"
              />
            )}
          </Field>
          <Field label="منفذ الاتصال (Port)">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                value={formSettings.zkDevicePort || 4370}
                onChange={e => onPatch({ zkDevicePort: Number(e.target.value) })}
                className="text-center font-mono"
              />
            )}
          </Field>
          <Button variant="soft" icon={RefreshCw} loading={testingConnection} onClick={onTest}>
            فحص الجهاز
          </Button>
        </div>
        <p className="text-[11px] text-ink-muted">
          يقوم التطبيق بالاتصال مباشرة بجهاز البصمة عبر منفذ Ethernet دون الحاجة لفتح برامج وسيطة، ويسحب البيانات الحية
          بدقة وسرعة فائقة.
        </p>
      </div>
    )}

    {formSettings.zkConnectionMode === 'file' && (
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
        <Field
          label="مسار ملف قاعدة بيانات البصمة على القرص المحلي أو الشبكة"
          hint={
            <>
              المسار الافتراضي:{' '}
              <code dir="ltr" className="rounded bg-surface-muted px-1 py-0.5 font-mono">
                K:\shams\55\ZKTeco\att2000.mdb
              </code>
            </>
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              dir="ltr"
              aria-describedby={describedBy}
              value={formSettings.zktecoDbPath}
              onChange={e => onPatch({ zktecoDbPath: e.target.value })}
              className="text-end font-mono"
            />
          )}
        </Field>
        <Button variant="secondary" icon={RefreshCw} loading={testingConnection} onClick={onTest} className="sm:mb-6">
          فحص الملف
        </Button>
      </div>
    )}

    {testResult && (
      <div
        role="status"
        className={`rounded-control p-3.5 text-xs ${
          testResult.success ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'
        }`}
      >
        <div className="flex items-center gap-2 font-bold">
          {testResult.success ? (
            <>
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              الاتصال بجهاز ZKTeco ناجح 100%
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4" aria-hidden />
              تعذر الاتصال بجهاز البصمة
            </>
          )}
        </div>
        {testResult.success ? (
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-current/15 pt-2 sm:grid-cols-4">
            {testResult.productCode && (
              <div>
                <dt>موديل الجهاز</dt>
                <dd className="font-mono font-bold">{testResult.productCode}</dd>
              </div>
            )}
            {testResult.serialNumber && (
              <div>
                <dt>الرقم التسلسلي</dt>
                <dd className="font-mono font-bold">{testResult.serialNumber}</dd>
              </div>
            )}
            <div>
              <dt>الموظفون المسجلون</dt>
              <dd className="font-bold tabular-nums">{testResult.userCount}</dd>
            </div>
            <div>
              <dt>حركات البصمة</dt>
              <dd className="font-bold tabular-nums">{testResult.logCount}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-1">{testResult.error}</p>
        )}
      </div>
    )}

    <div className="flex flex-col justify-between gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center">
      <div>
        <div className="text-xs font-bold text-ink">مطابقة الموظفين النشطين مع الجهاز الفعلي</div>
        <div className="text-[11px] text-ink-muted">
          الاحتفاظ بالموظفين المسجلين في جهاز البصمة فقط، وتنظيف الموظفين القدامى المحذوفين
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          icon={ShieldCheck}
          onClick={onMatchActive}
          disabled={isSyncing}
          className="text-danger-ink hover:text-danger-ink"
        >
          مطابقة الموظفين النشطين
        </Button>
        <Button icon={RefreshCw} onClick={onFullSync} loading={isSyncing}>
          سحب البصمات الآن
        </Button>
      </div>
    </div>

    <div className="space-y-1 rounded-control bg-info-soft p-3 text-xs text-info-ink">
      <div className="flex items-center gap-1.5 font-bold">
        <Clock className="h-4 w-4" aria-hidden />
        المزامنة التلقائية المجدولة:
      </div>
      <p className="text-[11px]">
        يقوم النظام بمزامنة الحركات آلياً في الخلفية مباشرة من عنوان الجهاز{' '}
        <code dir="ltr" className="rounded bg-surface-card/60 px-1 py-0.5 font-mono font-bold">
          192.168.16.200
        </code>{' '}
        عند بداية الدوام ونهايته لتسجيل أوقات الحضور والانصراف اللحظية.
      </p>
    </div>
  </Card>
);
