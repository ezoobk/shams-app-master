import { useCallback, useState } from 'react';
import type React from 'react';
import { PAGE_PERMISSIONS, useAuth, type User } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useSubscription } from '../../../../context/SubscriptionContext';
import { useToast } from '../../../../context/ToastContext';
import { uploadStorageFile } from '../../../../api/storageApi';
import { useResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { EMPTY_USER_FORM, type UserFormState } from '../types';

/** Orchestrates user form state, permissions matrix edits, storage uploads, and CRUD with seat/owner guards. */
export function useUsersView() {
  const { users, addUser, updateUser, deleteUser, currentUser, hasPermission } = useAuth();
  const { subscription, isReadOnly } = useSubscription();
  const toast = useToast();
  const confirm = useConfirm();

  const [viewMode, setViewMode] = useResponsiveViewMode('users_viewMode', 'table');
  const [form, setForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [uploadingField, setUploadingField] = useState<'signature' | 'stamp' | null>(null);

  const canManage = hasPermission('users', 'manage');
  const editingTarget = users.find((u) => u.id === editingId);
  const isEditingProtectedOwner = Boolean(editingTarget?.isOwner);
  const isSeatLimitReached =
    !editingId &&
    subscription?.maxUsers !== null &&
    subscription?.maxUsers !== undefined &&
    (subscription.remainingSeats ?? 0) <= 0;

  const resetForm = useCallback(() => {
    setForm(EMPTY_USER_FORM);
    setEditingId(null);
    setError('');
  }, []);

  const handleImageUpload = useCallback(
    async (field: 'signature' | 'stamp', e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const category = field === 'signature' ? 'signatures' : 'stamps';
      setUploadingField(field);
      setError('');
      try {
        const res = await uploadStorageFile(file, category, { imagesOnly: true });
        if (!res.success || !res.data) {
          const msg = res.error || 'فشل رفع الصورة';
          setError(msg);
          toast.error(msg);
          return;
        }
        setForm((f) => ({ ...f, [field]: res.data!.url }));
      } finally {
        setUploadingField(null);
        e.target.value = '';
      }
    },
    [toast],
  );

  const startEdit = useCallback(
    (u: User) => {
      if (!canManage) {
        toast.error('ليس لديك صلاحية لتعديل المستخدمين');
        return;
      }
      setEditingId(u.id);
      let perms = u.permissions;
      if (!perms) {
        perms = {};
        (u.allowedPages || []).forEach((p) => {
          perms![p] = PAGE_PERMISSIONS[p]?.actions || ['view'];
        });
      }
      if (perms.dashboard && perms.dashboard.includes('view')) {
        const hasGranular = perms.dashboard.some(
          (a) => (a.startsWith('view_') && a !== 'view_financials') || a.startsWith('qa_'),
        );
        if (!hasGranular) {
          perms = {
            ...perms,
            dashboard: [...PAGE_PERMISSIONS.dashboard.actions],
          };
        }
      }
      setForm({
        username: u.username,
        displayName: u.displayName,
        password: '',
        role: u.role === 'admin' ? 'admin' : 'user',
        jobTitle: u.jobTitle || '',
        signature: u.signature || '',
        stamp: u.stamp || '',
        permissions: perms,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [canManage, toast],
  );

  const toggleAction = useCallback((pageId: string, action: string) => {
    setForm((f) => {
      const pagePerms = f.permissions[pageId] || [];
      let newPerms = [...pagePerms];

      if (newPerms.includes(action)) {
        newPerms = newPerms.filter((a) => a !== action);
        if (action === 'view') newPerms = [];
      } else {
        newPerms.push(action);
        if (action !== 'view' && !newPerms.includes('view')) newPerms.push('view');
      }

      return {
        ...f,
        permissions: { ...f.permissions, [pageId]: newPerms },
      };
    });
  }, []);

  const toggleAllPageActions = useCallback((pageId: string, enableAll: boolean) => {
    setForm((f) => ({
      ...f,
      permissions: {
        ...f.permissions,
        [pageId]: enableAll ? [...(PAGE_PERMISSIONS[pageId]?.actions || [])] : [],
      },
    }));
  }, []);

  const setPermissions = useCallback((permissions: Record<string, string[]>) => {
    setForm((f) => ({ ...f, permissions }));
  }, []);

  const handleSave = useCallback(async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإضافة أو تعديل المستخدمين');
      return;
    }
    const cleanUsername = form.username.trim();
    if (!cleanUsername || (!editingId && !form.password.trim()) || !form.displayName.trim()) {
      setError('يرجى ملء جميع الحقول المطلوبة');
      return;
    }
    const duplicate = users.find(
      (u) => u.username.trim().toLowerCase() === cleanUsername.toLowerCase() && u.id !== editingId,
    );
    if (duplicate) {
      setError('اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر');
      return;
    }

    const finalPerms =
      form.role === 'admin'
        ? Object.keys(PAGE_PERMISSIONS).reduce<Record<string, string[]>>(
            (acc, key) => ({ ...acc, [key]: PAGE_PERMISSIONS[key].actions }),
            {},
          )
        : form.permissions;

    setError('');
    const normalizedForm = { ...form, username: cleanUsername };
    let ok = false;
    if (editingId) {
      const { password, ...restForm } = normalizedForm;
      ok = await updateUser(
        password.trim()
          ? { id: editingId, ...normalizedForm, permissions: finalPerms }
          : { id: editingId, ...restForm, permissions: finalPerms },
      );
    } else {
      ok = await addUser({ ...normalizedForm, permissions: finalPerms });
    }

    if (!ok) {
      setError('اسم المستخدم مستخدم بالفعل أو تعذر حفظ المستخدم، يرجى اختيار اسم آخر');
      return;
    }
    resetForm();
  }, [addUser, canManage, editingId, form, resetForm, updateUser, users]);

  const handleDeleteUser = useCallback(
    async (u: User) => {
      const ok = await confirm({
        title: 'حذف المستخدم',
        message: `هل أنت متأكد من حذف المستخدم "${u.displayName || u.username}"؟`,
        confirmLabel: 'حذف المستخدم',
        variant: 'danger',
      });
      if (!ok) return;
      deleteUser(u.id);
      toast.success('تم حذف المستخدم');
    },
    [confirm, deleteUser, toast],
  );

  return {
    users,
    currentUser,
    subscription,
    isReadOnly,
    canManage,
    viewMode,
    setViewMode,
    form,
    setForm,
    editingId,
    isEditingProtectedOwner,
    isSeatLimitReached,
    showPassword,
    setShowPassword,
    error,
    uploadingField,
    resetForm,
    handleImageUpload,
    startEdit,
    toggleAction,
    toggleAllPageActions,
    setPermissions,
    handleSave,
    handleDeleteUser,
  };
}
