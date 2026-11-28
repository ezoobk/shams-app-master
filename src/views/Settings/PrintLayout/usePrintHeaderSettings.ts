import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadStorageFiles } from '../../../api/storageApi';
import {
  resolvePrintHeaderConfig,
  sanitizePrintHeaderConfig,
} from '../../../components/print/printHeader';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { useI18n } from '../../../context/I18nContext';
import { useSettings } from '../../../context/SettingsContext';
import { useSubscription } from '../../../context/SubscriptionContext';
import { useToast } from '../../../context/ToastContext';
import type {
  PrintHeaderConfig,
  PrintHeaderItem,
  PrintHeaderItemType,
} from '../../../types/index';
import { processAttachmentFile } from '../../../utils/imageCompression';

export type PrintLayoutSaveStatus = 'idle' | 'saving' | 'saved';

export function usePrintHeaderSettings() {
  const { appSettings, setAppSettings } = useSettings();
  const authCtx = useAuth();
  const { isReadOnly } = useSubscription();
  const confirm = useConfirm();
  const toast = useToast();
  const { t } = useI18n();

  const tenantProfile = authCtx?.tenantProfile ?? null;
  const canManage = Boolean(authCtx?.hasPermission('settings', 'manage')) && !isReadOnly;

  const [draft, setDraft] = useState<PrintHeaderConfig>(() =>
    resolvePrintHeaderConfig(appSettings, tenantProfile)
  );
  const [saveStatus, setSaveStatus] = useState<PrintLayoutSaveStatus>('idle');
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

  const isDirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appSettingsRef = useRef(appSettings);
  appSettingsRef.current = appSettings;
  const setAppSettingsRef = useRef(setAppSettings);
  setAppSettingsRef.current = setAppSettings;

  useEffect(() => {
    if (!isDirtyRef.current) {
      setDraft(resolvePrintHeaderConfig(appSettings, tenantProfile));
    }
  }, [appSettings, tenantProfile]);

  useEffect(() => {
    if (!isDirtyRef.current || !canManage) return;

    setSaveStatus('saving');
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      const sanitized = sanitizePrintHeaderConfig(draft);
      setAppSettingsRef.current({
        ...appSettingsRef.current,
        printHeaderConfig: sanitized,
      });
      isDirtyRef.current = false;
      setSaveStatus('saved');
    }, 600);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [draft, canManage]);

  const commitDraft = useCallback(
    (updater: (prev: PrintHeaderConfig) => PrintHeaderConfig) => {
      if (!canManage) return;
      isDirtyRef.current = true;
      setDraft((prev) => sanitizePrintHeaderConfig(updater(prev)));
    },
    [canManage]
  );

  const updateConfig = useCallback(
    (patch: Partial<PrintHeaderConfig>) => {
      commitDraft((prev) => ({ ...prev, ...patch }));
    },
    [commitDraft]
  );

  const addItem = useCallback(
    (type: PrintHeaderItemType) => {
      commitDraft((prev) => {
        const nextOrder = prev.items.length;
        const newItem: PrintHeaderItem = {
          id: `hdr-${Date.now()}-${nextOrder}`,
          type,
          value: '',
          align: type === 'email' || type === 'link' ? 'end' : 'start',
          color: '#334155',
          fontSizePx: 12,
          bold: false,
          dir: type === 'phone' || type === 'email' || type === 'link' ? 'ltr' : 'rtl',
          visible: true,
          order: nextOrder,
        };
        return { ...prev, items: [...prev.items, newItem] };
      });
    },
    [commitDraft]
  );

  const updateItem = useCallback(
    (id: string, patch: Partial<PrintHeaderItem>) => {
      commitDraft((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      }));
    },
    [commitDraft]
  );

  const removeItem = useCallback(
    (id: string) => {
      commitDraft((prev) => ({
        ...prev,
        items: prev.items.filter((item) => item.id !== id),
      }));
    },
    [commitDraft]
  );

  const moveItem = useCallback(
    (id: string, direction: 'up' | 'down') => {
      commitDraft((prev) => {
        const idx = prev.items.findIndex((i) => i.id === id);
        if (idx === -1) return prev;
        const target = direction === 'up' ? idx - 1 : idx + 1;
        if (target < 0 || target >= prev.items.length) return prev;
        const reordered = [...prev.items];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(target, 0, moved);
        return {
          ...prev,
          items: reordered.map((it, i) => ({ ...it, order: i })),
        };
      });
    },
    [commitDraft]
  );

  const uploadItemImage = useCallback(
    async (id: string, file: File) => {
      if (!canManage) return;
      setUploadingItemId(id);
      try {
        const processed = await processAttachmentFile(file, {
          preserveTransparency: true,
          imagesOnly: true,
        });
        const { uploaded, errors } = await uploadStorageFiles([processed], 'branding', {
          imagesOnly: true,
        });
        if (errors.length > 0 || uploaded.length === 0) {
          toast.error(errors[0] || 'تعذر رفع صورة الترويسة.');
          return;
        }
        const asset = uploaded[0];
        updateItem(id, {
          value: asset.data,
          url: asset.data,
          storageKey: asset.storageKey,
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'فشل معالجة الصورة.');
      } finally {
        setUploadingItemId(null);
      }
    },
    [canManage, toast, updateItem]
  );

  const resetToDefaults = useCallback(async () => {
    if (!canManage) return;
    const confirmed = await confirm({
      title: t('printLayout.resetConfirmTitle'),
      message: t('printLayout.resetConfirmMsg'),
      confirmLabel: t('ui.confirmBtn'),
      cancelLabel: t('ui.cancelBtn'),
      variant: 'danger',
    });
    if (!confirmed) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    isDirtyRef.current = false;
    const defaults = resolvePrintHeaderConfig(
      { ...appSettingsRef.current, printHeaderConfig: undefined },
      tenantProfile
    );
    setDraft(defaults);
    setAppSettingsRef.current({
      ...appSettingsRef.current,
      printHeaderConfig: defaults,
    });
    setSaveStatus('saved');
  }, [canManage, confirm, t, tenantProfile]);

  return {
    draft,
    canManage,
    saveStatus,
    uploadingItemId,
    appSettings,
    tenantProfile,
    updateConfig,
    addItem,
    updateItem,
    removeItem,
    moveItem,
    uploadItemImage,
    resetToDefaults,
  };
}
