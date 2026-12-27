import React, { useState } from 'react';
import { useHR } from '../../../context/HRContext';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { Check, Save, Settings } from 'lucide-react';
import { zkTestConnection } from '../../../api/client';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { ZkConnectionCard, type ZKTestResult } from './components/ZkConnectionCard';
import type { HRSettings } from '../../../types';

/** Desktop app only: its own server reads the device directly. */
export const DirectZkSettings: React.FC = () => {
  const {
    hrSettings,
    setHrSettings,
    triggerSync,
    isSyncing
  } = useHR();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [formSettings, setFormSettings] = useState({
    zkConnectionMode: hrSettings.zkConnectionMode || 'direct',
    zkDeviceIp: hrSettings.zkDeviceIp || '',
    zkDevicePort: hrSettings.zkDevicePort || 4370,
    ...hrSettings
  });
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<ZKTestResult | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Test ZKTeco connection (direct device or file)
  const handleTest = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const mode = formSettings.zkConnectionMode || 'direct';
      const res = await zkTestConnection({
        mode,
        ip: formSettings.zkDeviceIp || '',
        port: formSettings.zkDevicePort || 4370,
        path: formSettings.zktecoDbPath
      });
      const payload = res.data;
      setTestResult({
        success: res.success,
        error: res.error,
        productCode: typeof res.productCode === 'string' ? res.productCode : (typeof payload?.productCode === 'string' ? payload.productCode : undefined),
        serialNumber: typeof res.serialNumber === 'string' ? res.serialNumber : (typeof payload?.serialNumber === 'string' ? payload.serialNumber : undefined),
        userCount: typeof res.userCount === 'number' ? res.userCount : (typeof payload?.userCount === 'number' ? payload.userCount : undefined),
        logCount: typeof res.logCount === 'number' ? res.logCount : (typeof payload?.logCount === 'number' ? payload.logCount : undefined),
      });
    } catch (e: unknown) {
      setTestResult({ success: false, error: e instanceof Error ? e.message : String(e) });
    } finally {
      setTestingConnection(false);
    }
  };

  // Full historic punch logs sync
  const handleFullSync = async () => {
    const ok = await confirm({
      title: 'مزامنة سجلات البصمات',
      message: 'هل تريد إجراء مزامنة لجميع سجلات البصمات من الجهاز؟ لن يتم المساس ببيانات الموظفين.',
      confirmLabel: 'بدء المزامنة',
      variant: 'primary',
    });
    if (!ok) return;
    const res = await triggerSync({ fullSync: true, logsOnly: true });
    if (res.success) {
      toast.success(`تمت مزامنة البصمات بنجاح! تم استيراد (${res.insertedLogsCount || 0}) حركة بصمة جديدة.`);
    } else {
      toast.error(`فشلت المزامنة: ${res.error}`);
    }
  };

  // Match active employees with physical device
  const handleMatchActive = async () => {
    const ip = formSettings.zkDeviceIp || '';
    const ok = await confirm({
      title: 'مطابقة الموظفين مع جهاز البصمة',
      message:
        `هل تريد مطابقة الموظفين مع جهاز البصمة (${ip})؟\n\n` +
        `سيتم استيراد الموظفين النشطين في الجهاز فقط، وحذف الموظفين القدامى غير المسجلين في الجهاز من المنظومة.`,
      confirmLabel: 'بدء المطابقة',
      variant: 'danger',
    });
    if (!ok) return;

    const res = await triggerSync({ matchActiveOnly: true, purgeMissing: true });
    if (res.success) {
      toast.success(
        `تمت المطابقة بنجاح!\n` +
        `• الموظفون النشطون في الجهاز: ${res.activeUsersCount || res.totalUsers}\n` +
        `• الموظفون القدامى الذين تم حذفهم: ${res.purgedUsersCount || 0}`,
        6000
      );
    } else {
      toast.error(`تعذرت المطابقة: ${res.error}`);
    }
  };

  // Save settings
  const handleSave = async () => {
    await setHrSettings({
      ...hrSettings,
      zkConnectionMode: formSettings.zkConnectionMode,
      zkDeviceIp: formSettings.zkDeviceIp,
      zkDevicePort: formSettings.zkDevicePort,
      zktecoDbPath: formSettings.zktecoDbPath,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const patchSettings = (patch: Partial<HRSettings>) => setFormSettings({ ...formSettings, ...patch });
  const canEdit = hasPermission('hr', 'edit');

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="إعدادات البصمة"
        subtitle="تهيئة الاتصال المباشر بجهاز البصمة (Ethernet) أو قاعدة بياناته"
        icon={Settings}
        actions={
          canEdit && (
            <Button icon={savedSuccess ? Check : Save} onClick={handleSave}>
              {savedSuccess ? 'تم الحفظ!' : 'حفظ الإعدادات'}
            </Button>
          )
        }
      />

      <ZkConnectionCard
        formSettings={formSettings}
        onPatch={patchSettings}
        testingConnection={testingConnection}
        testResult={testResult}
        isSyncing={isSyncing}
        onTest={handleTest}
        onMatchActive={handleMatchActive}
        onFullSync={handleFullSync}
      />

    </div>
  );
};
