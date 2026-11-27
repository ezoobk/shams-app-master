import React, { useState } from 'react';
import { CheckCircle2, HardDrive, Printer, Save, Wifi, XCircle } from 'lucide-react';
import {
  DEFAULT_LOCAL_PRINT_BRIDGE_URL,
  isLoopbackBridgeUrl,
  loadLocalPrintBridgeSettings,
  saveLocalPrintBridgeSettings,
  type LocalPrintBridgeSettings,
} from '../../api/printBridgeApi';

export const LocalPrintBridgeCard: React.FC = () => {
  const [config, setConfig] = useState<LocalPrintBridgeSettings>(() =>
    loadLocalPrintBridgeSettings()
  );
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const handleSave = () => {
    if (config.bridgeUrl && !isLoopbackBridgeUrl(config.bridgeUrl)) {
      setStatusMessage({
        type: 'error',
        text: 'عنوان الجسر يجب أن يشير إلى الجهاز المحلي فقط (127.0.0.1 أو localhost).',
      });
      return;
    }
    if (config.enabled && config.token.trim().length < 16) {
      setStatusMessage({
        type: 'error',
        text: 'عند تفعيل جسر الطباعة الصامتة يجب إدخال رمز مصادقة (Token) لا يقل عن 16 محرفاً.',
      });
      return;
    }
    const saved = saveLocalPrintBridgeSettings(config);
    setConfig(saved);
    setStatusMessage({
      type: 'success',
      text: 'تم حفظ إعدادات جسر الطباعة الحرارية (80mm) محلياً في المتصفح فقط.',
    });
  };

  const handlePing = async () => {
    setStatusMessage(null);
    if (!isLoopbackBridgeUrl(config.bridgeUrl)) {
      setStatusMessage({
        type: 'error',
        text: 'عنوان الجسر غير مسموح (يجب أن يكون 127.0.0.1 أو localhost).',
      });
      return;
    }
    setIsTesting(true);
    try {
      const target = config.bridgeUrl.trim().replace(/\/+$/, '') || DEFAULT_LOCAL_PRINT_BRIDGE_URL;
      const res = await fetch(`${target}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(2500),
      });
      if (!res.ok) {
        setStatusMessage({ type: 'error', text: `استجاب الجسر برمز غير متوقع (${res.status}).` });
        return;
      }
      setStatusMessage({
        type: 'success',
        text: 'الاتصال بجسر الطباعة المحلي (127.0.0.1) متاح وجاهز.',
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'جسر الطباعة المحلي غير مشغّل حالياً — سيعمل المتصفح تلقائياً كبديل للطباعة الحرارية.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="mt-4 bg-slate-50 p-4 border border-slate-200 rounded-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Printer className="w-5 h-5 text-indigo-600" />
          <div>
            <div className="font-bold text-slate-800 flex items-center gap-2">
              <span>جسر الطباعة الحرارية الصامتة (80mm POS Local Bridge)</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                <HardDrive className="w-3 h-3" />
                محفوظ محلياً على هذا الجهاز فقط
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              إعدادات نقطة الكاشير هذه لا تُرفع إلى السحابة ولا تُشارك مع باقي الفروع. عند تعذر الجسر يتم التحويل تلقائياً لطباعة المتصفح المعزولة (80mm).
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          تفعيل الجسر المحلي
        </label>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold ${
            statusMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
          عنوان الجسر المحلي (Loopback فقط)
          <input
            type="url"
            dir="ltr"
            value={config.bridgeUrl}
            onChange={(e) => setConfig({ ...config, bridgeUrl: e.target.value })}
            placeholder="http://127.0.0.1:19191"
            className="p-2 bg-white border border-slate-300 rounded text-sm text-left outline-none focus:border-indigo-500"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
          رمز المصادقة (`X-Shams-Print-Token`، &gt;= 16 محرفاً)
          <input
            type="password"
            dir="ltr"
            value={config.token}
            onChange={(e) => setConfig({ ...config, token: e.target.value })}
            placeholder="أدخل التوكن المحلي من agent/.env..."
            className="p-2 bg-white border border-slate-300 rounded text-sm text-left outline-none focus:border-indigo-500"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-bold text-slate-700">
          اسم الطابعة الحرارية (اختياري)
          <input
            type="text"
            dir="ltr"
            value={config.printerName}
            onChange={(e) => setConfig({ ...config, printerName: e.target.value })}
            placeholder="XP-80C"
            className="p-2 bg-white border border-slate-300 rounded text-sm text-left outline-none focus:border-indigo-500"
          />
        </label>
      </div>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={isTesting}
          onClick={() => void handlePing()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <Wifi className="w-3.5 h-3.5" />
          فحص الاتصال المحلي
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
        >
          <Save className="w-3.5 h-3.5" />
          حفظ على هذا الجهاز
        </button>
      </div>
    </div>
  );
};
