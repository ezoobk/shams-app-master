import React, { useState } from 'react';
import { Copy, Download, KeyRound, Laptop, Power, X } from 'lucide-react';
import { createPairingCode, downloadAgentInstaller, stopFingerprintAgent, type FingerprintSetupData } from '../../../../api/agentApi';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useToast } from '../../../../context/ToastContext';

export interface PairingCode {
  code: string;
  expiresAt: string;
}

interface AgentCardProps {
  setup: FingerprintSetupData;
  pairing: PairingCode | null;
  onPairingChange: (pairing: PairingCode | null) => void;
  onChanged: () => void;
}

const when = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' }) : 'لم يحدث بعد';

const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
  <li className="flex gap-3">
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink">{n}</span>
    <div className="min-w-0 flex-1 space-y-2 pt-0.5">
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      <div className="space-y-2 text-sm text-ink-muted">{children}</div>
    </div>
  </li>
);

/** The program that carries the punches: its state, or the three steps that link it. */
export const AgentCard: React.FC<AgentCardProps> = ({ setup, pairing, onPairingChange, onChanged }) => {
  const { agent, installerSize } = setup;
  const confirm = useConfirm();
  const toast = useToast();
  const [relinking, setRelinking] = useState(false);
  const [busy, setBusy] = useState<'download' | 'code' | 'stop' | null>(null);
  const showSteps = !agent || relinking || pairing !== null;

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<{ success: boolean; error?: string }>) => {
    setBusy(kind);
    const res = await work();
    setBusy(null);
    if (!res.success) toast.error(res.error || 'تعذر إتمام الطلب.');
    return res.success;
  };

  const newCode = () =>
    run('code', async () => {
      const res = await createPairingCode();
      if (res.success && res.data) onPairingChange(res.data);
      return res;
    });

  const stop = async () => {
    const ok = await confirm({
      title: 'إيقاف الوسيط',
      message: 'سيتوقف وصول البصمات إلى الموقع حتى تربط كمبيوتر من جديد. البصمات المحفوظة تبقى كما هي.',
      confirmLabel: 'إيقاف الوسيط',
      variant: 'danger',
    });
    if (ok && (await run('stop', stopFingerprintAgent))) onChanged();
  };

  return (
    <Card as="section">
      <CardHeader
        icon={Laptop}
        title="الوسيط"
        description="برنامج على كمبيوتر في شركتك يقرأ أجهزة البصمة ويرسل الحركات إلى ضُحى."
        actions={
          agent && (
            <Badge tone={agent.isConnected ? 'success' : agent.lastHeartbeatAt ? 'warning' : 'neutral'} dot>
              {agent.isConnected ? 'متصل' : agent.lastHeartbeatAt ? 'غير متصل' : 'بانتظار أول اتصال'}
            </Badge>
          )
        }
      />

      {agent && (
        <div className="space-y-4">
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">الكمبيوتر</dt>
              <dd className="font-bold text-ink">
                <bdi>{agent.hostName || 'غير معروف'}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">شبكته</dt>
              <dd className="font-mono text-ink">
                <bdi dir="ltr">{agent.networks.join(' , ') || '—'}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">آخر اتصال بالموقع</dt>
              <dd className="text-ink">{when(agent.lastHeartbeatAt)}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">آخر بصمات أرسلها</dt>
              <dd className="text-ink">{when(agent.lastSyncAt)}</dd>
            </div>
          </dl>
          {!agent.isConnected && agent.lastHeartbeatAt && (
            <p className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning-ink">
              تأكد أن الكمبيوتر يعمل ومتصل بالإنترنت. البصمات تبقى في الجهاز وتصل عند عودة الاتصال.
            </p>
          )}
          {!showSteps && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={KeyRound} onClick={() => setRelinking(true)}>
                تغيير المفتاح أو الكمبيوتر
              </Button>
              <Button variant="ghost" icon={Power} loading={busy === 'stop'} onClick={() => void stop()} className="text-danger-ink hover:text-danger-ink">
                إيقاف الوسيط
              </Button>
            </div>
          )}
        </div>
      )}

      {showSteps && (
        <div className={agent ? 'mt-5 border-t border-border-subtle pt-5' : ''}>
          {agent && (
            <div className="mb-4 flex items-start justify-between gap-3">
              <p className="text-sm text-ink-muted">
                الربط الجديد يصدر مفتاحاً جديداً ويوقف الوسيط الحالي فوراً. لتغيير المفتاح على الكمبيوتر نفسه، ابدأ من الخطوة الثانية.
              </p>
              <IconButton
                icon={X}
                size="sm"
                label="إلغاء الربط الجديد"
                onClick={() => {
                  setRelinking(false);
                  onPairingChange(null);
                }}
              />
            </div>
          )}
          <ol className="space-y-5">
            <Step n={1} title="نزّل ملف التثبيت">
              <p>على كمبيوتر ويندوز في نفس شبكة جهاز البصمة، يبقى مفتوحاً ومتصلاً بالإنترنت.</p>
              <Button
                icon={Download}
                variant={pairing ? 'secondary' : 'primary'}
                loading={busy === 'download'}
                disabled={installerSize === null}
                onClick={() => void run('download', downloadAgentInstaller)}
              >
                تنزيل{installerSize !== null && ` (${Math.round(installerSize / 1048576)} ميجابايت)`}
              </Button>
              {installerSize === null && <p className="text-warning-ink">ملف التثبيت غير متاح على الموقع حالياً. تواصل مع الدعم.</p>}
            </Step>
            <Step n={2} title="افتح الملف ووافق على إذن ويندوز">
              <p>يحتاج التثبيت إلى صلاحية مدير الكمبيوتر. إذا ظهر تنبيه حماية ويندوز، اختر «مزيد من المعلومات» ثم «التشغيل على أي حال».</p>
            </Step>
            <Step n={3} title="اكتب رمز الربط في صفحة التثبيت">
              {pairing ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <output dir="ltr" className="select-all rounded-control bg-surface-muted px-4 py-2 font-mono text-2xl font-bold tracking-widest text-ink">
                      {pairing.code}
                    </output>
                    <IconButton
                      icon={Copy}
                      label="نسخ الرمز"
                      onClick={() =>
                        void navigator.clipboard.writeText(pairing.code).then(
                          () => toast.success('نُسخ الرمز'),
                          () => toast.error('تعذر النسخ. اكتب الرمز يدوياً.')
                        )
                      }
                    />
                  </div>
                  <p>
                    يعمل مرة واحدة حتى الساعة{' '}
                    {new Date(pairing.expiresAt).toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' })}. تتحدث هذه الصفحة وحدها عند نجاح الربط.
                  </p>
                  <Button variant="ghost" size="sm" loading={busy === 'code'} onClick={() => void newCode()}>
                    رمز جديد
                  </Button>
                </div>
              ) : (
                <Button variant="secondary" icon={KeyRound} loading={busy === 'code'} onClick={() => void newCode()}>
                  إنشاء رمز ربط
                </Button>
              )}
            </Step>
          </ol>
        </div>
      )}
    </Card>
  );
};
