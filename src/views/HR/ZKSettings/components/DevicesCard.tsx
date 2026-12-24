import React, { useState } from 'react';
import { Fingerprint, Pencil, Plug, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  deleteFingerprintDevice,
  runDeviceCommand,
  type FingerprintAgent,
  type FingerprintDevice,
} from '../../../../api/agentApi';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useToast } from '../../../../context/ToastContext';
import { DeviceFormModal } from './DeviceFormModal';

interface DevicesCardProps {
  devices: FingerprintDevice[];
  agent: FingerprintAgent | null;
  onChanged: () => void;
}

const when = (iso: string): string => new Date(iso).toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' });

function deviceState(device: FingerprintDevice): { tone: BadgeTone; label: string } {
  if (device.lastErrorCode) return { tone: 'danger', label: 'لا يُقرأ' };
  return device.lastOkAt ? { tone: 'success', label: 'يعمل' } : { tone: 'neutral', label: 'لم يُجرّب بعد' };
}

/** The agent works but the device is out of its reach: almost always the wrong network. */
const NetworkHint: React.FC<{ agent: FingerprintAgent }> = ({ agent }) => (
  <p className="mt-1">
    الوسيط مثبّت على «<bdi>{agent.hostName || 'كمبيوتر'}</bdi>» في الشبكة{' '}
    <bdi dir="ltr" className="font-mono">
      {agent.networks.join(' , ') || '—'}
    </bdi>
    . ثبّته على كمبيوتر في نفس شبكة جهاز البصمة، وتأكد أن الجهاز يعمل وأن عنوانه صحيح.
  </p>
);

export const DevicesCard: React.FC<DevicesCardProps> = ({ devices, agent, onChanged }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [form, setForm] = useState<{ device: FingerprintDevice | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const act = async (id: string, work: () => Promise<{ success: boolean; error?: string }>) => {
    setBusyId(id);
    const res = await work();
    setBusyId(null);
    if (!res.success) toast.error(res.error || 'تعذر إتمام الطلب.');
    onChanged();
  };

  const remove = async (device: FingerprintDevice) => {
    const ok = await confirm({
      title: 'حذف جهاز البصمة',
      message: `حذف «${device.name}» من القائمة؟ يتوقف سحب بصماته، وتبقى الحركات المحفوظة كما هي.`,
      confirmLabel: 'حذف الجهاز',
      variant: 'danger',
    });
    if (ok) await act(device.id, () => deleteFingerprintDevice(device.id));
  };

  const addButton = (
    <Button icon={Plus} size="sm" onClick={() => setForm({ device: null })}>
      إضافة جهاز
    </Button>
  );

  return (
    <Card as="section">
      <CardHeader
        icon={Fingerprint}
        title="أجهزة البصمة"
        description="أجهزة ZKTeco في شبكة الشركة. يقرأها الوسيط كل خمس دقائق."
        actions={devices.length > 0 && addButton}
      />

      {devices.length === 0 ? (
        <EmptyState icon={Fingerprint} title="لا توجد أجهزة بعد" description="أضف الجهاز بعنوانه في شبكة الشركة." action={addButton} className="!py-8" />
      ) : (
        <ul className="divide-y divide-border-subtle">
          {devices.map((device) => {
            const state = deviceState(device);
            const { command } = device;
            const waiting = Boolean(command && !command.doneAt);
            const unreachable = device.lastErrorCode === 'UNREACHABLE' || device.lastErrorCode === 'TIMEOUT';
            return (
              <li key={device.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-ink">{device.name}</h3>
                      <Badge tone={state.tone} dot>
                        {state.label}
                      </Badge>
                    </div>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
                      <bdi dir="ltr" className="font-mono">
                        {device.ip}:{device.port}
                      </bdi>
                      {device.model && <bdi>{device.model}</bdi>}
                      {device.logCount !== null && <span>{device.logCount.toLocaleString('en-US')} بصمة في الجهاز</span>}
                      {device.lastPunchAt && <span>آخر بصمة: {when(device.lastPunchAt)}</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Plug}
                      disabled={waiting || busyId === device.id}
                      onClick={() => void act(device.id, () => runDeviceCommand(device.id, 'test'))}
                    >
                      اختبار الاتصال
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={RefreshCw}
                      disabled={waiting || busyId === device.id}
                      onClick={() => void act(device.id, () => runDeviceCommand(device.id, 'pull'))}
                    >
                      سحب الآن
                    </Button>
                    <IconButton icon={Pencil} size="sm" label={`تعديل ${device.name}`} onClick={() => setForm({ device })} />
                    <IconButton icon={Trash2} size="sm" label={`حذف ${device.name}`} onClick={() => void remove(device)} />
                  </div>
                </div>

                <div role="status" className="text-sm empty:hidden">
                  {waiting ? (
                    <p className="flex items-center gap-2 rounded-control bg-info-soft px-3 py-2 text-info-ink">
                      <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                      {command?.kind === 'test' ? 'بانتظار الوسيط ليختبر الجهاز' : 'بانتظار الوسيط ليسحب البصمات'}، خلال دقيقة تقريباً.
                    </p>
                  ) : device.lastError ? (
                    <div className="rounded-control bg-danger-soft px-3 py-2 text-danger-ink">
                      {device.lastError}
                      {device.lastErrorAt && ` (${when(device.lastErrorAt)})`}
                      {unreachable && agent && <NetworkHint agent={agent} />}
                    </div>
                  ) : command?.message ? (
                    <p className={`rounded-control px-3 py-2 ${command.ok ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'}`}>
                      {command.message}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && (
        <DeviceFormModal
          device={form.device}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            onChanged();
          }}
        />
      )}
    </Card>
  );
};
