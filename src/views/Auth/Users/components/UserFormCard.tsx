import React from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Edit,
  Eye,
  EyeOff,
  FileSignature,
  Loader2,
  Plus,
  Save,
  Shield,
  ShieldOff,
  Stamp,
  Upload,
  X,
} from 'lucide-react';
import { resolveStorageAssetUrl } from '../../../../api/storageApi';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import type { UserFormState } from '../types';
import { UserPermissionsMatrix } from './UserPermissionsMatrix';

interface UserFormCardProps {
  form: UserFormState;
  setForm: React.Dispatch<React.SetStateAction<UserFormState>>;
  editingId: string | null;
  isEditingProtectedOwner: boolean;
  isReadOnly: boolean;
  isSeatLimitReached: boolean;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  error: string;
  uploadingField: 'signature' | 'stamp' | null;
  onImageUpload: (field: 'signature' | 'stamp', e: React.ChangeEvent<HTMLInputElement>) => void;
  onToggleAction: (pageId: string, action: string) => void;
  onToggleAllPageActions: (pageId: string, enableAll: boolean) => void;
  onSetPermissions: (permissions: Record<string, string[]>) => void;
  onSave: () => void;
  onReset: () => void;
}

interface AssetSlotProps {
  field: 'signature' | 'stamp';
  icon: LucideIcon;
  title: string;
  hint: string;
  emptyText: string;
  alt: string;
  value: string;
  uploading: boolean;
  uploadLabels: { busy: string; change: string; add: string };
  removeLabel: string;
  onRemove: () => void;
  onUpload: (field: 'signature' | 'stamp', e: React.ChangeEvent<HTMLInputElement>) => void;
}

const AssetSlot: React.FC<AssetSlotProps> = ({
  field,
  icon: Icon,
  title,
  hint,
  emptyText,
  alt,
  value,
  uploading,
  uploadLabels,
  removeLabel,
  onRemove,
  onUpload,
}) => (
  <div className="flex flex-col justify-between gap-3 rounded-control border border-border-subtle bg-surface-card p-3.5">
    <div>
      <div className="mb-0.5 flex items-center gap-1.5 text-xs font-bold text-ink">
        <Icon className="h-4 w-4 text-brand-ink" aria-hidden /> {title}
      </div>
      <div className="mb-3 text-[11px] text-ink-muted">{hint}</div>
      {value ? (
        <div className="relative flex h-28 items-center justify-center rounded-control border border-border-subtle bg-surface-muted p-2">
          <img
            src={resolveStorageAssetUrl(value)}
            crossOrigin="anonymous"
            alt={alt}
            className="max-h-full max-w-full object-contain"
          />
          <IconButton
            icon={X}
            label={removeLabel}
            size="sm"
            onClick={onRemove}
            className="absolute end-1.5 top-1.5 bg-surface-card text-danger-ink shadow-card hover:bg-danger-soft hover:text-danger-ink"
          />
        </div>
      ) : (
        <div className="flex h-28 flex-col items-center justify-center rounded-control border-2 border-dashed border-border-strong text-center">
          <Icon className="mb-1 h-6 w-6 text-ink-muted" aria-hidden />
          <span className="text-xs text-ink-muted">{emptyText}</span>
        </div>
      )}
    </div>
    <label
      className={`flex min-h-9 items-center justify-center gap-1.5 rounded-control border border-border-strong bg-surface-card px-3 text-xs font-bold text-ink transition-colors focus-within:ring-2 focus-within:ring-brand-soft-strong hover:bg-surface-muted ${
        uploading ? 'cursor-wait opacity-60' : 'cursor-pointer'
      }`}
    >
      {uploading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      ) : (
        <Upload className="h-3.5 w-3.5" aria-hidden />
      )}
      {uploading ? uploadLabels.busy : value ? uploadLabels.change : uploadLabels.add}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={uploading}
        onChange={(e) => onUpload(field, e)}
        className="sr-only"
      />
    </label>
  </div>
);

/** Add/Edit user card containing credentials, owner-protected role selection, digital assets, and permissions matrix. */
export const UserFormCard: React.FC<UserFormCardProps> = ({
  form,
  setForm,
  editingId,
  isEditingProtectedOwner,
  isReadOnly,
  isSeatLimitReached,
  showPassword,
  setShowPassword,
  error,
  uploadingField,
  onImageUpload,
  onToggleAction,
  onToggleAllPageActions,
  onSetPermissions,
  onSave,
  onReset,
}) => {
  const roleBtn = (active: boolean, disabled = false) =>
    `flex min-h-10 flex-1 items-center justify-center gap-2 rounded-control border px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
      disabled
        ? 'cursor-not-allowed border-border-subtle bg-surface-muted text-ink-muted'
        : active
          ? 'border-brand-primary bg-brand-soft text-brand-ink'
          : 'border-border-strong bg-surface-card text-ink-muted hover:text-ink'
    }`;

  return (
    <Card className={editingId ? 'ring-2 ring-brand-soft-strong' : ''}>
      <CardHeader title={editingId ? 'تعديل مستخدم' : 'إضافة مستخدم جديد'} icon={editingId ? Edit : Plus} divided />

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Field label="الاسم الظاهر" required>
          {({ id }) => (
            <Input
              id={id}
              value={form.displayName}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
              placeholder="مثال: أحمد محمد"
            />
          )}
        </Field>
        <Field label="الصفة / المسمى الوظيفي">
          {({ id }) => (
            <Input
              id={id}
              value={form.jobTitle}
              onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
              placeholder="مثال: المدير العام، مسؤول المبيعات"
            />
          )}
        </Field>
        <Field label="اسم المستخدم" required>
          {({ id }) => (
            <Input
              id={id}
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              placeholder="مثال: ahmed"
              dir="ltr"
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="كلمة المرور" required>
          {({ id }) => (
            <div className="relative" dir="ltr">
              <Input
                id={id}
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="أدخل كلمة المرور"
                dir="ltr"
                autoComplete="new-password"
                className="pe-10"
              />
              <IconButton
                icon={showPassword ? EyeOff : Eye}
                label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                size="sm"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute end-1 top-1/2 -translate-y-1/2"
              />
            </div>
          )}
        </Field>
        <div className="lg:col-span-2">
          <div className="mb-1.5 text-sm font-semibold text-ink">الدور والصلاحيات العامة</div>
          <div role="group" aria-label="الدور" className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              aria-pressed={form.role === 'admin'}
              onClick={() => setForm((f) => ({ ...f, role: 'admin' }))}
              className={roleBtn(form.role === 'admin')}
            >
              <Shield className="h-4 w-4" aria-hidden /> مدير (تحكم كامل)
            </button>
            <button
              type="button"
              aria-pressed={form.role === 'user'}
              disabled={isEditingProtectedOwner}
              onClick={() => {
                if (!isEditingProtectedOwner) setForm((f) => ({ ...f, role: 'user' }));
              }}
              title={isEditingProtectedOwner ? 'لا يمكن خفض دور المالك الأساسي' : undefined}
              className={roleBtn(form.role === 'user', isEditingProtectedOwner)}
            >
              <ShieldOff className="h-4 w-4" aria-hidden /> مستخدم مخصص
            </button>
          </div>
          {isEditingProtectedOwner && (
            <p className="mt-1.5 text-[11px] font-bold text-warning-ink">
              المالك الأساسي محمي بصلاحية المدير دائماً ولا يمكن خفض دوره أو تعطيله.
            </p>
          )}
        </div>
      </div>

      <section className="mt-6 rounded-control bg-surface-muted p-3.5 sm:p-4" aria-labelledby="user-assets-title">
        <h4 id="user-assets-title" className="mb-3 flex items-start gap-2 text-sm font-bold text-ink">
          <FileSignature className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
          التوقيع والختم الرقمي للمستخدم (يظهر تلقائياً في الفواتير وأوامر النقل والمراسلات)
        </h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <AssetSlot
            field="signature"
            icon={FileSignature}
            title="صورة التوقيع (Signature)"
            hint="صورة واضحة لتوقيع المستخدم بصيغة PNG أو JPEG"
            emptyText="لا يوجد توقيع مسجل"
            alt="توقيع"
            value={form.signature}
            uploading={uploadingField === 'signature'}
            uploadLabels={{ busy: 'جاري رفع التوقيع...', change: 'تغيير صورة التوقيع', add: 'رفع صورة التوقيع' }}
            removeLabel="حذف التوقيع"
            onRemove={() => setForm((f) => ({ ...f, signature: '' }))}
            onUpload={onImageUpload}
          />
          <AssetSlot
            field="stamp"
            icon={Stamp}
            title="صورة الختم (Stamp)"
            hint="صورة الختم الرسمي للمستخدم أو الإدارة (يفضل خلفية شفافة PNG)"
            emptyText="لا يوجد ختم مسجل"
            alt="ختم"
            value={form.stamp}
            uploading={uploadingField === 'stamp'}
            uploadLabels={{ busy: 'جاري رفع الختم...', change: 'تغيير صورة الختم', add: 'رفع صورة الختم' }}
            removeLabel="حذف الختم"
            onRemove={() => setForm((f) => ({ ...f, stamp: '' }))}
            onUpload={onImageUpload}
          />
        </div>
      </section>

      <UserPermissionsMatrix
        role={form.role}
        permissions={form.permissions}
        onToggleAction={onToggleAction}
        onToggleAllPageActions={onToggleAllPageActions}
        onSetPermissions={onSetPermissions}
      />

      {error && (
        <div role="alert" className="mb-3 rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-4">
        <Button icon={Save} disabled={isReadOnly || isSeatLimitReached} onClick={onSave}>
          {editingId ? 'حفظ التعديلات' : 'إضافة المستخدم'}
        </Button>
        {editingId && (
          <Button variant="ghost" icon={X} onClick={onReset}>
            إلغاء
          </Button>
        )}
      </div>
    </Card>
  );
};
