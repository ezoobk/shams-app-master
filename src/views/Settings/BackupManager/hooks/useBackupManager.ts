import { useCallback, useEffect, useState } from 'react';
import {
  createNewBackup,
  deleteBackupFile,
  exportBackupFile,
  fetchBackupsList,
  restoreBackupFile,
  saveBackupConfig,
} from '../../../../api/client';
import { logAudit } from '../../../../context/AuditLogContext';
import { useAuth } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useSubscription } from '../../../../context/SubscriptionContext';
import type { BackupConfig, BackupItem, BackupStatusMessage } from '../types';
import { DEFAULT_BACKUP_CONFIG } from '../types';
import { computeBackupStats, formatBackupDateParts } from '../utils/backupHelpers';
import { useBackupDestinationsAndCloud } from './useBackupDestinationsAndCloud';

export function useBackupManager() {
  const { hasPermission, currentUser } = useAuth();
  const { isReadOnly } = useSubscription();
  const confirm = useConfirm();

  const canManage = hasPermission('settings', 'manage');
  const canEdit = canManage && !isReadOnly;

  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [, setBackupFolder] = useState<string>('');
  const [config, setConfig] = useState<BackupConfig>({ ...DEFAULT_BACKUP_CONFIG });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<BackupStatusMessage | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState<boolean>(false);

  const showNotification = useCallback((type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 6000);
  }, []);

  const destAndCloud = useBackupDestinationsAndCloud({
    canEdit,
    config,
    setConfig,
    showNotification,
  });

  const { setGDriveConfig } = destAndCloud;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchBackupsList();
      if (res && res.success) {
        const rawData = res.data;
        const items = Array.isArray(rawData?.data)
          ? rawData.data
          : Array.isArray(rawData)
            ? rawData
            : [];
        setBackups(items);
        setBackupFolder(rawData?.backupFolder || '');
        const cfg = rawData?.config;
        if (cfg) {
          setConfig(cfg);
          if (cfg.googleDriveCloud) {
            setGDriveConfig(cfg.googleDriveCloud);
          }
        }
      }
    } catch (e: unknown) {
      console.error('Error fetching backups:', e);
    } finally {
      setIsLoading(false);
    }
  }, [setGDriveConfig]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateBackup = async () => {
    if (!canEdit) return;
    setIsCreating(true);
    try {
      const res = await createNewBackup('manual');
      const item = res.data;
      if (res.success && item && (item.fileName || item.id)) {
        let msg = `تم إنشاء النسخة الاحتياطية بنجاح (${item.sizeFormatted || ''})`;
        if (item.destinationsResults && item.destinationsResults.length > 1) {
          const succCount = item.destinationsResults.filter((d) => d.status === 'success').length;
          msg += ` وتم تكرارها في (${succCount} مسارات).`;
        }
        if (item.googleDriveUploadResult) {
          if (item.googleDriveUploadResult.success) {
            msg += ' وتم رفعها بنجاح إلى Google Drive.';
          } else {
            msg += ` (تنبيه Google Drive: ${item.googleDriveUploadResult.error || 'فشل الرفع'})`;
          }
        }
        showNotification('success', msg);
        logAudit({
          actionType: 'create',
          entityType: 'النسخ الاحتياطي',
          entityId: item.fileName,
          title: `إنشاء نسخة احتياطية: ${item.fileName}`,
          details: `الحجم: ${item.sizeFormatted || '--'} | عدد المسارات: ${(config.destinations || []).filter((d) => d.enabled).length}`,
        });
        await loadData();
      } else {
        showNotification('error', res.error || 'فشل إنشاء النسخة الاحتياطية.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showNotification('error', msg || 'حدث خطأ أثناء إنشاء النسخة الاحتياطية.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRestore = async (backup: BackupItem) => {
    if (!canEdit) return;
    const { dateLabel, timeLabel } = formatBackupDateParts(backup.createdAt);
    const confirmed = await confirm({
      title: 'استعادة نسخة احتياطية',
      message: `⚠️ تحذير أمني هام:\n\nأنت على وشك استعادة قاعدة البيانات من النسخة:\n${backup.fileName}\nبتاريخ: ${dateLabel} ${timeLabel}\n\nسيتم استبدال البيانات الحالية بالكامل ببيانات هذه النسخة.\n(سيقوم النظام تلقائياً بحفظ نسخة أمان من قاعدة البيانات الحالية قبل الاستبدال).\n\nهل تريد المتابعة بالتأكيد؟`,
      confirmLabel: 'تأكيد الاستعادة',
      variant: 'danger',
    });
    if (!confirmed) return;

    setIsRestoring(backup.fileName);
    try {
      const res = await restoreBackupFile(backup.fileName);
      if (res.success) {
        showNotification('success', 'تمت استعادة النسخة الاحتياطية بنجاح! سيتم إعادة تحميل الصفحة الآن...');
        logAudit({
          actionType: 'edit',
          entityType: 'النسخ الاحتياطي',
          entityId: backup.fileName,
          title: `استعادة قاعدة البيانات من نسخة احتياطية: ${backup.fileName}`,
          details: `تاريخ النسخة: ${dateLabel} ${timeLabel} | الحجم: ${backup.sizeFormatted}`,
        });
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        showNotification('error', res.error || 'فشلت عملية استعادة النسخة الاحتياطية.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showNotification('error', msg || 'حدث خطأ أثناء الاستعادة.');
    } finally {
      setIsRestoring(null);
    }
  };

  const handleDelete = async (fileName: string) => {
    if (!canEdit) return;
    const confirmed = await confirm({
      title: 'حذف النسخة الاحتياطية',
      message: `هل أنت متأكد من حذف ملف النسخة الاحتياطية:\n${fileName}؟`,
      confirmLabel: 'حذف الملف',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await deleteBackupFile(fileName);
      if (res.success) {
        showNotification('success', 'تم حذف ملف النسخة الاحتياطية بنجاح.');
        logAudit({
          actionType: 'delete',
          entityType: 'النسخ الاحتياطي',
          entityId: fileName,
          title: `حذف نسخة احتياطية: ${fileName}`,
          details: `تم الحذف بواسطة: ${currentUser?.displayName || 'المدير'}`,
        });
        await loadData();
      } else {
        showNotification('error', res.error || 'فشل حذف الملف.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showNotification('error', msg || 'حدث خطأ أثناء الحذف.');
    }
  };

  const handleExport = async (fileName: string) => {
    try {
      const res = await exportBackupFile(fileName);
      if (res.success) {
        showNotification(
          'success',
          res.filePath
            ? `تم تصدير النسخة بنجاح إلى: ${res.filePath}`
            : `بدأ تنزيل ملف النسخة الاحتياطية (${fileName}) بنجاح.`,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined;
      showNotification('error', msg || 'حدث خطأ أثناء التصدير.');
    }
  };

  const handleSaveSchedule = async () => {
    if (!canEdit) return;
    await saveBackupConfig(config);
    setShowScheduleModal(false);
    showNotification('success', 'تم حفظ إعدادات مواعيد النسخ التلقائي بنجاح.');
  };

  const stats = computeBackupStats(backups, config);

  return {
    canManage,
    canEdit,
    isReadOnly,
    backups,
    config,
    setConfig,
    isLoading,
    isCreating,
    isRestoring,
    statusMessage,
    setStatusMessage,
    stats,
    showScheduleModal,
    setShowScheduleModal,
    loadData,
    handleCreateBackup,
    handleRestore,
    handleDelete,
    handleExport,
    handleSaveSchedule,
    ...destAndCloud,
  };
}
