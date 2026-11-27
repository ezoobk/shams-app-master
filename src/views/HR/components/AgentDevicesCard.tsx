import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Plus,
  KeyRound,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  Wifi,
  WifiOff,
  Loader2,
  X,
} from 'lucide-react';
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
    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Cpu className="w-5 h-5 text-indigo-600" />
            وكيل البصمة السحابي المحلي (Shams Local Agent)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            إدارة مفاتيح الربط الآمن للوكيل المحلي المثبّت داخل المصنع لمزامنة أجهزة ZKTeco سحابياً.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAgents()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث الحالة
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {issuedKeyBanner && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-black text-amber-950">
                  تم إصدار مفتاح الوكيل لمرة واحدة ({issuedKeyBanner.deviceName})
                </div>
                <p className="text-xs font-bold text-amber-800 mt-0.5">
                  تحذير أمني: انسخ هذا المفتاح الآن وضعه في ملف إعدادات الوكيل المحلي؛ لن يمكن عرضه مرة أخرى بعد إغلاق هذه البطاقة.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIssuedKeyBanner(null)}
              className="p-1 text-amber-700 hover:bg-amber-200/60 rounded-lg"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 bg-white border border-amber-300 rounded-xl px-3 py-2" dir="ltr">
            <code className="flex-1 font-mono text-xs font-black text-slate-900 select-all break-all">
              {issuedKeyBanner.apiKey}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyKey(issuedKeyBanner.apiKey)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-bold shrink-0"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey ? 'تم النسخ' : 'نسخ المفتاح'}
            </button>
          </div>
        </div>
      )}

      {/* Register new local agent */}
      <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="اسم الجهاز (مثال: بوابة المصنع الرئيسية) *"
          className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-indigo-500"
          required
        />
        <input
          type="text"
          value={deviceIp}
          onChange={(e) => setDeviceIp(e.target.value)}
          placeholder="IP الجهاز (اختياري)"
          dir="ltr"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={serialNumber}
            onChange={(e) => setSerialNumber(e.target.value)}
            placeholder="Serial (اختياري)"
            dir="ltr"
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-bold shrink-0 shadow-xs"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            إنشاء
          </button>
        </div>
      </form>

      {/* Registered Agent Devices */}
      {agents.length === 0 ? (
        <div className="text-center py-6 rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
          لا توجد أجهزة وكيل مسجلة حتى الآن. أضف جهازاً أعلاه لتوليد مفتاح الربط السحابي.
        </div>
      ) : (
        <div className="space-y-2.5">
          {agents.map((ag) => (
            <div
              key={ag.id}
              className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-sm text-slate-900">{ag.name}</span>
                  {ag.isConnected ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold">
                      <Wifi className="w-3 h-3" />
                      متصل
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold">
                      <WifiOff className="w-3 h-3" />
                      منقطع
                    </span>
                  )}
                  <span className="font-mono text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded" dir="ltr">
                    {ag.apiKeyPrefix}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-0.5">
                  <span>آخر نبضة: {formatDateTimeAr(ag.lastHeartbeatAt)}</span>
                  <span>آخر مزامنة: {formatDateTimeAr(ag.lastSyncAt)}</span>
                  {ag.deviceIp && <span dir="ltr">IP: {ag.deviceIp}</span>}
                  {ag.lastSyncCount > 0 && <span>آخر دفعة: {ag.lastSyncCount} حركة</span>}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRotate(ag)}
                  disabled={busyId === ag.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  تدوير المفتاح
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(ag)}
                  disabled={busyId === ag.id}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1.5 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  إلغاء وحذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
