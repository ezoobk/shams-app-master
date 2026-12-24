import React, { useState } from 'react';
import { saveFingerprintDevice, type FingerprintDevice } from '../../../../api/agentApi';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';

interface DeviceFormModalProps {
  /** null adds a new device. */
  device: FingerprintDevice | null;
  onClose: () => void;
  onSaved: () => void;
}

export const DeviceFormModal: React.FC<DeviceFormModalProps> = ({ device, onClose, onSaved }) => {
  const [name, setName] = useState(device?.name ?? '');
  const [ip, setIp] = useState(device?.ip ?? '');
  const [port, setPort] = useState(String(device?.port ?? 4370));
  const [commKey, setCommKey] = useState('');
  const [removeKey, setRemoveKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const res = await saveFingerprintDevice(device?.id ?? null, {
      name: name.trim(),
      ip: ip.trim(),
      port: Number(port),
      ...(removeKey ? { commKey: '' } : commKey ? { commKey } : {}),
    });
    setSaving(false);
    if (res.success) onSaved();
    else setError(res.error || 'تعذر حفظ الجهاز.');
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={device ? 'تعديل جهاز البصمة' : 'إضافة جهاز بصمة'}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="fingerprint-device-form" loading={saving}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="fingerprint-device-form" onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field label="اسم الجهاز" required>
          {({ id }) => (
            <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="مثال: بوابة المصنع" required />
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_7rem]">
          <Field label="عنوان الجهاز (IP)" hint="من شاشة الجهاز: القائمة، ثم الاتصال أو الشبكة." required>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                dir="ltr"
                inputMode="decimal"
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                placeholder="192.168.1.201"
                className="font-mono"
                required
              />
            )}
          </Field>
          <Field label="المنفذ">
            {({ id }) => (
              <Input id={id} dir="ltr" type="number" min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} className="font-mono" required />
            )}
          </Field>
        </div>
        <Field
          label="كلمة مرور الاتصال (Comm Key)"
          hint={
            device?.hasCommKey
              ? 'محفوظة ولا تُعرض. اترك الخانة فارغة للإبقاء عليها.'
              : 'أرقام فقط. اتركها فارغة إذا لم تُضبط على الجهاز.'
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              dir="ltr"
              type="password"
              autoComplete="new-password"
              inputMode="numeric"
              value={commKey}
              disabled={removeKey}
              onChange={(e) => setCommKey(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        {device?.hasCommKey && (
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={removeKey} onChange={(e) => setRemoveKey(e.target.checked)} className="h-4 w-4 accent-brand-primary" />
            الجهاز لم يعد له كلمة مرور
          </label>
        )}
        {error && (
          <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-ink">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
};
