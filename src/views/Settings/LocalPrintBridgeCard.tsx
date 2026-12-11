import React, { useState } from 'react';
import { HardDrive, Printer, Save, Wifi } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { SettingBlock, StatusNote } from './SettingsParts';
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
    <SettingBlock
      title="جسر الطباعة الحرارية الصامتة (80mm POS Local Bridge)"
      icon={Printer}
      badge={
        <Badge tone="neutral">
          <HardDrive className="w-3 h-3" aria-hidden="true" />
          محفوظ محلياً على هذا الجهاز فقط
        </Badge>
      }
      description="إعدادات نقطة الكاشير هذه لا تُرفع إلى السحابة ولا تُشارك مع باقي الفروع. عند تعذر الجسر يتم التحويل تلقائياً لطباعة المتصفح المعزولة (80mm)."
      action={
        <label className="inline-flex items-center gap-2 h-9 rounded-control border border-border-subtle bg-surface-card px-3 text-xs font-semibold text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
            className="h-4 w-4 accent-brand-primary"
          />
          تفعيل الجسر المحلي
        </label>
      }
    >
      {statusMessage && (
        <StatusNote type={statusMessage.type === 'success' ? 'success' : 'warning'}>{statusMessage.text}</StatusNote>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="عنوان الجسر المحلي (Loopback فقط)">
          {({ id }) => (
            <Input
              id={id}
              type="url"
              dir="ltr"
              value={config.bridgeUrl}
              onChange={(e) => setConfig({ ...config, bridgeUrl: e.target.value })}
              placeholder="http://127.0.0.1:19191"
            />
          )}
        </Field>
        <Field label="رمز المصادقة (16 محرفاً على الأقل)" hint={<span dir="ltr">X-Shams-Print-Token</span>}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="password"
              dir="ltr"
              value={config.token}
              onChange={(e) => setConfig({ ...config, token: e.target.value })}
              placeholder="agent/.env"
            />
          )}
        </Field>
        <Field label="اسم الطابعة الحرارية (اختياري)">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              dir="ltr"
              value={config.printerName}
              onChange={(e) => setConfig({ ...config, printerName: e.target.value })}
              placeholder="XP-80C"
            />
          )}
        </Field>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" icon={Wifi} loading={isTesting} onClick={() => void handlePing()}>
          فحص الاتصال المحلي
        </Button>
        <Button size="sm" icon={Save} onClick={handleSave}>
          حفظ على هذا الجهاز
        </Button>
      </div>
    </SettingBlock>
  );
};
