import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Cpu, KeyRound, Plus, RefreshCw, Trash2, Wifi, WifiOff, X } from 'lucide-react';
import { Card, CardHeader } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button, IconButton } from '../../../components/ui/Button';
import { Field, Input } from '../../../components/ui/Field';
import { EmptyState } from '../../../components/ui/EmptyState';
import { useAuth } from '../../../context/AuthContext';
import { useSubscription } from '../../../context/SubscriptionContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { useToast } from '../../../context/ToastContext';
import {
  createAgentDevice,
  deleteAgentDevice,
  fetchAgentDevices,
  rotateAgentDeviceKey,
  type AgentDeviceView,
} from '../../../api/agentApi';

function formatDateTimeAr(iso: string | null): string {
  if (!iso) return 'لم يتصل بعد';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('ar-LY');
}

export const AgentDevicesCard: React.FC = () => {
  const { currentUser } = useAuth();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const confirm = useConfirm();
  const toast = useToast();

  const isAdmin = currentUser?.role === 'admin';
  const zktecoAllowed = !subLoading && hasFeature('zkteco');

  const [agents, setAgents] = useState<AgentDeviceView[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [deviceIp, setDeviceIp] = useState('192.168.16.200');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [issuedKeyBanner, setIssuedKeyBanner] = useState<{
    deviceName: string;
    apiKey: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAgents = useCallback(async () => {
    if (!isAdmin || !zktecoAllowed) return;
    setLoading(true);
    const res = await fetchAgentDevices();
    if (res.success && Array.isArray(res.data)) {
      setAgents(res.data);
      setErrorMsg(null);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
    setLoading(false);
  }, [isAdmin, zktecoAllowed]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  if (!isAdmin) {
    return null;
  }

  const handleCopyKey = async (rawKey: string) => {
    try {
      await navigator.clipboard.writeText(rawKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('يرجى إدخال اسم الموقع أو الجهاز أولاً.');
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await createAgentDevice({
        name: name.trim(),
        serialNumber: serialNumber.trim() || undefined,
        deviceIp: deviceIp.trim() || undefined,
      });
      if (!res.success || !res.data) {
        setErrorMsg(res.error || 'تعذر تسجيل وكيل البصمة.');
        return;
      }
      setName('');
      setSerialNumber('');
      setIssuedKeyBanner({ deviceName: res.data.device.name, apiKey: res.data.apiKey });
      await loadAgents();
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async (agent: AgentDeviceView) => {
    const ok = await confirm({
      title: 'تدوير مفتاح الوكيل',
      message: `هل تريد تدوير مفتاح الوكيل "${agent.name}"؟\nسيتوقف المفتاح القديم عن العمل فوراً ولن يعود قادراً على إرسال البصمات.`,
      confirmLabel: 'تدوير المفتاح',
      variant: 'danger',
    });
    if (!ok) {
      return;
    }
    setBusyId(agent.id);
    setErrorMsg(null);
    try {
      const res = await rotateAgentDeviceKey(agent.id);
      if (!res.success || !res.data) {
        setErrorMsg(res.error || 'فشل تدوير مفتاح الوكيل.');
        return;
      }
      setIssuedKeyBanner({ deviceName: res.data.device.name, apiKey: res.data.apiKey });
      toast.success('تم تدوير مفتاح الوكيل بنجاح');
      await loadAgents();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (agent: AgentDeviceView) => {
    const ok = await confirm({
      title: 'حذف جهاز البصمة',
      message: `هل تريد حذف الوكيل "${agent.name}" نهائياً؟\nلن تتأثر سجلات الحضور المرفوعة مسبقاً، لكن الوكيل المحلي سيفقد الصلاحية فوراً.`,
      confirmLabel: 'حذف الوكيل',
      variant: 'danger',
    });
    if (!ok) {
      return;
    }
    setBusyId(agent.id);
    setErrorMsg(null);
    try {
      const res = await deleteAgentDevice(agent.id, 'delete');
      if (!res.success) {
        setErrorMsg(res.error || 'فشل حذف جهاز الوكيل.');
        return;
      }
      toast.success('تم حذف الوكيل بنجاح');
      await loadAgents();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card as="section" className="space-y-5">
      <CardHeader
        icon={Cpu}
        title="وكيل البصمة السحابي المحلي (Local Agent)"
        description="إدارة مفاتيح الربط الآمن للوكيل المحلي المثبّت داخل المصنع لمزامنة أجهزة ZKTeco سحابياً."
        className="!mb-0"
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={() => void loadAgents()}>
            تحديث الحالة
          </Button>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-control bg-danger-soft px-3.5 py-2.5 text-xs font-bold text-danger-ink"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {errorMsg}
        </div>
      )}

      {issuedKeyBanner && (
        <div role="status" className="space-y-3 rounded-control border border-warning-ink/40 bg-warning-soft p-4 text-warning-ink">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <div>
                <div className="text-sm font-black">تم إصدار مفتاح الوكيل لمرة واحدة ({issuedKeyBanner.deviceName})</div>
                <p className="mt-0.5 text-xs font-bold">
                  تحذير أمني: انسخ هذا المفتاح الآن وضعه في ملف إعدادات الوكيل المحلي؛ لن يمكن عرضه مرة أخرى بعد إغلاق هذه
                  البطاقة.
                </p>
              </div>
            </div>
            <IconButton icon={X} size="sm" label="إغلاق" onClick={() => setIssuedKeyBanner(null)} />
          </div>

          <div className="flex items-center gap-2 rounded-control border border-border-subtle bg-surface-card px-3 py-2" dir="ltr">
            <code className="flex-1 select-all break-all font-mono text-xs font-black text-ink">{issuedKeyBanner.apiKey}</code>
            <Button
              size="sm"
              icon={copiedKey ? Check : Copy}
              onClick={() => void handleCopyKey(issuedKeyBanner.apiKey)}
              className="shrink-0"
            >
              {copiedKey ? 'تم النسخ' : 'نسخ المفتاح'}
            </Button>
          </div>
        </div>
      )}

      <form
        onSubmit={e => void handleCreate(e)}
        className="grid grid-cols-1 items-end gap-3 rounded-control bg-surface-muted p-3.5 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <Field label="اسم الجهاز" required>
          {({ id }) => (
            <Input
              id={id}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="مثال: بوابة المصنع الرئيسية"
              required
            />
          )}
        </Field>
        <Field label="IP الجهاز (اختياري)">
          {({ id }) => (
            <Input
              id={id}
              dir="ltr"
              value={deviceIp}
              onChange={e => setDeviceIp(e.target.value)}
              className="text-end font-mono"
            />
          )}
        </Field>
        <Field label="Serial (اختياري)">
          {({ id }) => (
            <Input
              id={id}
              dir="ltr"
              value={serialNumber}
              onChange={e => setSerialNumber(e.target.value)}
              className="text-end font-mono"
            />
          )}
        </Field>
        <Button type="submit" icon={Plus} loading={creating}>
          إنشاء
        </Button>
      </form>

      {agents.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="لا توجد أجهزة وكيل مسجلة حتى الآن"
          description="أضف جهازاً أعلاه لتوليد مفتاح الربط السحابي."
          className="!py-8"
        />
      ) : (
        <ul className="space-y-2">
          {agents.map(ag => (
            <li
              key={ag.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border-subtle p-3.5"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-ink">{ag.name}</span>
                  {ag.isConnected ? (
                    <Badge tone="success">
                      <Wifi className="h-3 w-3" aria-hidden />
                      متصل
                    </Badge>
                  ) : (
                    <Badge tone="neutral">
                      <WifiOff className="h-3 w-3" aria-hidden />
                      منقطع
                    </Badge>
                  )}
                  <Badge tone="neutral">
                    <span dir="ltr" className="font-mono">
                      {ag.apiKeyPrefix}
                    </span>
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-ink-muted">
                  <span>آخر نبضة: {formatDateTimeAr(ag.lastHeartbeatAt)}</span>
                  <span>آخر مزامنة: {formatDateTimeAr(ag.lastSyncAt)}</span>
                  {ag.deviceIp && (
                    <span>
                      IP: <span dir="ltr" className="font-mono">{ag.deviceIp}</span>
                    </span>
                  )}
                  {ag.lastSyncCount > 0 && <span>آخر دفعة: {ag.lastSyncCount} حركة</span>}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={KeyRound}
                  onClick={() => void handleRotate(ag)}
                  disabled={busyId === ag.id}
                >
                  تدوير المفتاح
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Trash2}
                  onClick={() => void handleDelete(ag)}
                  disabled={busyId === ag.id}
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                >
                  إلغاء وحذف
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
