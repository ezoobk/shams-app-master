import type React from 'react';
import { useState } from 'react';
import {
  detectGoogleDriveFolders,
  saveBackupConfig,
  testBackupDestination,
  testGoogleDriveConfig,
} from '../../../../api/client';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useToast } from '../../../../context/ToastContext';
import type {
  BackupConfig,
  BackupDestination,
  BackupTestResult,
  GoogleDriveCloudConfig,
} from '../types';
import { DEFAULT_GDRIVE_CONFIG } from '../types';
import {
  normalizeGoogleDriveFolderPath,
  parseGoogleServiceAccountJson,
  upsertDestinationList,
} from '../utils/backupHelpers';

interface UseBackupDestinationsAndCloudParams {
  canEdit: boolean;
  config: BackupConfig;
  setConfig: React.Dispatch<React.SetStateAction<BackupConfig>>;
  showNotification: (type: 'success' | 'error', text: string) => void;
}

export function useBackupDestinationsAndCloud({
  canEdit,
  config,
  setConfig,
  showNotification,
}: UseBackupDestinationsAndCloudParams) {
  const toast = useToast();
  const confirm = useConfirm();

  const [showDestinationModal, setShowDestinationModal] = useState<boolean>(false);
  const [showGDriveModal, setShowGDriveModal] = useState<boolean>(false);

  const [editingDest, setEditingDest] = useState<Partial<BackupDestination>>({
    id: '',
    name: '',
    path: '',
    type: 'local',
    enabled: true,
  });
  const [testingDestPath, setTestingDestPath] = useState<string | null>(null);
  const [destTestResult, setDestTestResult] = useState<BackupTestResult | null>(null);

  const [gDriveConfig, setGDriveConfig] = useState<GoogleDriveCloudConfig>({ ...DEFAULT_GDRIVE_CONFIG });
  const [isTestingGDrive, setIsTestingGDrive] = useState<boolean>(false);
  const [gDriveTestResult, setGDriveTestResult] = useState<BackupTestResult | null>(null);

  const handleToggleDestination = async (destId: string, currentEnabled: boolean) => {
    if (!canEdit) return;
    const updated = (config.destinations || []).map((d) =>
      d.id === destId ? { ...d, enabled: !currentEnabled } : d,
    );
    setConfig((prev) => ({ ...prev, destinations: updated }));
    await saveBackupConfig({ destinations: updated });
  };

  const handleOpenAddDestination = () => {
    if (!canEdit) return;
    setEditingDest({ id: `dest-${Date.now()}`, name: '', path: '', type: 'local', enabled: true });
    setDestTestResult(null);
    setShowDestinationModal(true);
  };

  const handleTestDestination = async (folderPathToTest: string) => {
    if (!folderPathToTest) return;
    setTestingDestPath(folderPathToTest);
    setDestTestResult(null);
    try {
      const res = await testBackupDestination(folderPathToTest);
      if (res.success && (res.data?.accessible || res.accessible)) {
        setDestTestResult({ success: true, text: 'المسار متاح وقابل للكتابة بنجاح!' });
      } else {
        setDestTestResult({ success: false, text: res.error || 'المسار غير متاح أو لا توجد صلاحيات كتابة.' });
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : undefined;
      setDestTestResult({ success: false, text: msg || 'فشل فحص المسار.' });
    } finally {
      setTestingDestPath(null);
    }
  };

  const handleSaveDestination = async () => {
    if (!canEdit) return;
    if (!editingDest.name || !editingDest.path) {
      toast.warning('الرجاء إدخال اسم المسار ومسار المجلد.');
      return;
    }
    const updated = upsertDestinationList(config.destinations, editingDest);
    setConfig((prev) => ({ ...prev, destinations: updated }));
    setShowDestinationModal(false);
    await saveBackupConfig({ destinations: updated });
    showNotification('success', `تم حفظ المسار [${editingDest.name}] بنجاح.`);
  };

  const handleDeleteDestination = async (destId: string, destName: string) => {
    if (!canEdit) return;
    const ok = await confirm({
      title: 'إزالة مسار الحفظ',
      message: `هل أنت متأكد من إزالة المسار:\n[${destName}] من مسارات الحفظ؟`,
      confirmLabel: 'إزالة المسار',
      variant: 'danger',
    });
    if (!ok) return;
    const updated = (config.destinations || []).filter((d) => d.id !== destId);
    setConfig((prev) => ({ ...prev, destinations: updated }));
    await saveBackupConfig({ destinations: updated });
    showNotification('success', `تمت إزالة المسار [${destName}].`);
  };

  const handleDetectGoogleDrive = async () => {
    if (!canEdit) return;
    let detectedPath = normalizeGoogleDriveFolderPath([]);
    try {
      const res = await detectGoogleDriveFolders();
      detectedPath = normalizeGoogleDriveFolderPath(res.data);
    } catch {
      // Fallback to default path when auto-detection fails
    }
    setEditingDest({
      id: `dest-gdrive-${Date.now()}`,
      name:
        detectedPath === normalizeGoogleDriveFolderPath([])
          ? 'مجلد Google Drive للمزامنة'
          : 'سحابة Google Drive (مجلد المزامنة)',
      path: detectedPath,
      type: 'gdrive_folder',
      enabled: true,
    });
    setDestTestResult(null);
    setShowDestinationModal(true);
  };

  const handleTestGDrive = async () => {
    if (!gDriveConfig.serviceAccountEmail || !gDriveConfig.serviceAccountKey) {
      toast.warning('الرجاء إدخال بريد حساب الخدمة (Service Account Email) والمفتاح الخاص (Private Key).');
      return;
    }
    setIsTestingGDrive(true);
    setGDriveTestResult(null);
    try {
      const res = await testGoogleDriveConfig({
        email: gDriveConfig.serviceAccountEmail,
        key: gDriveConfig.serviceAccountKey,
        folderId: gDriveConfig.folderId,
      });
      if (res.success) {
        setGDriveTestResult({
          success: true,
          text: res.data?.message || 'تم الاتصال بحساب Google Drive بنجاح والتحقق من الصلاحيات!',
        });
      } else {
        setGDriveTestResult({ success: false, text: res.error || 'فشل الاتصال بحساب Google Drive.' });
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : undefined;
      setGDriveTestResult({ success: false, text: msg || 'حدث خطأ في الاتصال.' });
    } finally {
      setIsTestingGDrive(false);
    }
  };

  const handleSaveGDriveConfig = async () => {
    if (!canEdit) return;
    try {
      await saveBackupConfig({ googleDriveCloud: gDriveConfig });
      setConfig((prev) => ({ ...prev, googleDriveCloud: gDriveConfig }));
      setShowGDriveModal(false);
      showNotification('success', 'تم حفظ إعدادات الربط مع Google Drive بنجاح.');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      showNotification('error', msg);
    }
  };

  const handleJsonCredentialsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = parseGoogleServiceAccountJson(typeof ev.target?.result === 'string' ? ev.target.result : '');
      if (result.ok) {
        setGDriveConfig((prev) => ({
          ...prev,
          serviceAccountEmail: result.email,
          serviceAccountKey: result.privateKey,
          enabled: true,
        }));
        showNotification('success', 'تم استخراج بيانات الاعتماد من ملف JSON بنجاح.');
      } else if (result.reason === 'missing_fields') {
        toast.error('الملف المرفق ليس ملف Google Service Account JSON صالح (ينقصه client_email أو private_key).');
      } else {
        toast.error('ملف غير صالح أو تالف.');
      }
    };
    reader.readAsText(file);
  };

  return {
    showDestinationModal,
    setShowDestinationModal,
    showGDriveModal,
    setShowGDriveModal,
    editingDest,
    setEditingDest,
    testingDestPath,
    destTestResult,
    gDriveConfig,
    setGDriveConfig,
    isTestingGDrive,
    gDriveTestResult,
    handleToggleDestination,
    handleOpenAddDestination,
    handleTestDestination,
    handleSaveDestination,
    handleDeleteDestination,
    handleDetectGoogleDrive,
    handleTestGDrive,
    handleSaveGDriveConfig,
    handleJsonCredentialsUpload,
  };
}
